import Link from "next/link"
import { db } from "@/lib/db"
import { PLATAFORMA_AFILIADO_LABELS, STATUS_OPERACIONAL_LABELS } from "@/lib/afiliados"
import {
  carregarPainel,
  parsePeriodoPainel,
  PERIODOS_PAINEL,
  PERIODO_PAINEL_LABELS,
  DIAS_VENDA_PENDENTE_ANTIGA,
  type ResumoRetorno,
} from "@/lib/afiliados/painel"
import { FASE_OFERTA_LABELS } from "@/lib/afiliados/oferta-fase"
import { ROTINA_LABELS } from "@/lib/sops/gatilho"
import { PageHeader, Surface, Badge, Button, EmptyState } from "@/components/ui/primitives"
import { AfiliadosMainNav } from "@/components/afiliados/afiliados-main-nav"
import { usd, pct, corRoi } from "@/components/afiliados/painel-format"
import FilaClient from "./fila/FilaClient"

export const dynamic = "force-dynamic"

type SearchParams = Promise<{ periodo?: string }>

function Secao({ n, titulo, sub, children, acao }: { n?: string; titulo: string; sub?: string; children: React.ReactNode; acao?: React.ReactNode }) {
  return (
    <section className="ce-animate-in" style={{ marginBottom: "var(--space-lg)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, marginBottom: "var(--space-sm)" }}>
        <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700 }}>
          {n && <span style={{ color: "var(--muted-foreground)", marginRight: 8 }}>{n}</span>}
          {titulo}
        </h2>
        {acao}
      </div>
      {sub && <p style={{ fontSize: 12, color: "var(--muted-foreground)", marginTop: -4, marginBottom: "var(--space-sm)" }}>{sub}</p>}
      {children}
    </section>
  )
}

function Roi({ r, grande = false }: { r: ResumoRetorno; grande?: boolean }) {
  const size = grande ? 22 : 15
  return (
    <div style={{ display: "flex", gap: 16, alignItems: "baseline", flexWrap: "wrap" }}>
      <div>
        <p className="ce-kicker" style={{ fontSize: 10 }}>ROI confirmado</p>
        <p style={{ fontSize: size, fontWeight: 700, color: corRoi(r.roiConfirmado) }}>{pct(r.roiConfirmado)}</p>
      </div>
      <div>
        <p className="ce-kicker" style={{ fontSize: 10 }}>ROI projetado</p>
        <p style={{ fontSize: size, fontWeight: 700, color: corRoi(r.roiProjetado), opacity: 0.8 }}>{pct(r.roiProjetado)}</p>
      </div>
    </div>
  )
}

function CardRetorno({ titulo, r }: { titulo: string; r: ResumoRetorno }) {
  return (
    <Surface style={{ padding: "var(--space-md)" }}>
      <p className="ce-kicker">{titulo}</p>
      <Roi r={r} grande />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 12, fontSize: 12, color: "var(--muted-foreground)" }}>
        <span>Gasto</span>
        <span style={{ textAlign: "right", color: "var(--foreground)" }}>{usd(r.gasto)}</span>
        <span>Comissão aprovada ({r.vendasAprovadas})</span>
        <span style={{ textAlign: "right", color: "var(--foreground)" }}>{usd(r.comissaoAprovada)}</span>
        <span>Comissão pendente ({r.vendasPendentes})</span>
        <span style={{ textAlign: "right", color: "var(--foreground)" }}>{usd(r.comissaoPendente)}</span>
        <span>Comissão projetada</span>
        <span style={{ textAlign: "right", color: "var(--foreground)" }}>{usd(r.comissaoProjetada)}</span>
      </div>
    </Surface>
  )
}

