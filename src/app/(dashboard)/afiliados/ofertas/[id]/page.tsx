import Link from "next/link"
import { notFound } from "next/navigation"
import { db } from "@/lib/db"
import {
  decimalNum,
  STATUS_DECISAO_LABELS,
  STATUS_OPERACIONAL_LABELS,
  STATUS_PRODUTO_LABELS,
  STATUS_VENDA_LABELS,
  PLATAFORMA_AFILIADO_LABELS,
  MOTIVO_ENCERRAMENTO_LABELS,
  TIPO_BRIDGE_LABELS,
} from "@/lib/afiliados"
import { TIPO_AJUSTE_LABELS } from "@/lib/afiliados/ajustes"
import { STATUS_ITEM_FILA_LABELS, STATUS_ITEM_FILA_TERMINAIS } from "@/lib/afiliados/fila"
import { faseDaOferta, FASE_OFERTA_LABELS } from "@/lib/afiliados/oferta-fase"
import { carregarSopsDaOferta } from "@/lib/sops/afiliados"
import { PageHeader, Surface, Badge, Button, EmptyState } from "@/components/ui/primitives"
import { AfiliadosMainNav } from "@/components/afiliados/afiliados-main-nav"
import { usd, pct, corRoi } from "@/components/afiliados/painel-format"
import FilaClient from "../../fila/FilaClient"
import SopsOfertaClient from "./SopsOfertaClient"
import MudarFaseOferta from "./MudarFaseOferta"
import { OfertaFichaBotao, OfertaFichaProvider, type ProdutoOperacao } from "./OfertaFichaAcoes"
import type { OfertaFormData } from "@/components/afiliados/modal-oferta-form"

export const dynamic = "force-dynamic"

const ABAS = [
  { id: "resumo", label: "Resumo" },
  { id: "campanhas", label: "Campanhas" },
  { id: "vendas", label: "Vendas" },
  { id: "decisoes", label: "Decisões" },
  { id: "sops", label: "SOPs" },
  { id: "historico", label: "Histórico" },
] as const
type Aba = (typeof ABAS)[number]["id"]

type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string }> }

const n = (v: { toString(): string } | number | null | undefined) => (v == null ? null : decimalNum(v))
const dia = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "—")
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null)

function Dado({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="ce-kicker" style={{ fontSize: 10 }}>{label}</p>
      <p style={{ fontSize: 14 }}>{children ?? "—"}</p>
    </div>
  )
}

function Grade({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: "var(--space-sm) var(--space-md)" }}>
      {children}
    </div>
  )
}

