import Link from "next/link"
import { db } from "@/lib/db"
import { PLATAFORMA_AFILIADO_LABELS, STATUS_OPERACIONAL_LABELS } from "@/lib/afiliados"
import {
  carregarPainel,
  parsePeriodoPainel,
  PERIODOS_PAINEL,
  PERIODO_PAINEL_LABELS,
  DIAS_VENDA_PENDENTE_ANTIGA,
  type PeriodoPainel,
  type ResumoRetorno,
} from "@/lib/afiliados/painel"
import { FASE_OFERTA_LABELS } from "@/lib/afiliados/oferta-fase"
import { ROTINA_LABELS } from "@/lib/sops/gatilho"
import { PageHeader, Surface, Badge, EmptyState } from "@/components/ui/primitives"
import { AfiliadosMainNav } from "@/components/afiliados/afiliados-main-nav"
import { usd, pct, corRoi, dataPainel } from "@/components/afiliados/painel-format"
import { SemAlteracaoBotao } from "@/components/afiliados/sem-alteracao-botao"
import FilaClient from "./fila/FilaClient"

export const dynamic = "force-dynamic"

type SearchParams = Promise<{ periodo?: string }>

const PERIODO_CURTO: Record<PeriodoPainel, string> = {
  "7d": "7 dias",
  "30d": "30 dias",
  mes: "Mês",
  "90d": "90 dias",
}

function contagem(n: number, singular: string, plural: string) {
  return `${n} ${n === 1 ? singular : plural}`
}

function Secao({ titulo, sub, children, acao }: { titulo: string; sub?: string; children: React.ReactNode; acao?: React.ReactNode }) {
  return (
    <section className="ce-animate-in ce-painel-secao">
      <div className="ce-painel-secao-head">
        <div>
          <h2 className="font-display">{titulo}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  )
}

function Roi({ r }: { r: ResumoRetorno }) {
  return (
    <div className="ce-painel-roi">
      <div>
        <p className="ce-painel-label">ROI confirmado</p>
        <p className="font-mono ce-painel-roi-valor" style={{ color: corRoi(r.roiConfirmado) }}>{pct(r.roiConfirmado)}</p>
      </div>
      <div>
        <p className="ce-painel-label">ROI projetado</p>
        <p className="font-mono ce-painel-roi-valor" style={{ color: corRoi(r.roiProjetado) }}>{pct(r.roiProjetado)}</p>
      </div>
    </div>
  )
}

function CardRetorno({ titulo, r, destaque = false }: { titulo: string; r: ResumoRetorno; destaque?: boolean }) {
  return (
    <Surface className={destaque ? "ce-painel-card-destaque" : ""}>
      <h3 className="font-display ce-painel-card-title">{titulo}</h3>
      <Roi r={r} />
      <dl className="ce-painel-ledger font-mono">
        <div>
          <dt>Gasto</dt>
          <dd>{usd(r.gasto)}</dd>
        </div>
        <div>
          <dt>Comissão aprovada ({r.vendasAprovadas})</dt>
          <dd>{usd(r.comissaoAprovada)}</dd>
        </div>
        <div>
          <dt>Comissão pendente ({r.vendasPendentes})</dt>
          <dd>{usd(r.comissaoPendente)}</dd>
        </div>
        <div>
          <dt>Comissão projetada</dt>
          <dd>{usd(r.comissaoProjetada)}</dd>
        </div>
      </dl>
    </Surface>
  )
}

function Metrica({ rotulo, valor, cor }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <div>
      <p className="ce-painel-label">{rotulo}</p>
      <p className="font-mono ce-painel-roi-valor" style={{ color: cor ?? "var(--foreground)" }}>{valor}</p>
    </div>
  )
}