function ItemSaude({ ok, titulo, detalhe, href }: { ok: boolean; titulo: string; detalhe?: React.ReactNode; href?: string }) {
  const corpo = (
    <Surface style={{ padding: "var(--space-sm) var(--space-md)", borderColor: ok ? undefined : "var(--warning)" }}>
      <p style={{ fontSize: 13, fontWeight: 600 }}>
        <span style={{ marginRight: 6 }}>{ok ? "✅" : "⚠️"}</span>
        {titulo}
      </p>
      {detalhe && <div style={{ fontSize: 12, color: "var(--muted-foreground)", marginTop: 4 }}>{detalhe}</div>}
    </Surface>
  )
  return href && !ok ? (
    <Link href={href} style={{ textDecoration: "none", color: "inherit" }}>
      {corpo}
    </Link>
  ) : (
    corpo
  )
}

export default async function AfiliadosPainelPage({ searchParams }: { searchParams: SearchParams }) {
  const periodo = parsePeriodoPainel((await searchParams).periodo)
  const [painel, contas] = await Promise.all([
    carregarPainel(db, { periodo }),
    db.contaTrafego.findMany({ where: { status: "ATIVA" }, select: { slug: true } }),
  ])
  const { retorno, saude } = painel
  const linkVenda = contas.length === 1 ? `/afiliados/${contas[0].slug}/vendas` : "/afiliados/configuracao"
  const taxas = Object.entries(painel.taxas)

  return (
    <div>
      <PageHeader
        kicker="Afiliados"
        title="Painel"
        description={`${PERIODO_PAINEL_LABELS[periodo]} · ${painel.inicio.slice(0, 10)} a ${painel.fim.slice(0, 10)}`}
        actions={
          <>
            <div style={{ display: "flex", gap: 4 }}>
              {PERIODOS_PAINEL.map((p) => (
                <Link key={p} href={`/afiliados?periodo=${p}`}>
                  <Button variant={p === periodo ? "primary" : "ghost"}>{p === "mes" ? "Mês" : p}</Button>
                </Link>
              ))}
            </div>
            <Link href={linkVenda}>
              <Button variant="ghost">+ Venda</Button>
            </Link>
          </>
        }
      />

      <AfiliadosMainNav />

      <Secao
        n="1"
        titulo="Retorno"
        sub="Confirmado = só vendas aprovadas — é o que as regras da Fila usam. Projetado = aprovadas + pendentes × taxa de aprovação da plataforma (só leitura gerencial)."
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "var(--space-md)" }}>
          <CardRetorno titulo="Total" r={retorno.total} />
          <CardRetorno titulo="Em teste" r={retorno.teste} />
          <CardRetorno titulo="Em escala" r={retorno.escala} />
        </div>
        <p style={{ fontSize: 11, color: "var(--muted-foreground)", marginTop: 8 }}>
          Taxa de aprovação (90 dias):{" "}
          {taxas.length === 0
            ? `sem vendas resolvidas — usando padrão ${pct(painel.taxaPadrao).replace("+", "")}`
            : taxas
                .map(
                  ([plat, t]) =>
                    `${PLATAFORMA_AFILIADO_LABELS[plat] ?? plat} ${Math.round(t.taxa * 100)}% (${t.origem === "historica" ? `histórica, n=${t.amostra}` : `padrão, n=${t.amostra}`})`,
                )
                .join(" · ")}
          {taxas.length > 0 && ` · demais plataformas: padrão ${Math.round(painel.taxaPadrao * 100)}%`}
        </p>
      </Secao>

      <Secao
        n="2"
        titulo="Ofertas ativas"
        sub="Ofertas em teste ou escala, com as decisões pendentes da Fila. Prioridade alta primeiro."
        acao={
          <Link href="/afiliados/fila" className="ce-link-accent" style={{ fontSize: 12 }}>
            Fila completa →
          </Link>
        }
      >
        {painel.ofertasAtivas.length === 0 ? (
          <EmptyState>
            <p>Nenhuma oferta em teste ou escala.</p>
          </EmptyState>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
            {painel.ofertasAtivas.map((o) => (
              <Surface key={o.id} style={{ padding: "var(--space-md)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <Link href={`/afiliados/ofertas/${o.id}`} style={{ fontSize: 16, fontWeight: 700, color: "var(--foreground)" }}>
                        {o.nome}
                      </Link>
                      <Badge variant={o.fase === "ESCALA" ? "default" : "secondary"}>{FASE_OFERTA_LABELS[o.fase]}</Badge>
                      {o.itensFila.length > 0 && <Badge variant="warning">{o.itensFila.length} decisão(ões)</Badge>}
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
                      {o.campanhas.map((c) => (
                        <Link key={c.id} href={`/afiliados/campanhas/${c.id}`} className="ce-link-accent" style={{ fontSize: 12 }}>
                          {c.nome} · {STATUS_OPERACIONAL_LABELS[c.status]} · {usd(c.gastoPeriodo)}
                        </Link>
                      ))}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 24, alignItems: "baseline" }}>
                    <div>
                      <p className="ce-kicker" style={{ fontSize: 10 }}>Gasto</p>
                      <p style={{ fontSize: 15, fontWeight: 700 }}>{usd(o.retorno.gasto)}</p>
                    </div>
                    <Roi r={o.retorno} />
                  </div>
                </div>
                {o.itensFila.length > 0 && (
                  <div style={{ marginTop: "var(--space-sm)" }}>
                    <FilaClient itens={o.itensFila} />
                  </div>
                )}
              </Surface>
            ))}
          </div>
        )}
      </Secao>

      <Secao
        n="3"
        titulo="Novas ofertas"
        sub={`Melhores do Garimpo/Análise por score; revisões vencidas primeiro. ${painel.revisoesVencidas} revisão(ões) vencida(s) no total.`}
        acao={
          <Link href="/afiliados/ofertas?grupo=novas" className="ce-link-accent" style={{ fontSize: 12 }}>
            Todas as novas ofertas →
          </Link>
        }
      >
        {painel.novasOfertas.length === 0 ? (
          <EmptyState>
            <p>Nenhuma oferta no Garimpo ou em Análise.</p>
          </EmptyState>
        ) : (
          <Surface className="ce-data-table">
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "var(--muted-foreground)", fontSize: 11 }}>
                  <th style={{ padding: 8 }}>Oferta</th>
                  <th style={{ padding: 8 }}>Fase</th>
                  <th style={{ padding: 8, textAlign: "right" }}>Score</th>
                  <th style={{ padding: 8, textAlign: "right" }}>Comissão</th>
                  <th style={{ padding: 8 }}>Revisão</th>
                </tr>
              </thead>
              <tbody>
                {painel.novasOfertas.map((o) => (
                  <tr key={o.id} style={{ borderTop: "1px solid var(--border)" }}>
                    <td style={{ padding: 8 }}>
                      <Link href={`/afiliados/ofertas/${o.id}`} className="ce-link-accent">
                        {o.nome}
                      </Link>
                    </td>
                    <td style={{ padding: 8 }}>{FASE_OFERTA_LABELS[o.fase]}</td>
                    <td style={{ padding: 8, textAlign: "right" }}>{o.score.toFixed(0)}</td>
                    <td style={{ padding: 8, textAlign: "right" }}>{usd(o.comissaoValor)}</td>
                    <td style={{ padding: 8 }}>
                      {o.revisaoVencida ? <Badge variant="warning">vencida</Badge> : o.nextReviewAt ? o.nextReviewAt.slice(0, 10) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Surface>
        )}
      </Secao>

      {painel.rotinas.length > 0 && (
        <Secao
          titulo="Rotinas"
          sub="SOPs de rotina (gatilho rotina:DIARIA/SEMANAL/MENSAL). Vencida = sem execução concluída no período corrente."
          acao={
            <Link href="/sops" className="ce-link-accent" style={{ fontSize: 12 }}>
              Executar em SOPs →
            </Link>
          }
        >
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "var(--space-sm)" }}>
            {painel.rotinas.map((r) => (
              <ItemSaude
                key={r.sopId}
                ok={!r.vencida}
                titulo={`${ROTINA_LABELS[r.rotina]} · ${r.titulo}`}
                detalhe={`Última conclusão: ${r.ultimaConclusao ? r.ultimaConclusao.slice(0, 10) : "nunca"}`}
                href="/sops"
              />
            ))}
          </div>
        </Secao>
      )}

      <Secao titulo="Saúde dos dados" sub="Se algo aqui estiver amarelo, os números acima podem estar errados.">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "var(--space-sm)" }}>
          <ItemSaude
            ok={saude.divergencias.length === 0}
            titulo={
              saude.divergencias.length === 0
                ? "Nenhum gasto em campanha pausada"
                : `${saude.divergencias.length} campanha(s) pausada(s) com gasto`
            }
            detalhe={
              saude.divergencias.length > 0 ? (
                <>
                  Pausada aqui mas ainda gastando — confira no Google Ads:
                  <ul style={{ margin: "4px 0 0 16px" }}>
                    {saude.divergencias.map((d) => (
                      <li key={d.campanhaId}>
                        <Link href={`/afiliados/campanhas/${d.campanhaId}`} className="ce-link-accent">
                          {d.nome}
                        </Link>{" "}
                        · {usd(d.gasto)}
                      </li>
                    ))}
                  </ul>
                </>
              ) : undefined
            }
          />
          <ItemSaude
            ok={saude.snapshotsAtrasados.length === 0}
            titulo={
              saude.snapshotsAtrasados.length === 0
                ? "Ingestão em dia"
                : `${saude.snapshotsAtrasados.length} campanha(s) no ar sem métrica há 2+ dias`
            }
            detalhe={
              saude.snapshotsAtrasados.length > 0 ? (
                <ul style={{ margin: "4px 0 0 16px" }}>
                  {saude.snapshotsAtrasados.map((s) => (
                    <li key={s.campanhaId}>
                      <Link href={`/afiliados/campanhas/${s.campanhaId}`} className="ce-link-accent">
                        {s.nome}
                      </Link>{" "}
                      · último: {s.ultimoSnapshot ? s.ultimoSnapshot.slice(0, 10) : "nunca"}
                    </li>
                  ))}
                </ul>
              ) : undefined
            }
          />
          <ItemSaude
            ok={saude.naoReconciliados === 0}
            titulo={saude.naoReconciliados === 0 ? "Nada a reconciliar" : `${saude.naoReconciliados} linha(s) não reconciliada(s)`}
            detalhe={saude.naoReconciliados > 0 ? "Gasto que não casou com nenhuma campanha — fora do ROI até vincular." : undefined}
            href="/afiliados/nao-reconciliados"
          />
          <ItemSaude
            ok={saude.vendasPendentesAntigas === 0}
            titulo={
              saude.vendasPendentesAntigas === 0
                ? "Sem venda pendente antiga"
                : `${saude.vendasPendentesAntigas} venda(s) pendente(s) há ${DIAS_VENDA_PENDENTE_ANTIGA}+ dias`
            }
            detalhe={saude.vendasPendentesAntigas > 0 ? "Atualize o status (aprovada/cancelada) — distorce o ROI projetado." : undefined}
            href={linkVenda}
          />
          <ItemSaude
            ok={saude.vendasSemCampanha === 0}
            titulo={saude.vendasSemCampanha === 0 ? "Todas as vendas com campanha" : `${saude.vendasSemCampanha} venda(s) do período sem campanha`}
            detalhe={saude.vendasSemCampanha > 0 ? "Subid ausente no postback: entra no total, mas não no ROI de teste/escala nem nas regras." : undefined}
            href={linkVenda}
          />
        </div>
      </Secao>
    </div>
  )
}
