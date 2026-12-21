import { describe, expect, it } from "vitest"
import type { PrismaClient } from "@prisma/client"
import { parseAdloopSnapshot } from "./ingestao-adloop"
import { processarAdloopSnapshot } from "./ingestao-adloop-processar"
import fixture from "./fixtures/adloop-snapshot-1.0.0.json"
import fixtureIndices from "./fixtures/adloop-snapshot-1.0.0-indices.json"

type Linha = {
  id: string
  indiceId: string
  capturadaEm: Date
  createdAt: Date
  origem: string
  status: string
  ajusteLancePct: number
  cpc: number | null
  cliques: number | null
  impressoes: number | null
  vendasConversao: number | null
  custoConversao: number | null
  roi: number | null
}

type Indice = {
  id: string
  campanhaId: string
  tipo: string
  chave: string
  correspondencia: string | null
  correspondenciaKey: string
  validadoVisualmente: boolean
  negativado: boolean
  linhas: Linha[]
}

function payloadIndices() {
  const parsed = parseAdloopSnapshot(fixtureIndices)
  if (!parsed.ok) throw new Error(parsed.error)
  return parsed.payload
}

function payloadAntigo() {
  const parsed = parseAdloopSnapshot(fixture)
  if (!parsed.ok) throw new Error(parsed.error)
  return parsed.payload
}

function makeDb(seed: Indice[] = []) {
  const contas = [
    { id: "conta-usd", googleAdsCustomerId: "8424308084", currencyCode: null as string | null, timeZone: null as string | null },
  ]
  const campanhas = [
    {
      id: "camp-a",
      contaTrafegoId: "conta-usd",
      nomeCampanhaGoogleAds: "Campanha A",
      googleAdsCampaignId: "21456789012" as string | null,
      moeda: "USD" as string | null,
      status: "PAUSADO",
      produtoId: "prod1",
      gastoTotalAcumulado: null as number | null,
      adsAdCompliance: null as unknown,
      adsPrimaryStatus: null as string | null,
      produto: { comissaoValor: 100 },
    },
  ]
  const snaps: Array<Record<string, unknown>> = []
  const indices = seed.map((i) => ({ ...i, linhas: [...i.linhas] }))
  let nextId = 1

  const client = {
    contaTrafego: {
      findMany: async ({ where }: { where: { googleAdsCustomerId: { in: string[] } } }) =>
        contas.filter((c) => where.googleAdsCustomerId.in.includes(c.googleAdsCustomerId)),
      update: async ({ where: { id }, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const c = contas.find((x) => x.id === id)!
        Object.assign(c, data)
        return c
      },
    },
    campanha: {
      findFirst: async ({
        where,
      }: {
        where: { contaTrafegoId: string; googleAdsCampaignId?: string; nomeCampanhaGoogleAds?: string }
      }) =>
        campanhas.find((c) => {
          if (c.contaTrafegoId !== where.contaTrafegoId) return false
          if (where.googleAdsCampaignId) return c.googleAdsCampaignId === where.googleAdsCampaignId
          if (where.nomeCampanhaGoogleAds) return c.nomeCampanhaGoogleAds === where.nomeCampanhaGoogleAds
          return false
        }) ?? null,
      findUnique: async ({ where: { id } }: { where: { id: string } }) => {
        const c = campanhas.find((x) => x.id === id)
        if (!c) return null
        return { ...c, snapshots: [], ajustes: [] }
      },
      findMany: async () => [],
      update: async ({ where: { id }, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const c = campanhas.find((x) => x.id === id)!
        Object.assign(c, data)
        return c
      },
    },
    campanhaSnapshot: {
      findMany: async () => snaps,
      upsert: async ({ create }: { create: Record<string, unknown> }) => {
        snaps.push(create)
        return create
      },
      createMany: async () => ({ count: 0 }),
    },
    campanhaNaoReconciliada: {
      findFirst: async () => null,
      update: async () => null,
      create: async ({ data }: { data: Record<string, unknown> }) => data,
    },
    adsChangeEvent: { findUnique: async () => null, create: async ({ data }: { data: unknown }) => data },
    adsSyncRun: { upsert: async ({ create }: { create: unknown }) => create },
    registroColeta: { upsert: async ({ create }: { create: unknown }) => create },
    vendaAfiliado: { findMany: async () => [], count: async () => 0 },
    itemFila: { findFirst: async () => null, create: async () => ({ id: "if1" }) },
    limiarGlobal: { findUnique: async () => null },
    produtoAfiliado: { findUnique: async () => ({ limiaresOverride: null }) },
    termo: { findMany: async () => [] },
    serieTermo: { findMany: async () => [] },
    segmentoCampanhaSnapshot: { findMany: async () => [] },
    ajusteCampanha: { findFirst: async () => null },
    campanhaStatusLog: { findFirst: async () => null },
    portfolioConfig: { findUnique: async () => null },
    indiceCampanha: {
      findMany: async ({ where }: { where: { campanhaId: string } }) =>
        indices.filter((i) => i.campanhaId === where.campanhaId),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row: Indice = {
          id: `i${nextId++}`,
          campanhaId: data.campanhaId as string,
          tipo: data.tipo as string,
          chave: data.chave as string,
          correspondencia: (data.correspondencia as string | null) ?? null,
          correspondenciaKey: (data.correspondenciaKey as string) ?? "",
          validadoVisualmente: Boolean(data.validadoVisualmente),
          negativado: Boolean(data.negativado),
          linhas: [],
        }
        indices.push(row)
        return row
      },
    },
    indiceCampanhaLinha: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const linha: Linha = {
          id: `l${nextId++}`,
          indiceId: data.indiceId as string,
          capturadaEm: data.capturadaEm as Date,
          createdAt: new Date(),
          origem: data.origem as string,
          status: data.status as string,
          ajusteLancePct: data.ajusteLancePct as number,
          cpc: (data.cpc as number | null) ?? null,
          cliques: (data.cliques as number | null) ?? null,
          impressoes: (data.impressoes as number | null) ?? null,
          vendasConversao: (data.vendasConversao as number | null) ?? null,
          custoConversao: (data.custoConversao as number | null) ?? null,
          roi: (data.roi as number | null) ?? null,
        }
        const indice = indices.find((i) => i.id === linha.indiceId)!
        indice.linhas.push(linha)
        return linha
      },
    },
  }

  return { client: client as unknown as PrismaClient, indices, campanhas }
}

