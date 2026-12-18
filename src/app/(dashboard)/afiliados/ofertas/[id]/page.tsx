import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { db } from "@/lib/db"
import {
  decimalNum,
  STATUS_DECISAO_LABELS,
  STATUS_OPERACIONAL_LABELS,
  STATUS_PRODUTO_LABELS,
  STATUS_VENDA_LABELS,
  MOTIVO_ENCERRAMENTO_LABELS,
  TIPO_BRIDGE_LABELS,
} from "@/lib/afiliados"
import { TIPO_AJUSTE_LABELS } from "@/lib/afiliados/ajustes"
import { STATUS_ITEM_FILA_LABELS } from "@/lib/afiliados/fila"
import { carregarCapsulaOferta, resolverOfertaId } from "@/lib/afiliados/oferta-capsula-loader"
import { urlCampanha, urlOferta } from "@/lib/afiliados/urls"
import { carregarSopsDaOferta } from "@/lib/sops/afiliados"
import { Surface, Badge, EmptyState } from "@/components/ui/primitives"
import { usd, pct, corRoi, dataPainel } from "@/components/afiliados/painel-format"
import FilaClient from "../../fila/FilaClient"
import SopsOfertaClient from "./SopsOfertaClient"
import { OfertaFichaBotao } from "./OfertaFichaAcoes"
import { abaDaOferta } from "@/lib/afiliados/oferta-capsula"

export const dynamic = "force-dynamic"

type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string }> }

const n = (v: { toString(): string } | number | null | undefined) => (v == null ? null : decimalNum(v))
const dia = (d: Date | null | undefined) => (d ? dataPainel(d.toISOString()) : "—")

function Dado({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="ce-ficha-dado">
      <p className="ce-painel-label">{label}</p>
      <p>{children ?? "—"}</p>
    </div>
  )
}

function Grade({ children }: { children: React.ReactNode }) {
  return (
    <div className="ce-ficha-grade">{children}</div>
  )
}

/** Conteúdo da aba da oferta; cabeçalho, números e abas vêm do layout (cápsula). */
export default async function OfertaFichaPage({ params, searchParams }: Params) {
  const { id } = await params
  const abaParam = (await searchParams).aba
  const aba = abaDaOferta(abaParam)

  const canonico = await resolverOfertaId(id)
  if (!canonico) notFound()
  if (canonico !== id) redirect(urlOferta(canonico, abaParam ? aba : undefined))

  const { oferta, produto, nome, fase, campanhas, itensFila, abertos, ofertaId } = await carregarCapsulaOferta(id)
  const campanhaIds = campanhas.map((c) => c.id)
  const nomeCampanha = new Map(campanhas.map((c) => [c.id, c.nomeCampanhaGoogleAds]))

  const [vendas, ajustes, campanhaLogs] = await Promise.all([
    produto && aba === "vendas"
      ? db.vendaAfiliado.findMany({
          where: { OR: [{ produtoId: produto.id }, { campanhaId: { in: campanhaIds } }] },
          orderBy: { data: "desc" },
          take: 200,
        })
      : Promise.resolve([]),
    aba === "historico"
      ? db.ajusteCampanha.findMany({ where: { campanhaId: { in: campanhaIds } }, orderBy: { data: "desc" } })
      : Promise.resolve([]),
    aba === "historico"
      ? db.campanhaStatusLog.findMany({ where: { campanhaId: { in: campanhaIds } }, orderBy: { data: "desc" } })
      : Promise.resolve([]),
  ])

  return (
    <>
      {aba === "resumo" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
          {oferta && (
            <Surface style={{ padding: "var(--space-md)" }}>
              <div className="ce-ficha-bloco-head">
                <h2 className="font-display">Radar — por que testar</h2>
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
              <div className="ce-ficha-bloco-head">
                <h2 className="font-display">Operação</h2>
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
              <div className="ce-ficha-bloco-head">
                <h2 className="font-display">Observações</h2>
              </div>
              {oferta?.observacoes && <p style={{ fontSize: 13, whiteSpace: "pre-wrap" }}>{oferta.observacoes}</p>}
              {produto?.observacoes && <p style={{ fontSize: 13, whiteSpace: "pre-wrap", marginTop: 8 }}>{produto.observacoes}</p>}
            </Surface>
          )}
        </div>
      )}

      {aba === "campanhas" &&
        (campanhas.length === 0 ? (
          <EmptyState>
            <p>Nenhuma campanha.{produto ? " Crie a primeira em + Campanha." : ""}</p>
          </EmptyState>
        ) : (
          <Surface className="ce-ofertas-scroll">
            <table className="ce-ofertas-table" data-estatica="true">
              <thead>
                <tr>
                  <th scope="col">Campanha</th>
                  <th scope="col">Status</th>
                  <th scope="col">Geo</th>
                  <th scope="col">Conta</th>
                  <th scope="col">Página</th>
                  <th scope="col" data-num="true">Gasto</th>
                  <th scope="col" data-num="true">Comissão</th>
                  <th scope="col" data-num="true">ROI</th>
                </tr>
              </thead>
              <tbody>
                {campanhas.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link href={urlCampanha({ campanhaId: c.id, ofertaId })} className="ce-link-accent ce-ofertas-nome">
                        {c.nomeCampanhaGoogleAds}
                      </Link>
                    </td>
                    <td>
                      {STATUS_OPERACIONAL_LABELS[c.status]}
                      {c.motivoEncerramento && (
                        <span className="ce-ofertas-nota">· {MOTIVO_ENCERRAMENTO_LABELS[c.motivoEncerramento]}</span>
                      )}
                    </td>
                    <td>{c.geo ?? "—"}</td>
                    <td>{c.contaTrafego?.nome ?? c.nomeContaAds ?? "—"}</td>
                    <td>{c.tipoBridge ? TIPO_BRIDGE_LABELS[c.tipoBridge] : "—"}</td>
                    <td data-num="true">{usd(n(c.gastoTotalAcumulado))}</td>
                    <td data-num="true">{usd(n(c.receitaConfirmadaAcumulada))}</td>
                    <td data-num="true" style={{ color: corRoi(n(c.roiReal)) }}>{pct(n(c.roiReal))}</td>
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
          <Surface className="ce-ofertas-scroll">
            <table className="ce-ofertas-table" data-estatica="true">
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col">Status</th>
                  <th scope="col">Campanha</th>
                  <th scope="col" data-num="true">Venda</th>
                  <th scope="col" data-num="true">Comissão</th>
                </tr>
              </thead>
              <tbody>
                {vendas.map((v) => (
                  <tr key={v.id}>
                    <td data-num="true" style={{ textAlign: "left" }}>{dia(v.data)}</td>
                    <td>{STATUS_VENDA_LABELS[v.status]}</td>
                    <td>
                      {v.campanhaId ? nomeCampanha.get(v.campanhaId) ?? v.campanhaId : <Badge variant="warning">sem campanha</Badge>}
                    </td>
                    <td data-num="true">{usd(n(v.valorVenda))}</td>
                    <td data-num="true">{usd(n(v.valorComissao))}</td>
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
    </>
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
      <ol className="ce-ficha-historico">
        {ordenados.map((e, i) => (
          <li key={i}>
            <time dateTime={e.data.toISOString()}>{dia(e.data)}</time>
            <span><Badge variant="outline">{e.tipo}</Badge></span>
            <span>{e.texto}</span>
          </li>
        ))}
      </ol>
    </Surface>
  )
}
