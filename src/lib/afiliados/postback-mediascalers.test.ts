import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import type { PrismaClient } from "@prisma/client"
import {
  assertPostbackKey,
  parsePostbackMediascalers,
  processarPostbackMediascalers,
  POSTBACK_TOKEN_ENV,
  type PostbackMediascalersParsed,
} from "./postback-mediascalers"
import { resolveCampanhaId } from "./venda-campanha"
import { gerarConversoesOfflineElegiveis } from "./conversao-offline"
import { recomputeCampanhaRollups, recomputeProdutoRollups } from "./rollups"
import { avaliarRegrasCampanha } from "./regras"

vi.mock("./rollups", () => ({
  recomputeCampanhaRollups: vi.fn(),
  recomputeProdutoRollups: vi.fn(),
}))
vi.mock("./regras", () => ({
  avaliarRegrasCampanha: vi.fn(),
}))

function qs(entries: Record<string, string>): URLSearchParams {
  return new URLSearchParams(entries)
}

const parsedValido: PostbackMediascalersParsed = {
  gclid: "gclid-1",
  txid: "tx-20-12",
  payout: 75,
  currency: "USD",
  cta: "cta3",
  campaign: null,
  data: new Date("2026-12-20T22:03:00Z"),
}

type Venda = Record<string, unknown> & { id: string; plataformaAfil: string; externalId: string | null }

function makeFakeDb(opts?: {
  conta?: { id: string } | null
  produtos?: Array<{
    produtoId: string
    produto: { nome: string; slug: string; nomeCurto: string | null; plataformaAfil: string }
  }>
  campanhas?: Array<{ id: string; contaTrafegoId: string; googleAdsCampaignId: string | null }>
  vendas?: Venda[]
}) {
  const vendas: Venda[] = [...(opts?.vendas ?? [])]
  const campanhas = opts?.campanhas ?? [
    { id: "camp-ww", contaTrafegoId: "conta-katori", googleAdsCampaignId: "24642567531" },
  ]
  const client = {
    vendaAfiliado: {
      findUnique: async ({
        where,
      }: {
        where: { plataformaAfil_externalId: { plataformaAfil: string; externalId: string } }
      }) =>
        vendas.find(
          (v) =>
            v.plataformaAfil === where.plataformaAfil_externalId.plataformaAfil &&
            v.externalId === where.plataformaAfil_externalId.externalId,
        ) ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `v${vendas.length + 1}`, ...data } as Venda
        vendas.push(row)
        return row
      },
      findMany: async ({ where }: { where: { status: string; statusUploadAds?: string } }) => {
        if (where.status === "ESTORNADA") return []
        return vendas.filter((v) => {
          if (v.status !== where.status) return false
          if (where.statusUploadAds && v.statusUploadAds !== where.statusUploadAds) return false
          return true
        })
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string }
        data: Record<string, unknown>
      }) => {
        const row = vendas.find((v) => v.id === where.id)
        if (row) Object.assign(row, data)
        return row ?? {}
      },
    },
    contaTrafego: {
      findFirst: async () => (opts?.conta === undefined ? { id: "conta-katori" } : opts.conta),
    },
    contaTrafegoProduto: {
      findMany: async () =>
        opts?.produtos ?? [
          {
            produtoId: "prod-katori",
            produto: {
              nome: "Katori Pure Titanium Cutting Board",
              slug: "katori",
              nomeCurto: "Katori",
              plataformaAfil: "MEDIASCALERS",
            },
          },
        ],
    },
    campanha: {
      findFirst: async ({
        where,
      }: {
        where: { contaTrafegoId: string; googleAdsCampaignId: string }
      }) =>
        campanhas.find(
          (c) => c.contaTrafegoId === where.contaTrafegoId && c.googleAdsCampaignId === where.googleAdsCampaignId,
        ) ?? null,
      findUnique: async ({ where }: { where: { id: string } }) => {
        const c = campanhas.find((x) => x.id === where.id)
        return c ? { id: c.id, status: "TESTANDO", produtoId: "prod-katori" } : null
      },
    },
    produtoAfiliado: { findUnique: async () => ({ limiaresOverride: null }) },
    limiarGlobal: { findUnique: async () => null },
  }
  return { client: client as unknown as PrismaClient, vendas }
}

