import { describe, it, expect } from "vitest"
import {
  agregarRetorno,
  atividadeMaisRecente,
  calcularTaxaAprovacao,
  campanhaEntraPoliticasAds,
  gastoAposPausa,
  intervaloPeriodo,
  parsePeriodoPainel,
  resumirRetorno,
  snapshotAtrasado,
  taxasPorPlataforma,
  vendaEntraNoRetornoDaOferta,
} from "./painel"
import { faseDaOferta } from "./oferta-fase"

const OPTS = { padrao: 0.8, amostraMin: 20 }

describe("calcularTaxaAprovacao", () => {
  it("usa o padrão abaixo da amostra mínima", () => {
    const t = calcularTaxaAprovacao(["APROVADA", "CANCELADA"], OPTS)
    expect(t).toEqual({ taxa: 0.8, origem: "padrao", amostra: 2 })
  })

  it("histórica conta estorno contra e ignora pendentes", () => {
    const status = [
      ...Array(15).fill("APROVADA"),
      ...Array(3).fill("CANCELADA"),
      ...Array(2).fill("ESTORNADA"),
      ...Array(10).fill("PENDENTE"),
    ]
    const t = calcularTaxaAprovacao(status, OPTS)
    expect(t.origem).toBe("historica")
    expect(t.amostra).toBe(20)
    expect(t.taxa).toBeCloseTo(0.75)
  })

  it("separa por plataforma", () => {
    const vendas = [
      ...Array(20).fill({ plataformaAfil: "CLICKBANK", status: "APROVADA" }),
      { plataformaAfil: "DIGISTORE24", status: "CANCELADA" },
    ]
    const t = taxasPorPlataforma(vendas, OPTS)
    expect(t.CLICKBANK).toMatchObject({ taxa: 1, origem: "historica" })
    expect(t.DIGISTORE24).toMatchObject({ taxa: 0.8, origem: "padrao" })
  })
})

describe("resumirRetorno", () => {
  it("confirmado só com aprovadas; projetado pondera pendentes pela taxa da plataforma", () => {
    const r = resumirRetorno(
      100,
      [
        { campanhaId: "c1", produtoId: "p", plataformaAfil: "CLICKBANK", status: "APROVADA", valorComissao: 80 },
        { campanhaId: "c1", produtoId: "p", plataformaAfil: "CLICKBANK", status: "PENDENTE", valorComissao: 100 },
        { campanhaId: "c1", produtoId: "p", plataformaAfil: "OUTRO", status: "PENDENTE", valorComissao: 50 },
        { campanhaId: "c1", produtoId: "p", plataformaAfil: "CLICKBANK", status: "ESTORNADA", valorComissao: 999 },
      ],
      { CLICKBANK: { taxa: 0.5, origem: "historica", amostra: 30 } },
      0.8,
    )
    expect(r.comissaoAprovada).toBe(80)
    expect(r.comissaoPendente).toBe(150)
    expect(r.comissaoEstornada).toBe(999)
    expect(r.comissaoProjetada).toBeCloseTo(80 + 50 + 40)
    expect(r.lucro).toBe(-20)
    expect(r.cpaReal).toBe(100)
    expect(r.roiConfirmado).toBeCloseTo(-0.2)
    expect(r.roiProjetado).toBeCloseTo(0.7)
  })

  it("sem gasto não inventa ROI", () => {
    expect(resumirRetorno(0, [], {}, 0.8).roiConfirmado).toBeNull()
  })

  it("venda SMARTADV sem campanha entra no Placar pela data da venda", () => {
    const r = resumirRetorno(
      37.76,
      [
        {
          campanhaId: null,
          produtoId: "prod-melara",
          plataformaAfil: "SMARTADV",
          status: "APROVADA",
          valorComissao: 54,
        },
      ],
      {},
      0.8,
    )
    expect(r.comissaoAprovada).toBe(54)
    expect(r.lucro).toBeCloseTo(54 - 37.76)
  })
})

describe("vendaEntraNoRetornoDaOferta", () => {
  it("oferta ativa Melara inclui venda do produto mesmo sem campanhaId", () => {
    const ids = new Set(["camp-melara"])
    expect(
      vendaEntraNoRetornoDaOferta(
        { produtoId: "prod-melara", campanhaId: null },
        "prod-melara",
        ids,
      ),
    ).toBe(true)
    expect(
      vendaEntraNoRetornoDaOferta(
        { produtoId: "prod-katori", campanhaId: null },
        "prod-melara",
        ids,
      ),
    ).toBe(false)
  })
})

