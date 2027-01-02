/**
 * Endereços da ficha da oferta e da campanha aberta dentro dela
 * (change afiliados-oferta-capsula). O `[id]` da oferta é a `OfertaDecisao`
 * do produto ou, quando o produto não passou pelo Radar, o próprio produto.
 */

export function ofertaIdDoProduto(produto: { id: string; ofertaDecisaoId: string | null }): string {
  return produto.ofertaDecisaoId ?? produto.id
}

export function urlOferta(ofertaId: string, aba?: string): string {
  return `/afiliados/ofertas/${ofertaId}${aba ? `?aba=${aba}` : ""}`
}

export function urlSopsOferta(ofertaId: string, campanhaId?: string | null): string {
  const q = new URLSearchParams({ aba: "sops" })
  if (campanhaId) q.set("campanha", campanhaId)
  return `/afiliados/ofertas/${ofertaId}?${q}`
}

export function urlCampanha({ campanhaId, ofertaId }: { campanhaId: string; ofertaId: string }): string {
  return `/afiliados/ofertas/${ofertaId}/campanhas/${campanhaId}`
}

/** Id da campanha aberta quando o path é `/afiliados/ofertas/<id>/campanhas/<campanhaId>`. */
export function campanhaIdDoPath(pathname: string): string | null {
  const m = pathname.match(/\/afiliados\/ofertas\/[^/]+\/campanhas\/([^/?#]+)/)
  return m ? decodeURIComponent(m[1]) : null
}
