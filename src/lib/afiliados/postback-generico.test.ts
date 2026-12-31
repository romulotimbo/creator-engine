import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import type { PrismaClient } from "@prisma/client"
import {
  assertPostbackKey,
  parsePostbackGenerico,
  processarPostbackGenerico,
  POSTBACK_TOKEN_ENV,
  type PostbackGenericoParsed,
} from "./postback-generico"
import { processarPostbackMediascalers, type PostbackMediascalersParsed } from "./postback-mediascalers"
import { gerarConversoesOfflineElegiveis } from "./conversao-offline"
import { comissaoAprovadaDasVendas, totaisOferta } from "./oferta-capsula"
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

const parsedMelara: PostbackGenericoParsed = {
  produto: "melara-air-pillow",
  gclid: "gclid-melara",
  idtype: "gclid",
  txid: "0625d7f1fdc34cb49d339e44091637c1",
  payout: 54,
  currency: "USD",
  cta: null,
  campaign: null,
  data: new Date("2026-12-30T17:08:44Z"),
}

type Venda = Record<string, unknown> & { id: string; plataformaAfil: string; externalId: string | null }

function makeFakeDb(opts?: {
  produtos?: Array<{ id: string; slug: string; nome: string; nomeCurto: string | null; plataformaAfil: string }>
  vinculos?: Array<{
    produtoId: string
    contaTrafegoId: string
    ativo?: boolean
    contaTrafego: { plataforma: string }
  }>
  campanhas?: Array<{
    id: string
    produtoId: string
    contaTrafegoId: string | null
    googleAdsCampaignId: string | null
  }>
  vendas?: Venda[]
}) {
  const vendas: Venda[] = [...(opts?.vendas ?? [])]
  const produtos = opts?.produtos ?? [
    { id: "prod-melara", slug: "melara-air-pillow", nome: "Melara Air Pillow", nomeCurto: "Melara", plataformaAfil: "SMARTADV" },
    { id: "prod-katori", slug: "katori", nome: "Katori Pure Titanium Cutting Board", nomeCurto: "Katori", plataformaAfil: "MEDIASCALERS" },
  ]
  const vinculos = opts?.vinculos ?? [
    {
      produtoId: "prod-melara",
      contaTrafegoId: "conta-katori",
      ativo: true,
      contaTrafego: { plataforma: "GOOGLE" },
    },
    {
      produtoId: "prod-katori",
      contaTrafegoId: "conta-katori",
      ativo: true,
      contaTrafego: { plataforma: "GOOGLE" },
    },
  ]
  const campanhas = opts?.campanhas ?? [
    {
      id: "camp-melara",
      produtoId: "prod-melara",
      contaTrafegoId: "conta-katori",
      googleAdsCampaignId: "24673433945",
    },
    {
      id: "camp-katori",
      produtoId: "prod-katori",
      contaTrafegoId: "conta-katori",
      googleAdsCampaignId: "24642567531",
    },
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
    produtoAfiliado: {
      findUnique: async ({ where }: { where: { slug?: string; id?: string } }) => {
        if (where.slug) return produtos.find((p) => p.slug === where.slug) ?? null
        if (where.id) return { limiaresOverride: null }
        return { limiaresOverride: null }
      },
    },
    contaTrafegoProduto: {
      findMany: async ({
        where,
      }: {
        where: { produtoId?: string; contaTrafegoId?: string; ativo?: boolean }
      }) => {
        return vinculos
          .filter((v) => {
            if (where.produtoId && v.produtoId !== where.produtoId) return false
            if (where.contaTrafegoId && v.contaTrafegoId !== where.contaTrafegoId) return false
            if (where.ativo != null && (v.ativo ?? true) !== where.ativo) return false
            return true
          })
          .map((v) => ({
            produtoId: v.produtoId,
            contaTrafegoId: v.contaTrafegoId,
            produto: produtos.find((p) => p.id === v.produtoId),
            contaTrafego: v.contaTrafego,
          }))
      },
    },
    contaTrafego: {
      findFirst: async () => ({ id: "conta-katori" }),
    },
    campanha: {
      findFirst: async ({
        where,
      }: {
        where: { produtoId?: string; contaTrafegoId?: string; googleAdsCampaignId: string }
      }) =>
        campanhas.find((c) => {
          if (c.googleAdsCampaignId !== where.googleAdsCampaignId) return false
          if (where.produtoId && c.produtoId !== where.produtoId) return false
          if (where.contaTrafegoId && c.contaTrafegoId !== where.contaTrafegoId) return false
          return true
        }) ?? null,
      findUnique: async ({ where }: { where: { id: string } }) => {
        const c = campanhas.find((x) => x.id === where.id)
        return c ? { id: c.id, status: "TESTANDO", produtoId: c.produtoId } : null
      },
    },
    limiarGlobal: { findUnique: async () => null },
  }
  return { client: client as unknown as PrismaClient, vendas }
}