function ItemSaude({ ok, titulo, detalhe, href }: { ok: boolean; titulo: string; detalhe?: React.ReactNode; href?: string }) {
  const corpo = (
    <>
      <span className="font-mono ce-painel-status-mark">{ok ? "OK" : "ATENÇÃO"}</span>
      <div>
        <p>{titulo}</p>
        {detalhe && <div className="ce-painel-status-detalhe">{detalhe}</div>}
      </div>
    </>
  )
  if (href && !ok) {
    return (
      <Link href={href} className="ce-painel-status-row" data-ok="false">
        {corpo}
      </Link>
    )
  }
  return (
    <div className="ce-painel-status-row" data-ok={ok ? "true" : "false"}>
      {corpo}
    </div>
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
  const revisoes =
    painel.revisoesVencidas === 0
      ? "Nenhuma revisão vencida no total."
      : `${contagem(painel.revisoesVencidas, "revisão vencida", "revisões vencidas")} no total.`

  return (
    <div>
      <PageHeader
        kicker="Afiliados"
        title="Painel"
        description={`${PERIODO_PAINEL_LABELS[periodo]} · ${dataPainel(painel.inicio)} a ${dataPainel(painel.fim)}`}
        actions={
          <>
            <nav aria-label="Período" style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-xs)" }}>
              {PERIODOS_PAINEL.map((p) => (
                <Link
                  key={p}
                  href={`/afiliados?periodo=${p}`}
                  className="ce-nav-tab"
                  data-active={p === periodo}
                  aria-current={p === periodo ? "true" : undefined}
                  title={PERIODO_PAINEL_LABELS[p]}
                >
                  {PERIODO_CURTO[p]}
                </Link>
              ))}
            </nav>
            <Link href={linkVenda} className="ce-btn ce-btn-ghost">
              + Venda
            </Link>
          </>
        }
      />

      <AfiliadosMainNav />

      <Secao
        titulo="Retorno"
        sub="Confirmado = só vendas aprovadas — é o que as regras da Fila usam. Projetado = aprovadas + pendentes × taxa de aprovação da plataforma (só leitura gerencial)."
      >
        <div className="ce-painel-retorno">
          <CardRetorno titulo="Total" r={retorno.total} destaque />
          <CardRetorno titulo="Em teste" r={retorno.teste} />
          <CardRetorno titulo="Em escala" r={retorno.escala} />
        </div>
        <p className="ce-painel-nota">
          Taxa de aprovação (90 dias):{" "}
          {taxas.length === 0
            ? `sem vendas resolvidas — usando padrão ${Math.round(painel.taxaPadrao * 100)}%`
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
        titulo="Ofertas ativas"
        sub="Ofertas em teste ou escala, com as decisões pendentes da Fila. Prioridade alta primeiro."
        acao={
          <Link href="/afiliados/fila" className="ce-link-accent">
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
                <div className="ce-painel-oferta">
                  <div className="ce-painel-oferta-id">
                    <div className="ce-painel-oferta-nome">
                      <h3>
                        <Link href={`/afiliados/ofertas/${o.id}`} style={{ color: "var(--foreground)" }}>
                          {o.nome}
                        </Link>
                      </h3>
                      <Badge variant={o.fase === "ESCALA" ? "default" : "secondary"}>{FASE_OFERTA_LABELS[o.fase]}</Badge>
                      {o.itensFila.length > 0 && (
                        <Badge variant="warning">{contagem(o.itensFila.length, "decisão", "decisões")}</Badge>
                      )}
                    </div>
                    {o.campanhas.length > 0 && (
                      <div className="ce-painel-campanhas">
                        {o.campanhas.map((c) => (
                          <Link key={c.id} href={`/afiliados/campanhas/${c.id}`}>
                            {c.nome} · {STATUS_OPERACIONAL_LABELS[c.status]} · {usd(c.gastoPeriodo)}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="ce-painel-oferta-metrics">
                    <Metrica rotulo="Gasto" valor={usd(o.retorno.gasto)} />
                    <Metrica rotulo="ROI confirmado" valor={pct(o.retorno.roiConfirmado)} cor={corRoi(o.retorno.roiConfirmado)} />
                    <Metrica rotulo="ROI projetado" valor={pct(o.retorno.roiProjetado)} cor={corRoi(o.retorno.roiProjetado)} />
                  </div>
                </div>
                {o.itensFila.length > 0 && (
                  <div style={{ marginTop: "var(--space-sm)" }}>
                    <FilaClient itens={o.itensFila} embutida />
                  </div>
                )}
              </Surface>
            ))}
          </div>
        )}
      </Secao>

      <Secao
        titulo="Novas ofertas"
        sub={`Melhores do Garimpo/Análise por score; revisões vencidas primeiro. ${revisoes}`}
        acao={
          <Link href="/afiliados/ofertas?grupo=novas" className="ce-link-accent">
            Todas as novas ofertas →
          </Link>
        }
      >
        {painel.novasOfertas.length === 0 ? (
          <EmptyState>
            <p>Nenhuma oferta no Garimpo ou em Análise.</p>
          </EmptyState>
        ) : (
          <Surface>
            <div className="ce-painel-scroll">
              <table className="ce-data-table ce-painel-table">
                <thead>
                  <tr>
                    <th scope="col">Oferta</th>
                    <th scope="col">Fase</th>
                    <th scope="col" data-num="true">Score</th>
                    <th scope="col" data-num="true">Comissão</th>
                    <th scope="col">Revisão</th>
                  </tr>
                </thead>
                <tbody>
                  {painel.novasOfertas.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link href={`/afiliados/ofertas/${o.id}`} className="ce-link-accent">
                          {o.nome}
                        </Link>
                      </td>
                      <td>{FASE_OFERTA_LABELS[o.fase]}</td>
                      <td data-num="true">{o.score.toFixed(0)}</td>
                      <td data-num="true">{usd(o.comissaoValor)}</td>
                      <td>
                        {o.revisaoVencida ? <Badge variant="warning">vencida</Badge> : o.nextReviewAt ? dataPainel(o.nextReviewAt) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Surface>
        )}
      </Secao>

      {painel.rotinas.length > 0 && (
        <Secao
          titulo="Rotinas"
          sub="SOPs de rotina (gatilho rotina:DIARIA/SEMANAL/MENSAL). Vencida = sem execução concluída no período corrente."
          acao={
            <Link href="/sops" className="ce-link-accent">
              Executar em SOPs →
            </Link>
          }
        >
          <Surface className="ce-painel-status">
            {painel.rotinas.map((r) => (
              <ItemSaude
                key={r.sopId}
                ok={!r.vencida}
                titulo={`${ROTINA_LABELS[r.rotina]} · ${r.titulo}`}
                detalhe={`Última conclusão: ${r.ultimaConclusao ? dataPainel(r.ultimaConclusao) : "nunca"}`}
                href="/sops"
              />
            ))}
          </Surface>
        </Secao>
      )}

      <Secao titulo="Saúde dos dados" sub="Se algo aqui estiver amarelo, os números acima podem estar errados.">
        <Surface className="ce-painel-status">
          <ItemSaude
            ok={saude.divergencias.length === 0}
            titulo={
              saude.divergencias.length === 0
                ? "Nenhum gasto em campanha pausada"
                : contagem(saude.divergencias.length, "campanha pausada com gasto", "campanhas pausadas com gasto")
            }
            detalhe={
              saude.divergencias.length > 0 ? (
                <>
                  Pausada aqui mas ainda gastando — confira no Google Ads:
                  <ul>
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
                : contagem(saude.snapshotsAtrasados.length, "campanha no ar sem métrica há 2+ dias", "campanhas no ar sem métrica há 2+ dias")
            }
            detalhe={
              saude.snapshotsAtrasados.length > 0 ? (
                <ul>
                  {saude.snapshotsAtrasados.map((s) => (
                    <li key={s.campanhaId} className="ce-painel-saude-linha">
                      <span>
                        <Link href={`/afiliados/campanhas/${s.campanhaId}`} className="ce-link-accent">
                          {s.nome}
                        </Link>{" "}
                        · último:{" "}
                        {s.ultimaAtividade
                          ? `${dataPainel(s.ultimaAtividade)}${s.origemAtividade === "indice" ? " (índice)" : ""}`
                          : "nunca"}
                      </span>
                      <SemAlteracaoBotao campanhaId={s.campanhaId} nome={s.nome} />
                    </li>
                  ))}
                </ul>
              ) : undefined
            }
          />
          <ItemSaude
            ok={saude.naoReconciliados === 0}
            titulo={
              saude.naoReconciliados === 0
                ? "Nada a reconciliar"
                : contagem(saude.naoReconciliados, "linha não reconciliada", "linhas não reconciliadas")
            }
            detalhe={saude.naoReconciliados > 0 ? "Gasto que não casou com nenhuma campanha — fora do ROI até vincular." : undefined}
            href="/afiliados/nao-reconciliados"
          />
          <ItemSaude
            ok={saude.vendasPendentesAntigas === 0}
            titulo={
              saude.vendasPendentesAntigas === 0
                ? "Sem venda pendente antiga"
                : contagem(
                    saude.vendasPendentesAntigas,
                    `venda pendente há ${DIAS_VENDA_PENDENTE_ANTIGA}+ dias`,
                    `vendas pendentes há ${DIAS_VENDA_PENDENTE_ANTIGA}+ dias`,
                  )
            }
            detalhe={saude.vendasPendentesAntigas > 0 ? "Atualize o status (aprovada/cancelada) — distorce o ROI projetado." : undefined}
            href={linkVenda}
          />
          <ItemSaude
            ok={saude.vendasSemCampanha === 0}
            titulo={
              saude.vendasSemCampanha === 0
                ? "Todas as vendas com campanha"
                : contagem(saude.vendasSemCampanha, "venda do período sem campanha", "vendas do período sem campanha")
            }
            detalhe={saude.vendasSemCampanha > 0 ? "Subid ausente no postback: entra no total, mas não no ROI de teste/escala nem nas regras." : undefined}
            href={linkVenda}
          />
        </Surface>
      </Secao>
    </div>
  )
}