export default async function OfertaFichaPage({ params, searchParams }: Params) {
  const { id } = await params
  const abaParam = (await searchParams).aba
  const aba: Aba = (ABAS.some((a) => a.id === abaParam) ? abaParam : "resumo") as Aba

  const produtoInclude = {
    campanhas: {
      include: { contaTrafego: { select: { nome: true, slug: true } } },
      orderBy: { createdAt: "desc" as const },
    },
    statusLogs: { orderBy: { data: "desc" as const } },
  }

  const oferta = await db.ofertaDecisao.findUnique({
    where: { id },
    include: {
      network: { select: { nome: true, prazoPagamentoDias: true } },
      decisoes: { orderBy: { createdAt: "desc" } },
      produtosGerados: { include: produtoInclude, take: 1 },
    },
  })
  const produto =
    oferta?.produtosGerados[0] ??
    (oferta ? null : await db.produtoAfiliado.findFirst({ where: { id, ofertaDecisaoId: null }, include: produtoInclude }))
  if (!oferta && !produto) notFound()

  const nome = oferta?.nome ?? produto!.nome
  const fase = faseDaOferta({ statusDecisao: oferta?.statusDecisao, produto })
  const campanhas = produto?.campanhas ?? []
  const campanhaIds = campanhas.map((c) => c.id)
  const nomeCampanha = new Map(campanhas.map((c) => [c.id, c.nomeCampanhaGoogleAds]))
  const alvoIds = [...campanhaIds, ...(oferta ? [oferta.id] : [])]

  const [itensFila, vendas, ajustes, campanhaLogs] = await Promise.all([
    db.itemFila.findMany({ where: { alvoId: { in: alvoIds } }, orderBy: { createdAt: "desc" } }),
    produto
      ? db.vendaAfiliado.findMany({
          where: { OR: [{ produtoId: produto.id }, { campanhaId: { in: campanhaIds } }] },
          orderBy: { data: "desc" },
          take: 200,
        })
      : Promise.resolve([]),
    db.ajusteCampanha.findMany({ where: { campanhaId: { in: campanhaIds } }, orderBy: { data: "desc" } }),
    db.campanhaStatusLog.findMany({ where: { campanhaId: { in: campanhaIds } }, orderBy: { data: "desc" } }),
  ])
  const abertos = itensFila.filter((i) => !(STATUS_ITEM_FILA_TERMINAIS as readonly string[]).includes(i.status))

  const gasto = campanhas.reduce((acc, c) => acc + (n(c.gastoTotalAcumulado) ?? 0), 0)
  const receita = campanhas.reduce((acc, c) => acc + (n(c.receitaConfirmadaAcumulada) ?? 0), 0)
  const roi = gasto > 0 ? (receita - gasto) / gasto : null

  const contagem: Partial<Record<Aba, number>> = {
    campanhas: campanhas.length,
    vendas: vendas.length,
    decisoes: abertos.length,
  }

  const ofertaForm: OfertaFormData | null = oferta
    ? {
        id: oferta.id,
        nome: oferta.nome,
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
    <OfertaFichaProvider oferta={ofertaForm} produto={produtoOp}>
    <div>
      <PageHeader
        kicker={`Afiliados · Oferta${oferta ? "" : " (produto sem Radar)"}`}
        title={nome}
        description={`${FASE_OFERTA_LABELS[fase]}${produto ? ` · ${PLATAFORMA_AFILIADO_LABELS[produto.plataformaAfil] ?? produto.plataformaAfil}` : ""}`}
        actions={
          <>
            {produto && <OfertaFichaBotao acao="operacao">Editar operação</OfertaFichaBotao>}
            {produto && <OfertaFichaBotao acao="campanha" variant="primary">+ Campanha</OfertaFichaBotao>}
            {oferta && <OfertaFichaBotao acao="radar">Editar radar</OfertaFichaBotao>}
            {produto && (
              <Link href={`/afiliados/produtos/${produto.id}`}>
                <Button variant="ghost">Página do produto</Button>
              </Link>
            )}
          </>
        }
      />
      <AfiliadosMainNav />

      <div className="ce-animate-in" style={{ display: "flex", gap: 24, flexWrap: "wrap", marginBottom: "var(--space-md)" }}>
        <Badge variant={fase === "ESCALA" ? "default" : "secondary"}>{FASE_OFERTA_LABELS[fase]}</Badge>
        {produto && (
          <span style={{ fontSize: 13 }}>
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
        <span style={{ fontSize: 13 }}>
          Gasto <strong>{usd(gasto)}</strong> · Comissão aprovada <strong>{usd(receita)}</strong> · ROI confirmado{" "}
          <strong style={{ color: corRoi(roi) }}>{pct(roi)}</strong>
        </span>
      </div>

      <nav className="ce-persona-nav" aria-label="Seções da oferta" style={{ marginBottom: "var(--space-md)" }}>
        {ABAS.map((a) => (
          <Link key={a.id} href={`/afiliados/ofertas/${id}?aba=${a.id}`} data-active={a.id === aba} className="ce-nav-tab">
            {a.label}
            {contagem[a.id] ? ` (${contagem[a.id]})` : ""}
          </Link>
        ))}
      </nav>

      {aba === "resumo" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
          {oferta && (
            <Surface style={{ padding: "var(--space-md)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 8 }}>
                <p className="ce-kicker">Radar — por que testar</p>
                <OfertaFichaBotao acao="radar">Editar</OfertaFichaBotao>
              </div>
              <Grade>
                <Dado label="Status no Radar">{STATUS_DECISAO_LABELS[oferta.statusDecisao]}</Dado>
                <Dado label="Score">{oferta.scoreCalculado.toFixed(0)}</Dado>
                <Dado label="Comissão">{usd(n(oferta.comissaoValor))}</Dado>
                <Dado label="EPC rede">{usd(n(oferta.epcRede))}</Dado>
                <Dado label="CVR rede">{oferta.cvrRede != null ? `${n(oferta.cvrRede)}%` : "—"}</Dado>
                <Dado label="Refund">{oferta.refundPct != null ? `${n(oferta.refundPct)}%` : "—"}</Dado>
                <Dado label="Volume busca/mês">{oferta.volumeBuscaMensal?.toLocaleString("pt-BR") ?? "—"}</Dado>
                <Dado label="CPC (mín · médio · máx)">
                  {usd(n(oferta.cpcMinimo))} · {usd(n(oferta.cpcMedioEsperado))} · {usd(n(oferta.cpcMaximo))}
                </Dado>
                <Dado label="Tendência 30/60/90d">
                  {[oferta.tendenciaTrafego30d, oferta.tendenciaTrafego60d, oferta.tendenciaTrafego90d]
                    .map((t) => (t != null ? `${n(t)}%` : "—"))
                    .join(" / ")}
                  {oferta.statusTendencia ? ` (${oferta.statusTendencia})` : ""}
                </Dado>
                <Dado label="Marca permitida">{oferta.brandBiddingPermitido ? "Sim" : "Não"}</Dado>
                <Dado label="Geo prioritário">{oferta.geoPrioritario}</Dado>
                <Dado label="Rede">{oferta.network?.nome}</Dado>
                <Dado label="Termos verificados">{dia(oferta.termsVerifiedAt)}</Dado>
                <Dado label="Próxima revisão">{dia(oferta.nextReviewAt)}</Dado>
                <Dado label="Domínio">{oferta.domainUsed}</Dado>
                <Dado label="Breakeven (CPA)">{usd(n(oferta.cpaAlvoBreakeven))}</Dado>
              </Grade>
              {oferta.keywordsPrioritarias.length > 0 && (
                <p style={{ fontSize: 12, color: "var(--muted-foreground)", marginTop: 12 }}>
                  Palavras prioritárias: {oferta.keywordsPrioritarias.join(", ")}
                </p>
              )}
            </Surface>
          )}
          {produto ? (
            <Surface style={{ padding: "var(--space-md)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 8 }}>
                <p className="ce-kicker">Operação</p>
                <OfertaFichaBotao acao="operacao">Editar</OfertaFichaBotao>
              </div>
              <Grade>
                <Dado label="Status do produto">{STATUS_PRODUTO_LABELS[produto.status]}</Dado>
                <Dado label="Comissão">{usd(n(produto.comissaoValor))}</Dado>
                <Dado label="Budget de teste">{usd(n(produto.budgetTesteAlocado))}</Dado>
                <Dado label="CPA alvo (breakeven)">{usd(n(produto.cpaAlvoBreakeven))}</Dado>
                <Dado label="Início do teste">{dia(produto.dataInicioTeste)}</Dado>
                <Dado label="Domínio">{produto.domainUsed}</Dado>
                <Dado label="Landing">{produto.linkLanding ? <a href={produto.linkLanding} className="ce-link-accent" target="_blank" rel="noreferrer">abrir</a> : "—"}</Dado>
                <Dado label="Checkout">{produto.linkCheckout ? <a href={produto.linkCheckout} className="ce-link-accent" target="_blank" rel="noreferrer">abrir</a> : "—"}</Dado>
              </Grade>
              {(produto.criterioPausa || produto.criterioEscala) && (
                <div style={{ fontSize: 12, color: "var(--muted-foreground)", marginTop: 12 }}>
                  {produto.criterioPausa && <p>Critério de pausa: {produto.criterioPausa}</p>}
                  {produto.criterioEscala && <p>Critério de escala: {produto.criterioEscala}</p>}
                </div>
              )}
              <p style={{ fontSize: 12, marginTop: 12 }}>
                <Link href={`/afiliados/produtos/${produto.id}/comparativo`} className="ce-link-accent">
                  Comparativo de campanhas →
                </Link>
              </p>
            </Surface>
          ) : (
            <EmptyState>
              <p>Esta oferta ainda não virou produto. Converta-a aqui para criar o produto e as campanhas.</p>
              {oferta && oferta.statusDecisao !== "EM_EXECUCAO" && (
                <div style={{ marginTop: 12 }}>
                  <OfertaFichaBotao acao="go" variant="primary">Converter em produto</OfertaFichaBotao>
                </div>
              )}
            </EmptyState>
          )}
          {(oferta?.observacoes || produto?.observacoes) && (
            <Surface style={{ padding: "var(--space-md)" }}>
              <p className="ce-kicker" style={{ marginBottom: 8 }}>Observações</p>
              {oferta?.observacoes && <p style={{ fontSize: 13, whiteSpace: "pre-wrap" }}>{oferta.observacoes}</p>}
              {produto?.observacoes && <p style={{ fontSize: 13, whiteSpace: "pre-wrap", marginTop: 8 }}>{produto.observacoes}</p>}
            </Surface>
          )}
        </div>
      )}

      {aba === "campanhas" &&
        (campanhas.length === 0 ? (
          <EmptyState>
            <p>Nenhuma campanha.{produto ? " Crie a primeira na ficha do produto." : ""}</p>
          </EmptyState>
        ) : (
          <Surface className="ce-data-table">
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ color: "var(--muted-foreground)", fontSize: 11, textAlign: "left" }}>
                  <th style={{ padding: 8 }}>Campanha</th>
                  <th style={{ padding: 8 }}>Status</th>
                  <th style={{ padding: 8 }}>Geo</th>
                  <th style={{ padding: 8 }}>Conta</th>
                  <th style={{ padding: 8 }}>Página</th>
                  <th style={{ padding: 8, textAlign: "right" }}>Gasto</th>
                  <th style={{ padding: 8, textAlign: "right" }}>Comissão</th>
                  <th style={{ padding: 8, textAlign: "right" }}>ROI</th>
                </tr>
              </thead>
              <tbody>
                {campanhas.map((c) => (
                  <tr key={c.id} style={{ borderTop: "1px solid var(--border)" }}>
                    <td style={{ padding: 8 }}>
                      <Link href={`/afiliados/campanhas/${c.id}`} className="ce-link-accent">
                        {c.nomeCampanhaGoogleAds}
                      </Link>
                    </td>
                    <td style={{ padding: 8 }}>
                      {STATUS_OPERACIONAL_LABELS[c.status]}
                      {c.motivoEncerramento && (
                        <span style={{ fontSize: 11, color: "var(--muted-foreground)" }}> · {MOTIVO_ENCERRAMENTO_LABELS[c.motivoEncerramento]}</span>
                      )}
                    </td>
                    <td style={{ padding: 8 }}>{c.geo ?? "—"}</td>
                    <td style={{ padding: 8 }}>{c.contaTrafego?.nome ?? c.nomeContaAds ?? "—"}</td>
                    <td style={{ padding: 8 }}>{c.tipoBridge ? TIPO_BRIDGE_LABELS[c.tipoBridge] : "—"}</td>
                    <td style={{ padding: 8, textAlign: "right" }}>{usd(n(c.gastoTotalAcumulado))}</td>
                    <td style={{ padding: 8, textAlign: "right" }}>{usd(n(c.receitaConfirmadaAcumulada))}</td>
                    <td style={{ padding: 8, textAlign: "right", color: corRoi(n(c.roiReal)) }}>{pct(n(c.roiReal))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Surface>
        ))}

      {aba === "vendas" &&
        (vendas.length === 0 ? (
          <EmptyState>
            <p>Nenhuma venda registrada.</p>
          </EmptyState>
        ) : (
          <Surface className="ce-data-table">
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ color: "var(--muted-foreground)", fontSize: 11, textAlign: "left" }}>
                  <th style={{ padding: 8 }}>Data</th>
                  <th style={{ padding: 8 }}>Status</th>
                  <th style={{ padding: 8 }}>Campanha</th>
                  <th style={{ padding: 8, textAlign: "right" }}>Venda</th>
                  <th style={{ padding: 8, textAlign: "right" }}>Comissão</th>
                </tr>
              </thead>
              <tbody>
                {vendas.map((v) => (
                  <tr key={v.id} style={{ borderTop: "1px solid var(--border)" }}>
                    <td style={{ padding: 8 }}>{dia(v.data)}</td>
                    <td style={{ padding: 8 }}>{STATUS_VENDA_LABELS[v.status]}</td>
                    <td style={{ padding: 8 }}>
                      {v.campanhaId ? nomeCampanha.get(v.campanhaId) ?? v.campanhaId : <Badge variant="warning">sem campanha</Badge>}
                    </td>
                    <td style={{ padding: 8, textAlign: "right" }}>{usd(n(v.valorVenda))}</td>
                    <td style={{ padding: 8, textAlign: "right" }}>{usd(n(v.valorComissao))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Surface>
        ))}

      {aba === "decisoes" && (
        <FilaClient
          itens={abertos.map((i) => ({
            id: i.id,
            tipoAlvo: i.tipoAlvo,
            alvoId: i.alvoId,
            alvoLabel: nomeCampanha.get(i.alvoId) ?? nome,
            regra: i.regra,
            prioridade: i.prioridade,
            resumo: i.resumo,
            status: i.status,
            evidencia: i.evidencia as Record<string, unknown> | null,
            createdAt: i.createdAt.toISOString(),
          }))}
        />
      )}

      {aba === "sops" && (
        <SopsOfertaClient
          {...await carregarSopsDaOferta(db, {
            ofertaDecisaoId: oferta?.id ?? null,
            produtoId: produto?.id ?? null,
            fase,
            regrasAbertas: abertos.map((i) => i.regra),
          })}
        />
      )}

      {aba === "historico" && (
        <Historico
          eventos={[
            ...(oferta?.decisoes ?? []).map((d) => ({
              data: d.createdAt,
              tipo: "Radar",
              texto: `${d.statusAnterior ? STATUS_DECISAO_LABELS[d.statusAnterior] : "—"} → ${STATUS_DECISAO_LABELS[d.statusNovo]}: ${d.justificativa}`,
            })),
            ...(produto?.statusLogs ?? []).map((l) => ({
              data: l.data,
              tipo: l.origem === "AUTOMATICA" ? "Produto (auto)" : "Produto",
              texto: `${l.statusAnterior ? STATUS_PRODUTO_LABELS[l.statusAnterior] : "—"} → ${STATUS_PRODUTO_LABELS[l.statusNovo]}${l.motivo ? ` — ${l.motivo}` : ""}`,
            })),
            ...campanhaLogs.map((l) => ({
              data: l.data,
              tipo: "Campanha",
              texto: `${nomeCampanha.get(l.campanhaId)}: ${l.statusAnterior ? STATUS_OPERACIONAL_LABELS[l.statusAnterior] : "—"} → ${STATUS_OPERACIONAL_LABELS[l.statusNovo]}${l.motivo ? ` — ${l.motivo}` : ""}`,
            })),
            ...ajustes.map((a) => ({
              data: a.data,
              tipo: "Ajuste",
              texto: `${nomeCampanha.get(a.campanhaId)}: ${TIPO_AJUSTE_LABELS[a.tipo] ?? a.tipo} ${a.valorAnterior != null ? `${n(a.valorAnterior)} → ` : ""}${a.valorNovo != null ? n(a.valorNovo) : ""}${a.motivo ? ` — ${a.motivo}` : ""}`,
            })),
            ...itensFila
              .filter((i) => i.resolvidoEm)
              .map((i) => ({
                data: i.resolvidoEm!,
                tipo: "Fila",
                texto: `${STATUS_ITEM_FILA_LABELS[i.status]} · ${i.regra}: ${i.resumo}`,
              })),
            ...(await db.execucaoSop.findMany({
              where: {
                OR: [
                  ...(oferta ? [{ ofertaDecisaoId: oferta.id }] : []),
                  ...(produto ? [{ produtoId: produto.id }] : []),
                ],
              },
              include: { sop: { select: { titulo: true } } },
            })).map((e) => ({
              data: e.concluidaEm ?? e.iniciadaEm,
              tipo: "SOP",
              texto: `${e.sop.titulo} (v${e.versaoSop ?? "?"}) — ${e.status === "concluida" ? "concluído" : "em andamento"}`,
            })),
          ]}
        />
      )}
    </div>
    </OfertaFichaProvider>
  )
}

function Historico({ eventos }: { eventos: Array<{ data: Date; tipo: string; texto: string }> }) {
  if (eventos.length === 0) {
    return (
      <EmptyState>
        <p>Sem histórico ainda.</p>
      </EmptyState>
    )
  }
  const ordenados = [...eventos].sort((a, b) => b.data.getTime() - a.data.getTime())
  return (
    <Surface style={{ padding: "var(--space-md)" }}>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        {ordenados.map((e, i) => (
          <li key={i} style={{ display: "grid", gridTemplateColumns: "96px 110px 1fr", gap: 8, fontSize: 13 }}>
            <span style={{ color: "var(--muted-foreground)" }}>{e.data.toISOString().slice(0, 10)}</span>
            <span><Badge variant="outline">{e.tipo}</Badge></span>
            <span>{e.texto}</span>
          </li>
        ))}
      </ol>
    </Surface>
  )
}
