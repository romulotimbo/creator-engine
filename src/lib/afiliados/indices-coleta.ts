import type { CorrespondenciaKeyword, StatusIndiceCampanha } from "@prisma/client"

export const RECURSO_KEYWORD = "keyword_view"
export const RECURSO_DEVICE = "device"
export const RECURSO_LOCATION = "location_view"

export const FAMILIA_PUBLICO = ["AUDIENCE", "GENDER", "AGE_RANGE", "INCOME_RANGE", "PARENTAL_STATUS"] as const
export type FamiliaPublico = (typeof FAMILIA_PUBLICO)[number]

export const RECURSO_POR_FAMILIA: Record<FamiliaPublico, string> = {
  AUDIENCE: "audience_view",
  GENDER: "gender_view",
  AGE_RANGE: "age_range_view",
  INCOME_RANGE: "income_range_view",
  PARENTAL_STATUS: "parental_status_view",
}

export const ROTULO_FAMILIA: Record<FamiliaPublico, string> = {
  AUDIENCE: "Audiência",
  GENDER: "Gênero",
  AGE_RANGE: "Idade",
  INCOME_RANGE: "Renda",
  PARENTAL_STATUS: "Parental",
}

export type MetricasColetaIndice = {
  average_cpc?: number | null
  clicks?: number | null
  impressions?: number | null
  conversions_value?: number | null
  cost_per_conversion?: number | null
  cost?: number | null
  conversions?: number | null
}

export type ItemColetaIndice = MetricasColetaIndice & {
  status: string
  bid_modifier?: number | null
}

export type FotoIndice = {
  status: StatusIndiceCampanha
  ajusteLancePct: number
  cpc: number | null
  cliques: number | null
  impressoes: number | null
  vendasConversao: number | null
  custoConversao: number | null
  roi: number | null
}

/** `(bid_modifier - 1) × 100`; nulo → 0; 0 → -100. */
export function ajusteLancePctDeBidModifier(mod: number | null | undefined): number {
  if (mod == null || Number.isNaN(mod)) return 0
  return Math.round((mod - 1) * 10000) / 100
}

export function correspondenciaDeMatchType(match: string): CorrespondenciaKeyword | null {
  const m = match.trim().toUpperCase()
  if (m === "EXACT" || m === "EXATA") return "EXATA"
  if (m === "PHRASE" || m === "FRASE") return "FRASE"
  if (m === "BROAD" || m === "AMPLA") return "AMPLA"
  return null
}

export function chaveDispositivoDeAds(device: string): "SMARTPHONE" | "TABLET" | "COMPUTADOR" | null {
  const d = device.trim().toUpperCase()
  if (d === "MOBILE" || d === "SMARTPHONE") return "SMARTPHONE"
  if (d === "TABLET") return "TABLET"
  if (d === "DESKTOP" || d === "COMPUTADOR") return "COMPUTADOR"
  return null
}

export function rotuloPublico(family: FamiliaPublico, name: string): string {
  return `${ROTULO_FAMILIA[family]} · ${name.trim()}`
}

export function familiaDoRotuloPublico(chave: string): FamiliaPublico | null {
  for (const family of FAMILIA_PUBLICO) {
    if (chave.startsWith(`${ROTULO_FAMILIA[family]} · `)) return family
  }
  return null
}

export function statusIndiceDeAds(status: string): StatusIndiceCampanha {
  const s = status.trim().toUpperCase()
  if (s === "ENABLED" || s === "ATIVO") return "ATIVO"
  if (s === "PAUSED" || s === "PAUSADO") return "PAUSADO"
  return "EXCLUIDO"
}

function n(v: number | null | undefined): number | null {
  return v == null || Number.isNaN(v) ? null : v
}

function custoDe(item: MetricasColetaIndice): number | null {
  if (item.cost != null) return item.cost
  if (item.average_cpc != null && item.clicks != null) return item.average_cpc * item.clicks
  if (item.cost_per_conversion != null && item.conversions != null) {
    return item.cost_per_conversion * item.conversions
  }
  return null
}

