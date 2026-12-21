import { converterBrlParaUsd, ehBrl } from "./ptax"
import type { serializeIndice } from "./indices"

export type IndiceSerializado = ReturnType<typeof serializeIndice>

export type IndicesFichaPayload = {
  indices: IndiceSerializado[]
  googleAdsCampaignId: string | null
  avisoCotacao: string | null
}

function conv(
  valor: number | null,
  moeda: string | null | undefined,
  ptax: number | null,
): { valor: number | null; faltou: boolean } {
  if (valor == null) return { valor: null, faltou: false }
  if (!ehBrl(moeda)) return { valor, faltou: false }
  if (ptax == null || ptax <= 0) return { valor: null, faltou: true }
  return { valor: converterBrlParaUsd(valor, ptax), faltou: false }
}

/** Converte CPC, vendas e custo BRL→USD na leitura. ROI permanece razão. */
export function converterIndicesParaFicha(
  indices: IndiceSerializado[],
  moeda: string | null | undefined,
  ptaxVenda: number | null,
): { indices: IndiceSerializado[]; avisoCotacao: string | null } {
  let faltou = false
  const out = indices.map((i) => {
    if (!i.vigente) return i
    const cpc = conv(i.vigente.cpc, moeda, ptaxVenda)
    const vendas = conv(i.vigente.vendasConversao, moeda, ptaxVenda)
    const custo = conv(i.vigente.custoConversao, moeda, ptaxVenda)
    if (cpc.faltou || vendas.faltou || custo.faltou) faltou = true
    return {
      ...i,
      vigente: {
        ...i.vigente,
        cpc: cpc.valor,
        vendasConversao: vendas.valor,
        custoConversao: custo.valor,
      },
    }
  })
  return {
    indices: out,
    avisoCotacao: faltou ? "Cotação PTAX ausente: valores em BRL não foram convertidos para dólar." : null,
  }
}
