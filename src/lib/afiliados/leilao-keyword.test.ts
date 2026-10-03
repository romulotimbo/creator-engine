import { describe, expect, it } from "vitest"
import {
  dataPermiteProjecao,
  decidirProjecao,
  parseArquivoLeilao,
  type TermoLeilao,
} from "./leilao-keyword"

function termo(partial: Partial<TermoLeilao> & Pick<TermoLeilao, "keyword">): TermoLeilao {
  return {
    volumeMensal: null,
    concorrencia: null,
    indiceConcorrencia: null,
    cpcTopoMin: null,
    cpcTopoMax: null,
    contemMarca: false,
    semente: false,
    selecionado: false,
    previsao: null,
    ...partial,
  }
}

describe("projeção do leilão", () => {
  it("seleção com previsão usa o CPC médio agregado", () => {
    const decisao = decidirProjecao(
      [{
        geo: "US",
        previsaoCpcMedio: 2.46,
        termos: [
          termo({ keyword: "ergo pillow", volumeMensal: 33100, cpcTopoMin: 1.2, cpcTopoMax: 2.45, selecionado: true, semente: true }),
          termo({ keyword: "ergonomic pillow", volumeMensal: 8100, cpcTopoMin: 0.9, cpcTopoMax: 3.1, selecionado: true }),
        ],
      }],
      true,
      null,
    )
    expect(decisao.acao).toBe("projetar")
    if (decisao.acao !== "projetar") return
    expect(decisao.campos.cpcMedioEsperado).toBe(2.46)
    expect(decisao.campos.cpcMinimo).toBe(0.9)
    expect(decisao.campos.cpcMaximo).toBe(3.1)
    expect(decisao.campos.volumeBuscaMensal).toBe(33100)
    expect(decisao.campos.keywordsPrioritarias[0]).toBe("ergo pillow")
  })

  it("semente 1.12–3.94 vira médio 2.53 e volume 260", () => {
    const decisao = decidirProjecao(
      [{
        geo: "GLOBAL",
        previsaoCpcMedio: null,
        termos: [
          termo({
            keyword: "aquafusion hydrogen bottle",
            volumeMensal: 260,
            cpcTopoMin: 1.12,
            cpcTopoMax: 3.94,
            contemMarca: true,
            semente: true,
          }),
        ],
      }],
      true,
      null,
    )
    expect(decisao.acao).toBe("projetar")
    if (decisao.acao !== "projetar") return
    expect(decisao.campos).toMatchObject({
      cpcMinimo: 1.12,
      cpcMaximo: 3.94,
      cpcMedioEsperado: 2.53,
      volumeBuscaMensal: 260,
      keywordsPrioritarias: ["aquafusion hydrogen bottle"],
    })
  })

  it("volume é o termo cabeça, não a soma", () => {
    const decisao = decidirProjecao(
      [{
        geo: "GLOBAL",
        previsaoCpcMedio: 1.25,
        termos: [
          termo({ keyword: "eco fuel", volumeMensal: 8100, cpcTopoMin: 1, cpcTopoMax: 3, selecionado: true }),
          termo({ keyword: "eco fuel saver", volumeMensal: 4000, cpcTopoMin: 0.5, cpcTopoMax: 1.5, selecionado: true }),
        ],
      }],
      true,
      null,
    )
    expect(decisao.acao).toBe("projetar")
    if (decisao.acao !== "projetar") return
    expect(decisao.campos.volumeBuscaMensal).toBe(8100)
  })

  it("marca proibida anula os cinco campos e a palavra continua na foto", () => {
    const termos = [
      termo({
        keyword: "lulutox detox tea",
        volumeMensal: 201000,
        cpcTopoMin: 0.36,
        cpcTopoMax: 1.54,
        contemMarca: true,
        semente: true,
      }),
    ]
    const decisao = decidirProjecao(
      [{ geo: "GLOBAL", previsaoCpcMedio: null, termos }],
      false,
      null,
    )
    expect(decisao.acao).toBe("anular")
    if (decisao.acao !== "anular") return
    expect(decisao.campos).toEqual({
      cpcMinimo: null,
      cpcMaximo: null,
      cpcMedioEsperado: null,
      volumeBuscaMensal: null,
      keywordsPrioritarias: [],
    })
    expect(termos).toHaveLength(1)
    expect(termos[0].cpcTopoMin).toBe(0.36)
  })

  it("dois geos elegíveis sem prioritário não projetam", () => {
    const termoUs = termo({ keyword: "memframe", volumeMensal: 1000, cpcTopoMin: 1, cpcTopoMax: 2, semente: true })
    const termoUk = termo({ keyword: "memframe", volumeMensal: 800, cpcTopoMin: 0.8, cpcTopoMax: 1.6, semente: true })
    const decisao = decidirProjecao(
      [
        { geo: "US", previsaoCpcMedio: null, termos: [termoUs] },
        { geo: "UK", previsaoCpcMedio: null, termos: [termoUk] },
      ],
      true,
      null,
    )
    expect(decisao.acao).toBe("ambiguo")
  })

  it("geo prioritário desempatado", () => {
    const decisao = decidirProjecao(
      [
        { geo: "US", previsaoCpcMedio: 2, termos: [termo({ keyword: "a", volumeMensal: 500, cpcTopoMin: 1, cpcTopoMax: 2, selecionado: true })] },
        { geo: "CA", previsaoCpcMedio: 9, termos: [termo({ keyword: "b", volumeMensal: 9000, cpcTopoMin: 4, cpcTopoMax: 8, selecionado: true })] },
      ],
      true,
      "us",
    )
    expect(decisao.acao).toBe("projetar")
    if (decisao.acao !== "projetar") return
    expect(decisao.geo).toBe("US")
    expect(decisao.campos.cpcMedioEsperado).toBe(2)
  })

  it("arquivo mais antigo não rebaixa", () => {
    expect(dataPermiteProjecao("2026-09-01", "2026-10-03")).toBe(false)
    expect(dataPermiteProjecao("2026-10-03", "2026-10-03")).toBe(true)
    expect(dataPermiteProjecao("2026-10-03", null)).toBe(true)
  })

  it("CPC ausente permanece null", () => {
    const arquivo = parseArquivoLeilao({
      geradoEm: "2026-10-03",
      moeda: "USD",
      resultados: [{
        ofertaDecisaoId: "of-1",
        nome: "Sem lance",
        geo: "US",
        status: "OK",
        brandBiddingPermitido: true,
        termosSelecionados: [],
        ideiasBrutas: [{
          keyword: "buy something",
          volumeMensal: null,
          concorrencia: "UNSPECIFIED",
          indiceConcorrencia: null,
          cpcTopoMin: null,
          cpcTopoMax: null,
          contemMarca: false,
          semente: true,
        }],
      }],
    })
    const termoParse = arquivo.coletas[0].termos[0]
    expect(termoParse.cpcTopoMin).toBeNull()
    expect(termoParse.cpcTopoMax).toBeNull()
    expect(termoParse.volumeMensal).toBeNull()
    const decisao = decidirProjecao(
      [{ geo: "US", previsaoCpcMedio: null, termos: arquivo.coletas[0].termos }],
      true,
      null,
    )
    expect(decisao.acao).toBe("anular")
  })
})