function vigente(i: Indice) {
  return [...i.linhas].sort((a, b) => b.capturadaEm.getTime() - a.capturadaEm.getTime())[0]
}

describe("espelho de índices na ingestão", () => {
  it("cria keyword só no Ads com flags falsas e linha COLETA", async () => {
    const db = makeDb()
    await processarAdloopSnapshot(db.client, payloadIndices())
    const kw = db.indices.find((i) => i.tipo === "PALAVRA_CHAVE" && i.chave === "keto gummies")
    expect(kw).toBeTruthy()
    expect(kw?.validadoVisualmente).toBe(false)
    expect(kw?.negativado).toBe(false)
    expect(kw?.correspondencia).toBe("EXATA")
    expect(vigente(kw!).origem).toBe("COLETA")
    expect(vigente(kw!).cliques).toBe(62)
    expect(vigente(kw!).ajusteLancePct).toBe(0)
  })

  it("atualiza métrica e preserva flags manuais", async () => {
    const db = makeDb([
      {
        id: "kw1",
        campanhaId: "camp-a",
        tipo: "PALAVRA_CHAVE",
        chave: "Keto Gummies",
        correspondencia: "EXATA",
        correspondenciaKey: "EXATA",
        validadoVisualmente: true,
        negativado: true,
        linhas: [
          {
            id: "l0",
            indiceId: "kw1",
            capturadaEm: new Date("2026-12-01T00:00:00Z"),
            createdAt: new Date("2026-12-01T00:00:00Z"),
            origem: "MANUAL",
            status: "ATIVO",
            ajusteLancePct: 15,
            cpc: 1,
            cliques: 10,
            impressoes: 100,
            vendasConversao: 0,
            custoConversao: null,
            roi: null,
          },
        ],
      },
    ])
    await processarAdloopSnapshot(db.client, payloadIndices())
    const kw = db.indices.find((i) => i.id === "kw1")!
    expect(kw.validadoVisualmente).toBe(true)
    expect(kw.negativado).toBe(true)
    expect(kw.chave).toBe("Keto Gummies")
    expect(vigente(kw).origem).toBe("COLETA")
    expect(vigente(kw).cliques).toBe(62)
    expect(vigente(kw).ajusteLancePct).toBe(0)
  })

  it("não importa keyword negativa", async () => {
    const db = makeDb()
    const p = payloadIndices()
    p.campaigns[0].keywords = [
      ...(p.campaigns[0].keywords ?? []),
      {
        text: "gratis",
        match_type: "BROAD",
        status: "ENABLED",
        bid_modifier: null,
        negative: true,
        clicks: 1,
        impressions: 1,
      },
    ]
    await processarAdloopSnapshot(db.client, p)
    expect(db.indices.some((i) => i.chave === "gratis")).toBe(false)
  })

  it("recurso ausente não mexe nas 8 keywords", async () => {
    const seed: Indice[] = Array.from({ length: 8 }, (_, n) => ({
      id: `kw${n}`,
      campanhaId: "camp-a",
      tipo: "PALAVRA_CHAVE",
      chave: `kw ${n}`,
      correspondencia: "EXATA",
      correspondenciaKey: "EXATA",
      validadoVisualmente: false,
      negativado: false,
      linhas: [
        {
          id: `l${n}`,
          indiceId: `kw${n}`,
          capturadaEm: new Date("2026-12-01T00:00:00Z"),
          createdAt: new Date("2026-12-01T00:00:00Z"),
          origem: "MANUAL",
          status: "ATIVO",
          ajusteLancePct: 0,
          cpc: null,
          cliques: 1,
          impressoes: 1,
          vendasConversao: null,
          custoConversao: null,
          roi: null,
        },
      ],
    }))
    const db = makeDb(seed)
    const p = payloadIndices()
    p.source.resources_collected = p.source.resources_collected.filter((r) => r !== "keyword_view")
    await processarAdloopSnapshot(db.client, p)
    expect(db.indices.filter((i) => i.tipo === "PALAVRA_CHAVE")).toHaveLength(8)
    expect(db.indices.filter((i) => i.tipo === "PALAVRA_CHAVE").every((i) => i.linhas.length === 1)).toBe(true)
  })

  it("lista vazia de locais marca vigentes EXCLUIDO", async () => {
    const db = makeDb([
      {
        id: "loc1",
        campanhaId: "camp-a",
        tipo: "LOCAL",
        chave: "Canada",
        correspondencia: null,
        correspondenciaKey: "",
        validadoVisualmente: false,
        negativado: false,
        linhas: [
          {
            id: "ll",
            indiceId: "loc1",
            capturadaEm: new Date("2026-12-01T00:00:00Z"),
            createdAt: new Date("2026-12-01T00:00:00Z"),
            origem: "MANUAL",
            status: "ATIVO",
            ajusteLancePct: 10,
            cpc: 1,
            cliques: 4,
            impressoes: 40,
            vendasConversao: 20,
            custoConversao: 5,
            roi: 2,
          },
        ],
      },
    ])
    const p = payloadIndices()
    p.campaigns[0].locations = []
    await processarAdloopSnapshot(db.client, p)
    const loc = db.indices.find((i) => i.id === "loc1")!
    expect(vigente(loc).status).toBe("EXCLUIDO")
    expect(vigente(loc).ajusteLancePct).toBe(10)
    expect(vigente(loc).cliques).toBe(4)
    expect(loc.chave).toBe("Canada")
  })

  it("keyword sumida vira EXCLUIDO e identidade permanece", async () => {
    const db = makeDb([
      {
        id: "kw1",
        campanhaId: "camp-a",
        tipo: "PALAVRA_CHAVE",
        chave: "sumida",
        correspondencia: "EXATA",
        correspondenciaKey: "EXATA",
        validadoVisualmente: false,
        negativado: false,
        linhas: [
          {
            id: "l0",
            indiceId: "kw1",
            capturadaEm: new Date("2026-12-01T00:00:00Z"),
            createdAt: new Date("2026-12-01T00:00:00Z"),
            origem: "MANUAL",
            status: "ATIVO",
            ajusteLancePct: 5,
            cpc: 1,
            cliques: 3,
            impressoes: 30,
            vendasConversao: 0,
            custoConversao: null,
            roi: null,
          },
        ],
      },
    ])
    await processarAdloopSnapshot(db.client, payloadIndices())
    const kw = db.indices.find((i) => i.id === "kw1")!
    expect(vigente(kw).status).toBe("EXCLUIDO")
    expect(db.indices.some((i) => i.id === "kw1")).toBe(true)
  })

  it("timeout da conta não mexe em índice", async () => {
    const db = makeDb([
      {
        id: "kw1",
        campanhaId: "camp-a",
        tipo: "PALAVRA_CHAVE",
        chave: "keto gummies",
        correspondencia: "EXATA",
        correspondenciaKey: "EXATA",
        validadoVisualmente: false,
        negativado: false,
        linhas: [
          {
            id: "l0",
            indiceId: "kw1",
            capturadaEm: new Date("2026-12-01T00:00:00Z"),
            createdAt: new Date("2026-12-01T00:00:00Z"),
            origem: "MANUAL",
            status: "ATIVO",
            ajusteLancePct: 0,
            cpc: 1,
            cliques: 1,
            impressoes: 1,
            vendasConversao: 0,
            custoConversao: null,
            roi: null,
          },
        ],
      },
    ])
    const p = payloadIndices()
    p.accounts[0].sync_ok = false
    await processarAdloopSnapshot(db.client, p)
    expect(db.indices[0].linhas).toHaveLength(1)
  })

  it("agrega a mesma keyword em dois grupos", async () => {
    const db = makeDb()
    const p = payloadIndices()
    p.campaigns[0].keywords = [
      {
        text: "keto gummies",
        match_type: "EXACT",
        status: "ENABLED",
        bid_modifier: 1.1,
        clicks: 10,
        impressions: 100,
        average_cpc: 1,
        conversions_value: 0,
        cost: 10,
        negative: false,
      },
      {
        text: "keto gummies",
        match_type: "EXACT",
        status: "PAUSED",
        bid_modifier: 1.3,
        clicks: 5,
        impressions: 40,
        average_cpc: 2,
        conversions_value: 0,
        cost: 10,
        negative: false,
      },
    ]
    await processarAdloopSnapshot(db.client, p)
    const kw = db.indices.find((i) => i.tipo === "PALAVRA_CHAVE")!
    expect(vigente(kw).cliques).toBe(15)
    expect(vigente(kw).status).toBe("ATIVO")
    expect(vigente(kw).ajusteLancePct).toBe(10)
  })

  it("reenvio com a mesma foto não insere outra linha", async () => {
    const db = makeDb()
    await processarAdloopSnapshot(db.client, payloadIndices())
    const kw = db.indices.find((i) => i.tipo === "PALAVRA_CHAVE")!
    const n = kw.linhas.length
    await processarAdloopSnapshot(db.client, payloadIndices())
    expect(kw.linhas).toHaveLength(n)
  })

  it("grava dispositivo MOBILE como SMARTPHONE com lance +20%", async () => {
    const db = makeDb()
    await processarAdloopSnapshot(db.client, payloadIndices())
    const phone = db.indices.find((i) => i.tipo === "DISPOSITIVO" && i.chave === "SMARTPHONE")
    expect(phone).toBeTruthy()
    expect(vigente(phone!).ajusteLancePct).toBe(20)
  })

  it("público nasce com rótulo de família", async () => {
    const db = makeDb()
    await processarAdloopSnapshot(db.client, payloadIndices())
    expect(db.indices.some((i) => i.chave === "Gênero · Masculino")).toBe(true)
    expect(db.indices.some((i) => i.chave === "Idade · 45-54")).toBe(true)
  })
})

describe("snapshot 1.0.0 sem eixos", () => {
  it("não cria índice quando o coletor antigo não declara os recursos", async () => {
    const db = makeDb()
    db.campanhas[0].googleAdsCampaignId = null
    db.campanhas[0].nomeCampanhaGoogleAds = "Campanha A"
    await processarAdloopSnapshot(db.client, payloadAntigo())
    expect(db.indices).toHaveLength(0)
  })
})
