import { Suspense } from "react"
import Link from "next/link"
import { decimalNum, PLATAFORMA_AFILIADO_LABELS, STATUS_PRODUTO_LABELS } from "@/lib/afiliados"
import { FASE_OFERTA_LABELS } from "@/lib/afiliados/oferta-fase"
import { carregarCapsulaOferta, resolverOfertaId } from "@/lib/afiliados/oferta-capsula-loader"
import { PageHeader, Badge } from "@/components/ui/primitives"
import { AfiliadosMainNav } from "@/components/afiliados/afiliados-main-nav"
import type { OfertaFormData } from "@/components/afiliados/modal-oferta-form"
import MudarFaseOferta from "./MudarFaseOferta"
import { OfertaFichaBotao, OfertaFichaProvider, type ProdutoOperacao } from "./OfertaFichaAcoes"
import type { AbaOferta } from "@/lib/afiliados/oferta-capsula"
import { AbasLista, OfertaAbasNav, OfertaNumeros } from "./OfertaCapsula"

export const dynamic = "force-dynamic"

const n = (v: { toString(): string } | number | null | undefined) => (v == null ? null : decimalNum(v))
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null)

/**
 * Cápsula da oferta (afiliados-oferta-capsula): cabeçalho, ações, números e abas
 * ficam fixos nas abas da oferta e com uma campanha aberta dentro dela.
 */
export default async function OfertaCapsulaLayout({
  params,
  children,
}: {
  params: Promise<{ id: string }>
  children: React.ReactNode
}) {
  const { id } = await params
  // `[id]` de produto que tem oferta: a página redireciona para o id da oferta
  // (mantendo aba/campanha); a cápsula não é montada para o id errado.
  if ((await resolverOfertaId(id)) !== id) return <>{children}</>
  const c = await carregarCapsulaOferta(id)
  const { oferta, produto, fase } = c

  const contagem: Partial<Record<AbaOferta, number>> = {
    campanhas: c.campanhas.length,
    vendas: c.vendasCount,
    decisoes: c.abertos.length,
  }

  const ofertaForm: OfertaFormData | null = oferta
    ? {
        id: oferta.id,
        nome: oferta.nome,
        nomeCurto: oferta.nomeCurto,
        plataformas: oferta.plataformas,
        vertical: oferta.vertical,
        geoPrioritario: oferta.geoPrioritario,
        comissaoValor: n(oferta.comissaoValor),
        epcRede: n(oferta.epcRede),
        refundPct: n(oferta.refundPct),
        cvrRede: n(oferta.cvrRede),
        cpcMinimo: n(oferta.cpcMinimo),
        cpcMaximo: n(oferta.cpcMaximo),
        cpcMedioEsperado: n(oferta.cpcMedioEsperado),
        volumeBuscaMensal: oferta.volumeBuscaMensal,
        brandBiddingPermitido: oferta.brandBiddingPermitido,
        keywordsPrioritarias: oferta.keywordsPrioritarias,
        statusDecisao: oferta.statusDecisao,
        observacoes: oferta.observacoes,
        networkId: oferta.networkId,
        nextReviewAt: iso(oferta.nextReviewAt),
        domainUsed: oferta.domainUsed,
        termsVerifiedAt: iso(oferta.termsVerifiedAt),
        discoverySource: oferta.discoverySource,
        conversionPoint: oferta.conversionPoint,
        tipoProduto: oferta.tipoProduto,
        ltvEstimadoRebill: n(oferta.ltvEstimadoRebill),
        saturacaoAfiliados: oferta.saturacaoAfiliados,
        criterioPausa: oferta.criterioPausa,
        criterioEscala: oferta.criterioEscala,
      }
    : null

  const produtoOp: ProdutoOperacao | null = produto
    ? {
        id: produto.id,
        nomeCurto: produto.nomeCurto,
        status: produto.status,
        comissaoValor: n(produto.comissaoValor),
        budgetTesteAlocado: n(produto.budgetTesteAlocado),
        cpaAlvoBreakeven: n(produto.cpaAlvoBreakeven),
        dataInicioTeste: iso(produto.dataInicioTeste),
        domainUsed: produto.domainUsed,
        linkLanding: produto.linkLanding,
        linkCheckout: produto.linkCheckout,
        criterioPausa: produto.criterioPausa,
        criterioEscala: produto.criterioEscala,
      }
    : null

  return (
    <OfertaFichaProvider ofertaId={c.ofertaId} oferta={ofertaForm} produto={produtoOp}>
      <div>
        <PageHeader
          kicker={`Afiliados · Oferta${oferta ? "" : " (produto sem Radar)"}`}
          title={c.oferta?.nomeCurto?.trim() || c.produto?.nomeCurto?.trim() || c.nome}
          description={`${FASE_OFERTA_LABELS[fase]}${produto ? ` · ${PLATAFORMA_AFILIADO_LABELS[produto.plataformaAfil] ?? produto.plataformaAfil}` : ""}`}
          actions={
            <>
              {produto && <OfertaFichaBotao acao="operacao">Editar operação</OfertaFichaBotao>}
              {produto && <OfertaFichaBotao acao="campanha" variant="primary">+ Campanha</OfertaFichaBotao>}
              {oferta && <OfertaFichaBotao acao="radar">Editar radar</OfertaFichaBotao>}
              {produto && (
                <Link href={`/afiliados/produtos/${produto.id}`} className="ce-btn ce-btn-ghost">
                  Página do produto
                </Link>
              )}
            </>
          }
        />
        <AfiliadosMainNav />

        <div className="ce-capsula-status ce-animate-in">
          <Badge variant={fase === "ESCALA" ? "default" : "secondary"}>{FASE_OFERTA_LABELS[fase]}</Badge>
          {produto && (
            <span>
              Produto: <strong>{STATUS_PRODUTO_LABELS[produto.status]}</strong>
              {produto.pausaOrigem && produto.status !== "ATIVO" && (
                <span style={{ color: "var(--muted-foreground)" }}>
                  {" "}
                  ({produto.pausaOrigem === "AUTOMATICA" ? "pausa automática — religar uma campanha reativa" : "pausa manual — reative a oferta antes de religar campanhas"})
                </span>
              )}
            </span>
          )}
          {oferta && !produto && oferta.statusDecisao !== "EM_EXECUCAO" && (
            <MudarFaseOferta ofertaId={oferta.id} statusAtual={oferta.statusDecisao} />
          )}
        </div>

        <OfertaNumeros
          totais={c.totais}
          decisoesAbertas={c.abertos.length}
          campanhas={c.campanhas.map((camp, i) => ({ ...c.numerosCampanhas[i], nome: camp.nomeCampanhaGoogleAds }))}
        />

        <Suspense fallback={<AbasLista ofertaId={c.ofertaId} contagem={contagem} />}>
          <OfertaAbasNav ofertaId={c.ofertaId} contagem={contagem} />
        </Suspense>

        {children}
      </div>
    </OfertaFichaProvider>
  )
}