describe("assertPostbackKey (receptor genérico)", () => {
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

  it("503 quando a env não está configurada", () => {
    delete process.env[POSTBACK_TOKEN_ENV]
    expect(assertPostbackKey("secret-postback")?.status).toBe(503)
  })
})

describe("parsePostbackGenerico", () => {
  it("aceita payload válido e defaulta currency USD", () => {
    const result = parsePostbackGenerico(
      qs({ produto: "melara-air-pillow", txid: "tx-1", payout: "54", gclid: "abc" }),
    )
    expect(result.ok).toBe(true)
    if (result.ok && !result.skip) {
      expect(result.value.currency).toBe("USD")
      expect(result.value.produto).toBe("melara-air-pillow")
      expect(result.value.payout).toBe(54)
    }
  })

  it("422 quando produto está ausente", () => {
    const result = parsePostbackGenerico(qs({ txid: "tx-1", payout: "54" }))
    expect(result).toEqual({ ok: false, status: 422, error: "produto inválido" })
  })

  it("400 quando txid é a macro não expandida", () => {
    const result = parsePostbackGenerico(
      qs({ produto: "melara-air-pillow", txid: "{transaction_id}", payout: "54" }),
    )
    expect(result).toEqual({ ok: false, status: 400, error: "txid inválido" })
  })

  it("400 quando payout é ilegível", () => {
    const result = parsePostbackGenerico(
      qs({ produto: "melara-air-pillow", txid: "tx-1", payout: "{payout_amount}" }),
    )
    expect(result.ok).toBe(false)
  })

  it("skip 200 quando payout é zero", () => {
    const result = parsePostbackGenerico(qs({ produto: "melara-air-pillow", txid: "tx-1", payout: "0" }))
    expect(result).toEqual({ ok: true, skip: true })
  })

  it("trata placeholder de gclid como ausente", () => {
    const result = parsePostbackGenerico(
      qs({ produto: "melara-air-pillow", txid: "tx-1", payout: "54", gclid: "{sub1}" }),
    )
    expect(result.ok).toBe(true)
    if (result.ok && !result.skip) expect(result.value.gclid).toBeNull()
  })

  it("400 quando data ISO é inválida", () => {
    const result = parsePostbackGenerico(
      qs({ produto: "melara-air-pillow", txid: "tx-1", payout: "54", data: "ontem" }),
    )
    expect(result).toEqual({ ok: false, status: 400, error: "data inválida" })
  })
})

