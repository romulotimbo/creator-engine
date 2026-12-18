/**
 * Números da cápsula da oferta (change afiliados-oferta-capsula). Funções puras:
 * o carregador com banco fica em `oferta-capsula-loader.ts`.
 */

export type CampanhaNumeros = {
  id: string
  gasto: number | null
  comissao: number | null
  roi: number | null
}

export type TotaisOferta = { gasto: number; comissao: number; roi: number | null }

/** Gasto e comissão aprovada somados das campanhas; ROI confirmado = (comissão − gasto) / gasto. */
export function totaisOferta(campanhas: Array<Pick<CampanhaNumeros, "gasto" | "comissao">>): TotaisOferta {
  const gasto = campanhas.reduce((acc, c) => acc + (c.gasto ?? 0), 0)
  const comissao = campanhas.reduce((acc, c) => acc + (c.comissao ?? 0), 0)
  return { gasto, comissao, roi: gasto > 0 ? (comissao - gasto) / gasto : null }
}

/** Parte do gasto da oferta que é da campanha (0–1); null sem gasto na oferta. */
export function parcelaCampanha(gastoCampanha: number | null, gastoOferta: number): number | null {
  if (!(gastoOferta > 0)) return null
  return (gastoCampanha ?? 0) / gastoOferta
}

export const ABAS_OFERTA = [
  { id: "resumo", label: "Resumo" },
  { id: "campanhas", label: "Campanhas" },
  { id: "vendas", label: "Vendas" },
  { id: "decisoes", label: "Decisões" },
  { id: "sops", label: "SOPs" },
  { id: "historico", label: "Histórico" },
] as const
export type AbaOferta = (typeof ABAS_OFERTA)[number]["id"]

export function abaDaOferta(param: string | null | undefined): AbaOferta {
  return (ABAS_OFERTA.some((a) => a.id === param) ? param : "resumo") as AbaOferta
}