describe("agregarRetorno", () => {
  it("recorta por fase atual e conta venda sem campanha só no total", () => {
    const out = agregarRetorno(
      [
        { id: "t", status: "TESTANDO", gastoPeriodo: 40 },
        { id: "e", status: "ESCALANDO", gastoPeriodo: 60 },
        { id: "p", status: "PAUSADO", gastoPeriodo: 10 },
      ],
      [
        { campanhaId: "e", produtoId: null, plataformaAfil: "X", status: "APROVADA", valorComissao: 120 },
        { campanhaId: null, produtoId: null, plataformaAfil: "X", status: "APROVADA", valorComissao: 10 },
      ],
      {},
      0.8,
    )
    expect(out.total.gasto).toBe(110)
    expect(out.total.comissaoAprovada).toBe(130)
    expect(out.teste.gasto).toBe(40)
    expect(out.escala.comissaoAprovada).toBe(120)
    expect(out.escala.roiConfirmado).toBeCloseTo(1)
    expect(out.vendasSemCampanha).toBe(1)
  })
})

describe("saúde dos dados", () => {
  const d = (s: string) => new Date(`${s}T00:00:00Z`)

  it("gasto após pausa ignora o próprio dia da pausa", () => {
    const g = gastoAposPausa({ status: "PAUSADO" }, new Date("2026-12-05T15:00:00Z"), [
      { dataSnapshot: d("2026-12-05"), gasto: 10 },
      { dataSnapshot: d("2026-12-06"), gasto: 3 },
      { dataSnapshot: d("2026-12-07"), gasto: 0 },
    ])
    expect(g).toBe(3)
  })

  it("campanha no ar não tem divergência", () => {
    expect(gastoAposPausa({ status: "TESTANDO" }, d("2026-12-01"), [{ dataSnapshot: d("2026-12-02"), gasto: 5 }])).toBe(0)
  })

  it("snapshot atrasado só para campanha no ar", () => {
    const agora = new Date("2026-12-11T12:00:00Z")
    const base = { dataInicio: d("2026-11-01"), createdAt: d("2026-11-01") }
    expect(snapshotAtrasado({ ...base, status: "TESTANDO" }, d("2026-12-10"), agora)).toBe(false)
    expect(snapshotAtrasado({ ...base, status: "TESTANDO" }, d("2026-12-08"), agora)).toBe(true)
    expect(snapshotAtrasado({ ...base, status: "PAUSADO" }, d("2026-12-01"), agora)).toBe(false)
    expect(snapshotAtrasado({ ...base, status: "ESCALANDO", dataInicio: d("2026-12-10") }, null, agora)).toBe(false)
  })
})

describe("atividade mais recente (snapshot × índice)", () => {
  const d = (s: string) => new Date(`${s}T00:00:00Z`)
  const dia = (x: { data: Date } | null) => x?.data.toISOString().slice(0, 10)

  it("só snapshot, só índice, nenhum", () => {
    expect(atividadeMaisRecente(d("2026-12-15"), null)).toEqual({ data: d("2026-12-15"), origem: "snapshot" })
    expect(atividadeMaisRecente(null, new Date("2026-12-17T15:00:00Z"))).toEqual({ data: d("2026-12-17"), origem: "indice" })
    expect(atividadeMaisRecente(null, null)).toBeNull()
  })

  it("vence a data maior; empate fica com o snapshot", () => {
    expect(atividadeMaisRecente(d("2026-12-15"), new Date("2026-12-17T15:00:00Z"))?.origem).toBe("indice")
    expect(atividadeMaisRecente(d("2026-12-17"), new Date("2026-12-15T15:00:00Z"))?.origem).toBe("snapshot")
    expect(atividadeMaisRecente(d("2026-12-17"), new Date("2026-12-17T15:00:00Z"))?.origem).toBe("snapshot")
  })

  it("capturadaEm vira o dia civil de São Paulo", () => {
    // 17/12 02:30 UTC = 16/12 23:30 em São Paulo
    expect(dia(atividadeMaisRecente(null, new Date("2026-12-17T02:30:00Z")))).toBe("2026-12-16")
  })

  describe("cenários da spec (hoje = 18/12)", () => {
    const agora = new Date("2026-12-18T15:00:00Z")
    const base = { dataInicio: d("2026-11-01"), createdAt: d("2026-11-01") }
    const atrasado = (status: string, snap: Date | null, indice: Date | null) =>
      snapshotAtrasado({ ...base, status }, atividadeMaisRecente(snap, indice)?.data ?? null, agora)

    it("índice em 17/12 tira do alerta", () => {
      expect(atrasado("TESTANDO", d("2026-12-15"), new Date("2026-12-17T14:00:00Z"))).toBe(false)
    })

    it("índice em 15/12 não esconde ingestão parada", () => {
      expect(atrasado("ESCALANDO", d("2026-12-14"), new Date("2026-12-15T14:00:00Z"))).toBe(true)
      expect(atividadeMaisRecente(d("2026-12-14"), new Date("2026-12-15T14:00:00Z"))?.origem).toBe("indice")
    })

    it("campanha pausada não entra", () => {
      expect(atrasado("PAUSADO", d("2026-12-08"), null)).toBe(false)
    })

    it("coleta de índice hoje não tira do alerta se o snapshot está velho", () => {
      // Loader só passa linha MANUAL; COLETA de 18/12 não entra em ultimaLinhaIndice.
      expect(atrasado("TESTANDO", d("2026-12-14"), null)).toBe(true)
      expect(atividadeMaisRecente(d("2026-12-14"), null)?.origem).toBe("snapshot")
    })
  })
})