export function fotoDeItem(item: ItemColetaIndice, comRoi: boolean): FotoIndice {
  const cliques = n(item.clicks)
  const cpc = n(item.average_cpc)
  const vendas = n(item.conversions_value)
  const custoConv = n(item.cost_per_conversion)
  const custo = custoDe(item)
  const roi = comRoi && custo != null && custo > 0 && vendas != null ? vendas / custo : null
  return {
    status: statusIndiceDeAds(item.status),
    ajusteLancePct: ajusteLancePctDeBidModifier(item.bid_modifier),
    cpc,
    cliques,
    impressoes: n(item.impressions),
    vendasConversao: vendas,
    custoConversao: custoConv,
    roi,
  }
}

function statusAgregado(statuses: StatusIndiceCampanha[]): StatusIndiceCampanha {
  if (statuses.includes("ATIVO")) return "ATIVO"
  if (statuses.includes("PAUSADO")) return "PAUSADO"
  return "EXCLUIDO"
}

/**
 * Mesmo critério em vários grupos: soma cliques/impressões/vendas/custo;
 * CPC = custo ÷ cliques; custo de conversão = custo ÷ conversões;
 * status ATIVO > PAUSADO > EXCLUIDO; lance do grupo com mais impressões
 * (empate: maior bid_modifier).
 */
export function agregarItensColeta<T extends ItemColetaIndice>(itens: T[], comRoi: boolean): FotoIndice | null {
  if (itens.length === 0) return null
  if (itens.length === 1) return fotoDeItem(itens[0], comRoi)

  let cliques = 0
  let impressoes = 0
  let vendas = 0
  let custo = 0
  let conversoes = 0
  let temCliques = false
  let temImpressoes = false
  let temVendas = false
  let temCusto = false
  let temConversoes = false

  for (const item of itens) {
    if (item.clicks != null) {
      cliques += item.clicks
      temCliques = true
    }
    if (item.impressions != null) {
      impressoes += item.impressions
      temImpressoes = true
    }
    if (item.conversions_value != null) {
      vendas += item.conversions_value
      temVendas = true
    }
    const c = custoDe(item)
    if (c != null) {
      custo += c
      temCusto = true
    }
    if (item.conversions != null) {
      conversoes += item.conversions
      temConversoes = true
    }
  }

  const lanceFonte = [...itens].sort((a, b) => {
    const ia = a.impressions ?? 0
    const ib = b.impressions ?? 0
    if (ib !== ia) return ib - ia
    return (b.bid_modifier ?? 1) - (a.bid_modifier ?? 1)
  })[0]

  const cpc = temCusto && temCliques && cliques > 0 ? custo / cliques : n(lanceFonte.average_cpc)
  const custoConv =
    temCusto && temConversoes && conversoes > 0 ? custo / conversoes : n(lanceFonte.cost_per_conversion)
  const roi = comRoi && temCusto && custo > 0 && temVendas ? vendas / custo : null

  return {
    status: statusAgregado(itens.map((i) => statusIndiceDeAds(i.status))),
    ajusteLancePct: ajusteLancePctDeBidModifier(lanceFonte.bid_modifier),
    cpc,
    cliques: temCliques ? cliques : null,
    impressoes: temImpressoes ? impressoes : null,
    vendasConversao: temVendas ? vendas : null,
    custoConversao: custoConv,
    roi,
  }
}

function quaseIgual(a: number | null, b: number | null): boolean {
  if (a == null && b == null) return true
  if (a == null || b == null) return false
  return Math.abs(a - b) < 1e-6
}

export function fotoIgual(a: FotoIndice, b: FotoIndice): boolean {
  return (
    a.status === b.status &&
    quaseIgual(a.ajusteLancePct, b.ajusteLancePct) &&
    quaseIgual(a.cpc, b.cpc) &&
    quaseIgual(a.cliques, b.cliques) &&
    quaseIgual(a.impressoes, b.impressoes) &&
    quaseIgual(a.vendasConversao, b.vendasConversao) &&
    quaseIgual(a.custoConversao, b.custoConversao) &&
    quaseIgual(a.roi, b.roi)
  )
}

export function chaveKeyword(texto: string, correspondencia: string): string {
  return `${texto.trim().toLowerCase()}::${correspondencia}`
}
