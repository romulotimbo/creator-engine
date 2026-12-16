import { db } from "@/lib/db"
import { decimalNum } from "@/lib/afiliados"
import { despertarFilaAdiada } from "@/lib/afiliados/fila"
import { leituraTrafegoDeOferta, PRODUTO_LEITURA_SELECT } from "@/lib/afiliados/pausa-produto"
import { RadarClient } from "./RadarClient"

export default async function RadarPage() {
  await despertarFilaAdiada(db)
  const [ofertas, itensPrioridade] = await Promise.all([
    db.ofertaDecisao.findMany({
      include: { produtosGerados: { select: PRODUTO_LEITURA_SELECT } },
      orderBy: { createdAt: "desc" },
    }),
    db.itemFila.findMany({
      where: { tipoAlvo: "OFERTA", regra: "radar.curvaAscendente", status: "ABERTO" },
      select: { alvoId: true, prioridade: true, resumo: true, evidencia: true },
    }),
  ])
  const prioridadePorOferta = new Map(itensPrioridade.map((i) => [i.alvoId, i]))

  const formatted = ofertas.map((o) => ({
    id: o.id,
    nome: o.nome,
    plataformas: o.plataformas,
    vertical: o.vertical,
    geoPrioritario: o.geoPrioritario,
    geosPermitidos: o.geosPermitidos,
    createdAt: o.createdAt.toISOString(),
    saturacaoAfiliados: o.saturacaoAfiliados,
    conversionPoint: o.conversionPoint,
    tipoProduto: o.tipoProduto,
    ltvEstimadoRebill: o.ltvEstimadoRebill != null ? decimalNum(o.ltvEstimadoRebill) : null,
    criterioPausa: o.criterioPausa,
    criterioEscala: o.criterioEscala,
    visitasTotais: o.visitasTotais,
    tendenciaTrafego30d: o.tendenciaTrafego30d != null ? decimalNum(o.tendenciaTrafego30d) : null,
    tendenciaTrafego60d: o.tendenciaTrafego60d != null ? decimalNum(o.tendenciaTrafego60d) : null,
    tendenciaTrafego90d: o.tendenciaTrafego90d != null ? decimalNum(o.tendenciaTrafego90d) : null,
    statusTendencia: o.statusTendencia,
    comissaoValor: o.comissaoValor != null ? decimalNum(o.comissaoValor) : null,
    epcRede: o.epcRede != null ? decimalNum(o.epcRede) : null,
    cvrRede: o.cvrRede != null ? decimalNum(o.cvrRede) : null,
    refundPct: o.refundPct != null ? decimalNum(o.refundPct) : null,
    cpcMinimo: o.cpcMinimo != null ? decimalNum(o.cpcMinimo) : null,
    cpcMaximo: o.cpcMaximo != null ? decimalNum(o.cpcMaximo) : null,
    cpcMedioEsperado: o.cpcMedioEsperado != null ? decimalNum(o.cpcMedioEsperado) : null,
    volumeBuscaMensal: o.volumeBuscaMensal,
    brandBiddingPermitido: o.brandBiddingPermitido,
    keywordsPrioritarias: o.keywordsPrioritarias,
    scoreCalculado: o.scoreCalculado,
    completudeDados: o.completudeDados,
    statusDecisao: o.statusDecisao,
    leituraTrafego: leituraTrafegoDeOferta(o),
    budgetTesteAlocado: o.budgetTesteAlocado != null ? decimalNum(o.budgetTesteAlocado) : null,
    observacoes: o.observacoes,
    networkId: o.networkId,
    nextReviewAt: o.nextReviewAt ? o.nextReviewAt.toISOString() : null,
    domainUsed: o.domainUsed,
    termsVerifiedAt: o.termsVerifiedAt ? o.termsVerifiedAt.toISOString() : null,
    discoverySource: o.discoverySource,
    curvaAscendente: prioridadePorOferta.has(o.id)
      ? {
          prioridade: prioridadePorOferta.get(o.id)!.prioridade,
          resumo: prioridadePorOferta.get(o.id)!.resumo,
          evidencia: prioridadePorOferta.get(o.id)!.evidencia as { termos?: Array<{ termo: string; janela: string | null }> } | null,
        }
      : null,
  }))

  return <RadarClient initialOfertas={formatted} />
}
