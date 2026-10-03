/**
 * Leilão de keyword do Radar (Keyword Planner).
 * Foto por oferta × geo × dia e projeção nos cinco campos já existentes
 * de OfertaDecisao. Não grava SerieTermo nem IndiceCampanha.
 */

export type PrevisaoLeilao = {
  dias: number | null
  cpcMaxUsado: number | null
  cliques: number | null
  custo: number | null
  cpcMedio: number | null
  conversoes: number | null
  cpaMedio: number | null
}

export type TermoLeilao = {
  keyword: string
  volumeMensal: number | null
  concorrencia: string | null
  indiceConcorrencia: number | null
  cpcTopoMin: number | null
  cpcTopoMax: number | null
  contemMarca: boolean
  semente: boolean
  selecionado: boolean
  previsao: PrevisaoLeilao | null
}

export type ColetaLeilao = {
  ofertaDecisaoId: string
  nome: string | null
  geo: string
  geoTargetConstant: string | null
  languageConstant: string | null
  brandBiddingPermitido: boolean
  termos: TermoLeilao[]
  previsaoAgregada: PrevisaoLeilao | null
}

export type ArquivoLeilao = {
  capturadaEm: string
  moeda: string | null
  coletas: ColetaLeilao[]
}

export type ProjecaoCampos = {
  cpcMinimo: number | null
  cpcMaximo: number | null
  cpcMedioEsperado: number | null
  volumeBuscaMensal: number | null
  keywordsPrioritarias: string[]
}

export type DecisaoProjecao =
  | { acao: "projetar"; geo: string; campos: ProjecaoCampos }
  | { acao: "anular"; campos: ProjecaoCampos }
  | { acao: "ambiguo" }

const CAMPOS_NULOS: ProjecaoCampos = {
  cpcMinimo: null,
  cpcMaximo: null,
  cpcMedioEsperado: null,
  volumeBuscaMensal: null,
  keywordsPrioritarias: [],
}