describe("assertPostbackKey", () => {
  const original = process.env[POSTBACK_TOKEN_ENV]

  beforeEach(() => {
    process.env[POSTBACK_TOKEN_ENV] = "secret-postback"
  })

  afterEach(() => {
    if (original === undefined) delete process.env[POSTBACK_TOKEN_ENV]
    else process.env[POSTBACK_TOKEN_ENV] = original
  })

  it("403 quando a key está ausente", () => {
    expect(assertPostbackKey(null)?.status).toBe(403)
  })

  it("403 quando a key está incorreta", () => {
    expect(assertPostbackKey("wrong")?.status).toBe(403)
  })

  it("null quando a key bate", () => {
    expect(assertPostbackKey("secret-postback")).toBeNull()
  })

  it("503 quando a env não está configurada", () => {
    delete process.env[POSTBACK_TOKEN_ENV]
    expect(assertPostbackKey("secret-postback")?.status).toBe(503)
  })
})

describe("parsePostbackMediascalers", () => {
  it("aceita payload válido e defaulta currency USD", () => {
    const result = parsePostbackMediascalers(
      qs({ txid: "tx-1", payout: "75", gclid: "abc", cta: "cta3" }),
    )
    expect(result.ok).toBe(true)
    if (result.ok && !result.skip) {
      expect(result.value.currency).toBe("USD")
      expect(result.value.gclid).toBe("abc")
      expect(result.value.payout).toBe(75)
    }
  })

  it("400 quando txid é a macro não expandida", () => {
    const result = parsePostbackMediascalers(qs({ txid: "{transaction_id}", payout: "75" }))
    expect(result).toEqual({ ok: false, status: 400, error: "txid inválido" })
  })

  it("400 quando payout é ilegível", () => {
    const result = parsePostbackMediascalers(qs({ txid: "tx-1", payout: "{payout_amount}" }))
    expect(result.ok).toBe(false)
  })

  it("skip 200 quando payout é zero", () => {
    const result = parsePostbackMediascalers(qs({ txid: "tx-1", payout: "0" }))
    expect(result).toEqual({ ok: true, skip: true })
  })

  it("trata placeholder de gclid como ausente", () => {
    const result = parsePostbackMediascalers(qs({ txid: "tx-1", payout: "75", gclid: "{sub1}" }))
    expect(result.ok).toBe(true)
    if (result.ok && !result.skip) expect(result.value.gclid).toBeNull()
  })

  it("400 quando data ISO é inválida", () => {
    const result = parsePostbackMediascalers(qs({ txid: "tx-1", payout: "75", data: "ontem" }))
    expect(result).toEqual({ ok: false, status: 400, error: "data inválida" })
  })
})