describe("processarPostbackGenerico", () => {
  beforeEach(() => {
    vi.mocked(recomputeCampanhaRollups).mockClear()
    vi.mocked(recomputeProdutoRollups).mockClear()
    vi.mocked(avaliarRegrasCampanha).mockClear()
  })

  it("slug Melara grava SMARTADV na conta compartilhada, não na Katori", async () => {
    const { client, vendas } = makeFakeDb()
    const result = await processarPostbackGenerico(client, parsedMelara)
    expect(result.status).toBe(200)
    expect(vendas).toHaveLength(1)
    expect(vendas[0]).toMatchObject({
      origem: "WEBHOOK",
      status: "APROVADA",
      plataformaAfil: "SMARTADV",
      statusUploadAds: "ENVIADA",
      externalId: parsedMelara.txid,
      orderId: parsedMelara.txid,
      valorComissao: 54,
      valorVenda: 54,
      tipoIdentificador: "GCLID",
      valorIdentificador: "gclid-melara",
      campanhaId: null,
      produtoId: "prod-melara",
      contaTrafegoId: "conta-katori",
    })
    expect(recomputeCampanhaRollups).not.toHaveBeenCalled()
  })

  it("422 quando o slug não existe", async () => {
    const { client, vendas } = makeFakeDb()
    const result = await processarPostbackGenerico(client, { ...parsedMelara, produto: "nao-existe" })
    expect(result.status).toBe(422)
    expect(vendas).toHaveLength(0)
  })

  it("duplicata do mesmo txid responde 200 e não cria segunda venda", async () => {
    const { client, vendas } = makeFakeDb()
    await processarPostbackGenerico(client, parsedMelara)
    const again = await processarPostbackGenerico(client, parsedMelara)
    expect(again.status).toBe(200)
    expect(vendas).toHaveLength(1)
    expect(vendas[0].campanhaId).toBeNull()
  })

  it("duplicata com campaign atribui venda órfã e recalcula rollup", async () => {
    const { client, vendas } = makeFakeDb()
    await processarPostbackGenerico(client, parsedMelara)
    expect(vendas[0].campanhaId).toBeNull()
    const again = await processarPostbackGenerico(client, { ...parsedMelara, campaign: "24673433945" })
    expect(again.status).toBe(200)
    expect(vendas).toHaveLength(1)
    expect(vendas[0].campanhaId).toBe("camp-melara")
    expect(recomputeCampanhaRollups).toHaveBeenCalledWith(client, "camp-melara")
    expect(recomputeProdutoRollups).toHaveBeenCalledWith(client, "prod-melara")
    expect(avaliarRegrasCampanha).toHaveBeenCalledWith(client, "camp-melara")
  })

  it("duplicata não troca campanha já vinculada", async () => {
    const { client, vendas } = makeFakeDb()
    await processarPostbackGenerico(client, { ...parsedMelara, campaign: "24673433945" })
    vi.mocked(recomputeCampanhaRollups).mockClear()
    const again = await processarPostbackGenerico(client, { ...parsedMelara, campaign: "24642567531" })
    expect(again.status).toBe(200)
    expect(vendas).toHaveLength(1)
    expect(vendas[0].campanhaId).toBe("camp-melara")
    expect(recomputeCampanhaRollups).not.toHaveBeenCalled()
  })

  it("duplicata com campaign sem casamento mantém campanhaId nulo", async () => {
    const { client, vendas } = makeFakeDb()
    await processarPostbackGenerico(client, parsedMelara)
    const again = await processarPostbackGenerico(client, { ...parsedMelara, campaign: "999" })
    expect(again.status).toBe(200)
    expect(vendas).toHaveLength(1)
    expect(vendas[0].campanhaId).toBeNull()
  })

  it("campaign igual ao googleAdsCampaignId do produto atribui e recalcula rollup", async () => {
    const { client, vendas } = makeFakeDb()
    await processarPostbackGenerico(client, { ...parsedMelara, campaign: "24673433945" })
    expect(vendas[0].campanhaId).toBe("camp-melara")
    expect(recomputeCampanhaRollups).toHaveBeenCalledWith(client, "camp-melara")
    expect(recomputeProdutoRollups).toHaveBeenCalledWith(client, "prod-melara")
    expect(avaliarRegrasCampanha).toHaveBeenCalledWith(client, "camp-melara")
  })

  it("campaign de outra oferta não atribui a campanha da Melara", async () => {
    const { client, vendas } = makeFakeDb()
    await processarPostbackGenerico(client, { ...parsedMelara, campaign: "24642567531" })
    expect(vendas[0].campanhaId).toBeNull()
    expect(vendas[0].produtoId).toBe("prod-melara")
  })

  it("sem campaign fica nulo e a oferta mesmo assim soma a comissão", async () => {
    const { client, vendas } = makeFakeDb()
    await processarPostbackGenerico(client, parsedMelara)
    expect(vendas[0].campanhaId).toBeNull()
    const comissao = comissaoAprovadaDasVendas(
      vendas.map((v) => ({ status: String(v.status), valorComissao: Number(v.valorComissao) })),
    )
    expect(comissao).toBe(54)
    expect(totaisOferta([{ gasto: 37.76, comissao: 0 }], comissao).comissao).toBe(54)
  })

  it("mesmo txid da landing e do /mediascalers não duplica", async () => {
    const { client, vendas } = makeFakeDb()
    const katori: PostbackMediascalersParsed = {
      gclid: "gclid-1",
      txid: "tx-katori-real",
      payout: 75,
      currency: "USD",
      cta: null,
      campaign: null,
      data: new Date("2026-12-20T22:03:00Z"),
    }
    await processarPostbackMediascalers(client, katori)
    const again = await processarPostbackGenerico(client, {
      produto: "katori",
      gclid: "gclid-1",
      idtype: "gclid",
      txid: "tx-katori-real",
      payout: 75,
      currency: "USD",
      cta: null,
      campaign: null,
      data: new Date("2026-12-20T22:03:00Z"),
    })
    expect(again.status).toBe(200)
    expect(vendas).toHaveLength(1)
    expect(vendas[0].plataformaAfil).toBe("MEDIASCALERS")
  })
})

describe("CSV offline ignora venda do receptor genérico", () => {
  it("venda SMARTADV ENVIADA não entra no CSV", async () => {
    const { client } = makeFakeDb({
      vendas: [
        {
          id: "v-melara",
          campanhaId: "camp-melara",
          data: new Date(),
          tipoIdentificador: "GCLID",
          valorIdentificador: "gclid-melara",
          plataformaAfil: "SMARTADV",
          status: "APROVADA",
          statusUploadAds: "ENVIADA",
          externalId: parsedMelara.txid,
        },
      ],
    })
    const resultado = await gerarConversoesOfflineElegiveis(client, new Date())
    expect(resultado.enviadas).toHaveLength(0)
    expect(resultado.csv).not.toContain("gclid-melara")
  })
})