function num(v: unknown): number | null {
  if (v == null || v === "") return null
  const n = typeof v === "number" ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

function inteiro(v: unknown): number | null {
  const n = num(v)
  return n == null ? null : Math.trunc(n)
}

function texto(v: unknown): string | null {
  if (typeof v !== "string") return null
  const t = v.trim()
  return t.length > 0 ? t : null
}

function bool(v: unknown): boolean {
  return v === true
}

/** Duas casas; meio para longe de zero (CPC é não-negativo). */
export function arredondarMoeda(n: number): number {
  return Math.round(n * 100) / 100
}

function previsaoDe(raw: unknown): PrevisaoLeilao | null {
  if (raw == null || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  const previsao: PrevisaoLeilao = {
    dias: inteiro(r.dias),
    cpcMaxUsado: num(r.cpcMaxUsado),
    cliques: num(r.cliques),
    custo: num(r.custo),
    cpcMedio: num(r.cpcMedio),
    conversoes: num(r.conversoes),
    cpaMedio: num(r.cpaMedio),
  }
  const algum = Object.values(previsao).some((v) => v != null)
  return algum ? previsao : null
}

function termoDe(raw: unknown, selecionado: boolean, previsao: PrevisaoLeilao | null): TermoLeilao | null {
  if (raw == null || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  const keyword = texto(r.keyword)
  if (!keyword) return null
  return {
    keyword,
    volumeMensal: inteiro(r.volumeMensal),
    concorrencia: texto(r.concorrencia),
    indiceConcorrencia: inteiro(r.indiceConcorrencia),
    cpcTopoMin: num(r.cpcTopoMin),
    cpcTopoMax: num(r.cpcTopoMax),
    contemMarca: bool(r.contemMarca),
    semente: bool(r.semente),
    selecionado,
    previsao,
  }
}

function diaCivil(v: unknown): string | null {
  if (typeof v !== "string") return null
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(v.trim())
  return m ? m[1] : null
}

/**
 * Arquivo mais antigo que a foto já vigente não rebaixa os campos da oferta.
 * Empate no mesmo dia permite projetar de novo.
 */
export function dataPermiteProjecao(arquivo: string, vigenteAntes: string | null): boolean {
  if (vigenteAntes == null) return true
  return arquivo >= vigenteAntes
}

export function parseArquivoLeilao(raw: unknown): ArquivoLeilao {
  if (raw == null || typeof raw !== "object") {
    throw new Error("JSON de leilão inválido")
  }
  const doc = raw as Record<string, unknown>
  const capturadaEm = diaCivil(doc.geradoEm)
  if (!capturadaEm) throw new Error("geradoEm ausente ou inválido")

  const resultados = Array.isArray(doc.resultados) ? doc.resultados : []
  const coletas: ColetaLeilao[] = []

  for (const item of resultados) {
    if (item == null || typeof item !== "object") continue
    const r = item as Record<string, unknown>
    if (r.status != null && r.status !== "OK") continue
    const ofertaDecisaoId = texto(r.ofertaDecisaoId)
    const geo = texto(r.geo)
    if (!ofertaDecisaoId || !geo) continue

    const selecionadosRaw = Array.isArray(r.termosSelecionados) ? r.termosSelecionados : []
    const previsaoPorKeyword = new Map<string, PrevisaoLeilao | null>()
    const selecionadosSet = new Set<string>()
    for (const s of selecionadosRaw) {
      if (s == null || typeof s !== "object") continue
      const kw = texto((s as Record<string, unknown>).keyword)
      if (!kw) continue
      selecionadosSet.add(kw)
      previsaoPorKeyword.set(kw, previsaoDe((s as Record<string, unknown>).previsao30d))
    }

    const brutas = Array.isArray(r.ideiasBrutas) ? r.ideiasBrutas : []
    const vistos = new Set<string>()
    const termos: TermoLeilao[] = []
    for (const b of brutas) {
      if (b == null || typeof b !== "object") continue
      const kw = texto((b as Record<string, unknown>).keyword)
      if (!kw || vistos.has(kw)) continue
      vistos.add(kw)
      const termo = termoDe(b, selecionadosSet.has(kw), previsaoPorKeyword.get(kw) ?? null)
      if (termo) termos.push(termo)
    }
    for (const s of selecionadosRaw) {
      if (s == null || typeof s !== "object") continue
      const kw = texto((s as Record<string, unknown>).keyword)
      if (!kw || vistos.has(kw)) continue
      vistos.add(kw)
      const termo = termoDe(s, true, previsaoDe((s as Record<string, unknown>).previsao30d))
      if (termo) termos.push(termo)
    }

    coletas.push({
      ofertaDecisaoId,
      nome: texto(r.nome),
      geo,
      geoTargetConstant: texto(r.geoTargetConstant),
      languageConstant: texto(r.languageConstant),
      brandBiddingPermitido: r.brandBiddingPermitido !== false,
      termos,
      previsaoAgregada: previsaoDe(r.previsaoAgregada30d),
    })
  }

  return {
    capturadaEm,
    moeda: texto(doc.moeda),
    coletas,
  }
}

function temDadoDeSemente(t: TermoLeilao): boolean {
  return t.cpcTopoMin != null || t.cpcTopoMax != null || t.volumeMensal != null
}

export function conjuntoElegivel(
  termos: TermoLeilao[],
  brandBiddingPermitido: boolean,
): { termos: TermoLeilao[]; origem: "selecionados" | "sementes" } {
  const selecionados = termos.filter((t) => t.selecionado)
  const base = selecionados.length > 0 ? selecionados : termos.filter((t) => t.semente && temDadoDeSemente(t))
  const origem = selecionados.length > 0 ? "selecionados" : "sementes"
  const filtrado = brandBiddingPermitido ? base : base.filter((t) => !t.contemMarca)
  return { termos: filtrado, origem }
}

function pontoMedio(t: TermoLeilao): number | null {
  if (t.cpcTopoMin != null && t.cpcTopoMax != null) return (t.cpcTopoMin + t.cpcTopoMax) / 2
  if (t.cpcTopoMin != null) return t.cpcTopoMin
  if (t.cpcTopoMax != null) return t.cpcTopoMax
  return null
}

function cpcMedioPonderado(termos: TermoLeilao[]): number | null {
  const partes = termos
    .map((t) => ({ mid: pontoMedio(t), peso: t.volumeMensal != null && t.volumeMensal > 0 ? t.volumeMensal : 0 }))
    .filter((p): p is { mid: number; peso: number } => p.mid != null)
  if (partes.length === 0) return null
  const somaPesos = partes.reduce((s, p) => s + p.peso, 0)
  const medio = somaPesos === 0
    ? partes.reduce((s, p) => s + p.mid, 0) / partes.length
    : partes.reduce((s, p) => s + p.mid * p.peso, 0) / somaPesos
  return arredondarMoeda(medio)
}

export function projetarConjunto(
  termos: TermoLeilao[],
  origem: "selecionados" | "sementes",
  previsaoCpcMedio: number | null,
): ProjecaoCampos {
  if (termos.length === 0) return { ...CAMPOS_NULOS }

  const mins = termos.map((t) => t.cpcTopoMin).filter((v): v is number => v != null)
  const maxs = termos.map((t) => t.cpcTopoMax).filter((v): v is number => v != null)
  const volumes = termos.map((t) => t.volumeMensal).filter((v): v is number => v != null)

  const cpcMedioEsperado = origem === "selecionados" && previsaoCpcMedio != null
    ? arredondarMoeda(previsaoCpcMedio)
    : cpcMedioPonderado(termos)

  const ordenados = [...termos].sort((a, b) => {
    const va = a.volumeMensal ?? -1
    const vb = b.volumeMensal ?? -1
    if (vb !== va) return vb - va
    return a.keyword.localeCompare(b.keyword)
  })

  return {
    cpcMinimo: mins.length > 0 ? arredondarMoeda(Math.min(...mins)) : null,
    cpcMaximo: maxs.length > 0 ? arredondarMoeda(Math.max(...maxs)) : null,
    cpcMedioEsperado,
    volumeBuscaMensal: volumes.length > 0 ? Math.max(...volumes) : null,
    keywordsPrioritarias: ordenados.map((t) => t.keyword),
  }
}

function normGeo(geo: string): string {
  return geo.trim().toUpperCase()
}

export function decidirProjecao(
  coletas: Array<{ geo: string; termos: TermoLeilao[]; previsaoCpcMedio: number | null }>,
  brandBiddingPermitido: boolean,
  geoPrioritario: string | null,
): DecisaoProjecao {
  const avaliadas = coletas.map((c) => {
    const conjunto = conjuntoElegivel(c.termos, brandBiddingPermitido)
    return { ...c, ...conjunto }
  })
  const comConjunto = avaliadas.filter((c) => c.termos.length > 0)
  const prio = geoPrioritario?.trim()
  const prioMatch = prio
    ? comConjunto.find((c) => normGeo(c.geo) === normGeo(prio))
    : undefined

  if (prioMatch) {
    return {
      acao: "projetar",
      geo: prioMatch.geo,
      campos: projetarConjunto(prioMatch.termos, prioMatch.origem, prioMatch.previsaoCpcMedio),
    }
  }
  if (comConjunto.length === 1) {
    const unica = comConjunto[0]
    return {
      acao: "projetar",
      geo: unica.geo,
      campos: projetarConjunto(unica.termos, unica.origem, unica.previsaoCpcMedio),
    }
  }
  if (comConjunto.length === 0) {
    return { acao: "anular", campos: { ...CAMPOS_NULOS } }
  }
  return { acao: "ambiguo" }
}

export type TermoLeitura = TermoLeilao & { entraNaProjecao: boolean }

export type ColetaLeitura = {
  geo: string
  capturadaEm: string
  termos: TermoLeitura[]
}

export type LeilaoLeitura = {
  capturadaEm: string | null
  geoProjetado: string | null
  coletas: ColetaLeitura[]
}

/** Coletas da data mais recente e o geo que a projeção usaria hoje. */
export function leituraVigente(
  coletas: Array<{ geo: string; capturadaEm: string; termos: TermoLeilao[]; previsaoCpcMedio: number | null }>,
  brandBiddingPermitido: boolean,
  geoPrioritario: string | null,
): LeilaoLeitura {
  if (coletas.length === 0) {
    return { capturadaEm: null, geoProjetado: null, coletas: [] }
  }
  const capturadaEm = coletas.map((c) => c.capturadaEm).sort().at(-1) ?? null
  const vigentes = coletas.filter((c) => c.capturadaEm === capturadaEm)
  const decisao = decidirProjecao(vigentes, brandBiddingPermitido, geoPrioritario)
  const geoProjetado = decisao.acao === "projetar" ? decisao.geo : null
  const keywords = decisao.acao === "ambiguo" ? new Set<string>() : new Set(decisao.campos.keywordsPrioritarias)

  return {
    capturadaEm,
    geoProjetado,
    coletas: vigentes.map((c) => ({
      geo: c.geo,
      capturadaEm: c.capturadaEm,
      termos: c.termos.map((t) => ({
        ...t,
        entraNaProjecao: c.geo === geoProjetado && keywords.has(t.keyword),
      })),
    })),
  }
}
