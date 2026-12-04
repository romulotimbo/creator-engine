import { notFound } from "next/navigation"
import { db } from "@/lib/db"
import { serializeProdutoOperacional } from "@/lib/afiliados/produto"
import ProdutoFicha, { type FichaProduto } from "@/components/afiliados/produtos/ProdutoFicha"

type Params = { params: Promise<{ id: string }> }

export default async function ProdutoFichaPage({ params }: Params) {
  const { id } = await params
  const row = await db.produtoAfiliado.findUnique({
    where: { id },
    include: {
      ofertaDecisao: { select: { id: true, nome: true, vertical: true } },
    },
  })
  if (!row) notFound()

  const s = serializeProdutoOperacional(row)
  const produto: FichaProduto = {
    id: row.id,
    slug: row.slug,
    nome: row.nome,
    plataformaAfil: row.plataformaAfil,
    preco: s.preco,
    comissaoPercent: s.comissaoPercent,
    comissaoValor: s.comissaoValor,
    linkCheckout: row.linkCheckout,
    linkLanding: row.linkLanding,
    status: row.status,
    statusOperacional: row.statusOperacional,
    observacoes: row.observacoes,
    ofertaDecisaoId: row.ofertaDecisaoId,
    ofertaDecisao: row.ofertaDecisao,
    conversionPoint: row.conversionPoint,
    tipoProduto: row.tipoProduto,
    scoreOrigem: row.scoreOrigem == null ? null : Number(row.scoreOrigem),
    budgetTesteAlocado: s.budgetTesteAlocado,
    cpaAlvoBreakeven: s.cpaAlvoBreakeven,
    gastoTotalAcumulado: s.gastoTotalAcumulado,
    receitaConfirmadaAcumulada: s.receitaConfirmadaAcumulada,
    roiReal: s.roiReal,
    domainUsed: row.domainUsed,
    moeda: row.moeda,
    criterioPausa: row.criterioPausa,
    criterioEscala: row.criterioEscala,
  }

  return <ProdutoFicha produto={produto} />
}