describe("chip Políticas Ads", () => {
  const limited = { approved_limited_count: 1, disapproved_count: 0 }
  const disapproved = { approved_limited_count: 0, disapproved_count: 1 }

  it("PAUSADO com anúncio limitado fica de fora", () => {
    expect(
      campanhaEntraPoliticasAds({
        status: "PAUSADO",
        adsPrimaryStatus: "PAUSED",
        adsAdCompliance: limited,
      }),
    ).toBe(false)
  })

  it("ENCERRADO com anúncio reprovado fica de fora", () => {
    expect(
      campanhaEntraPoliticasAds({
        status: "ENCERRADO",
        adsPrimaryStatus: "PAUSED",
        adsAdCompliance: disapproved,
      }),
    ).toBe(false)
  })

  it("TESTANDO com anúncio limitado entra", () => {
    expect(
      campanhaEntraPoliticasAds({
        status: "TESTANDO",
        adsPrimaryStatus: "ELIGIBLE",
        adsAdCompliance: limited,
      }),
    ).toBe(true)
  })

  it("ESCALANDO com primary LIMITED entra", () => {
    expect(
      campanhaEntraPoliticasAds({
        status: "ESCALANDO",
        adsPrimaryStatus: "LIMITED",
        adsAdCompliance: { approved_limited_count: 0, disapproved_count: 0 },
      }),
    ).toBe(true)
  })

  it("voltar a TESTANDO com limited reacende", () => {
    const compliance = limited
    expect(
      campanhaEntraPoliticasAds({
        status: "PAUSADO",
        adsPrimaryStatus: "PAUSED",
        adsAdCompliance: compliance,
      }),
    ).toBe(false)
    expect(
      campanhaEntraPoliticasAds({
        status: "TESTANDO",
        adsPrimaryStatus: "LIMITED",
        adsAdCompliance: compliance,
      }),
    ).toBe(true)
  })
})

describe("período", () => {
  it("mês corrente começa no dia 1 e default é mes", () => {
    const { inicio, fim } = intervaloPeriodo("mes", new Date("2026-12-11T20:00:00Z"))
    expect(inicio.toISOString().slice(0, 10)).toBe("2026-12-01")
    expect(fim.toISOString().slice(0, 10)).toBe("2026-12-11")
    expect(parsePeriodoPainel("xpto")).toBe("mes")
  })

  it("7d inclui hoje", () => {
    const { inicio } = intervaloPeriodo("7d", new Date("2026-12-11T20:00:00Z"))
    expect(inicio.toISOString().slice(0, 10)).toBe("2026-12-05")
  })
})

describe("faseDaOferta", () => {
  it("campanha manda quando há produto", () => {
    expect(faseDaOferta({ statusDecisao: "EM_EXECUCAO", produto: { status: "ATIVO", campanhas: [{ status: "TESTANDO" }, { status: "ESCALANDO" }] } })).toBe("ESCALA")
    expect(faseDaOferta({ produto: { status: "ATIVO", campanhas: [{ status: "TESTANDO" }] } })).toBe("TESTE")
    expect(faseDaOferta({ produto: { status: "ATIVO", campanhas: [] } })).toBe("APROVADA")
    expect(faseDaOferta({ produto: { status: "ATIVO", campanhas: [{ status: "ENCERRADO" }] } })).toBe("PAUSADA")
    expect(faseDaOferta({ produto: { status: "ARQUIVADO", campanhas: [{ status: "ENCERRADO" }] } })).toBe("ENCERRADA")
  })

  it("sem produto segue o Radar", () => {
    expect(faseDaOferta({ statusDecisao: "ANALISE" })).toBe("ANALISE")
    expect(faseDaOferta({ statusDecisao: "APROVADO_TESTE" })).toBe("APROVADA")
    expect(faseDaOferta({ statusDecisao: "DESCARTADO" })).toBe("DESCARTADA")
  })
})