describe("processarPostbackMediascalers", () => {
  beforeEach(() => {
    vi.mocked(recomputeCampanhaRollups).mockClear()
    vi.mocked(recomputeProdutoRollups).mockClear()
    vi.mocked(avaliarRegrasCampanha).mockClear()
  })

  it("grava WEBHOOK/APROVADA/MEDIASCALERS/ENVIADA e usa data opcional", async () => {
    const { client, vendas } = makeFakeDb()
    const result = await processarPostbackMediascalers(client, parsedValido)
    expect(result.status).toBe(200)
    expect(vendas).toHaveLength(1)
    expect(vendas[0]).toMatchObject({
      origem: "WEBHOOK",
      status: "APROVADA",
      plataformaAfil: "MEDIASCALERS",
      statusUploadAds: "ENVIADA",
      externalId: "tx-20-12",
      orderId: "tx-20-12",
      valorComissao: 75,
      valorVenda: 75,
      tipoIdentificador: "GCLID",
      valorIdentificador: "gclid-1",
      campanhaId: null,
      observacoes: "cta=cta3",
      produtoId: "prod-katori",
      contaTrafegoId: "conta-katori",
    })
    expect((vendas[0].data as Date).toISOString()).toBe("2026-12-20T22:03:00.000Z")
    expect(recomputeCampanhaRollups).not.toHaveBeenCalled()
  })

  it("duplicata do mesmo txid responde 200 e não cria segunda venda", async () => {
    const { client, vendas } = makeFakeDb()
    await processarPostbackMediascalers(client, parsedValido)
    const again = await processarPostbackMediascalers(client, parsedValido)
    expect(again.status).toBe(200)
    expect(vendas).toHaveLength(1)
    expect(vendas[0].campanhaId).toBeNull()
  })

  it("duplicata com campaign atribui venda órfã da conta Katori", async () => {
    const { client, vendas } = makeFakeDb()
    await processarPostbackMediascalers(client, parsedValido)
    expect(vendas[0].campanhaId).toBeNull()
    const again = await processarPostbackMediascalers(client, { ...parsedValido, campaign: "24642567531" })
    expect(again.status).toBe(200)
    expect(vendas).toHaveLength(1)
    expect(vendas[0].campanhaId).toBe("camp-ww")
    expect(recomputeCampanhaRollups).toHaveBeenCalledWith(client, "camp-ww")
    expect(recomputeProdutoRollups).toHaveBeenCalledWith(client, "prod-katori")
    expect(avaliarRegrasCampanha).toHaveBeenCalledWith(client, "camp-ww")
  })

  it("duplicata não troca campanha já vinculada", async () => {
    const { client, vendas } = makeFakeDb()
    await processarPostbackMediascalers(client, { ...parsedValido, campaign: "24642567531" })
    vi.mocked(recomputeCampanhaRollups).mockClear()
    const again = await processarPostbackMediascalers(client, { ...parsedValido, campaign: "999" })
    expect(again.status).toBe(200)
    expect(vendas).toHaveLength(1)
    expect(vendas[0].campanhaId).toBe("camp-ww")
    expect(recomputeCampanhaRollups).not.toHaveBeenCalled()
  })

  it("placeholder de gclid grava venda sem identificador", async () => {
    const { client, vendas } = makeFakeDb()
    await processarPostbackMediascalers(client, { ...parsedValido, gclid: null })
    expect(vendas[0].tipoIdentificador).toBeNull()
    expect(vendas[0].valorIdentificador).toBeNull()
  })

  it("campaign igual ao googleAdsCampaignId atribui e recalcula rollup", async () => {
    const { client, vendas } = makeFakeDb()
    await processarPostbackMediascalers(client, { ...parsedValido, campaign: "24642567531" })
    expect(vendas[0].campanhaId).toBe("camp-ww")
    expect(recomputeCampanhaRollups).toHaveBeenCalledWith(client, "camp-ww")
    expect(recomputeProdutoRollups).toHaveBeenCalledWith(client, "prod-katori")
    expect(avaliarRegrasCampanha).toHaveBeenCalledWith(client, "camp-ww")
  })

  it("campaign sem casamento deixa campanhaId nulo", async () => {
    const { client, vendas } = makeFakeDb()
    await processarPostbackMediascalers(client, { ...parsedValido, campaign: "999" })
    expect(vendas[0].campanhaId).toBeNull()
  })

  it("422 quando a conta Katori não existe", async () => {
    const { client, vendas } = makeFakeDb({ conta: null })
    const result = await processarPostbackMediascalers(client, parsedValido)
    expect(result.status).toBe(422)
    expect(vendas).toHaveLength(0)
  })
})

describe("resolveCampanhaId (lançamento manual)", () => {
  it("continua casando Campanha.id", async () => {
    const client = {
      campanha: {
        findUnique: async ({ where }: { where: { id: string } }) =>
          where.id === "camp-manual" ? { id: "camp-manual" } : null,
      },
    } as unknown as PrismaClient
    await expect(resolveCampanhaId(client, { valorIdentificador: "camp-manual" })).resolves.toBe("camp-manual")
    await expect(resolveCampanhaId(client, { valorIdentificador: "gclid-nao-e-campanha" })).resolves.toBeNull()
  })
})

describe("CSV offline ignora venda do postback", () => {
  it("venda MEDIASCALERS ENVIADA não entra no CSV", async () => {
    const { client } = makeFakeDb({
      vendas: [
        {
          id: "v-postback",
          campanhaId: "camp-ww",
          data: new Date(),
          tipoIdentificador: "GCLID",
          valorIdentificador: "gclid-1",
          plataformaAfil: "MEDIASCALERS",
          status: "APROVADA",
          statusUploadAds: "ENVIADA",
          externalId: "tx-20-12",
        },
      ],
    })
    const resultado = await gerarConversoesOfflineElegiveis(client, new Date())
    expect(resultado.enviadas).toHaveLength(0)
    expect(resultado.csv).not.toContain("gclid-1")
  })
})
