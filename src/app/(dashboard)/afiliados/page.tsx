import Link from "next/link"
import { db } from "@/lib/db"
import { PLATAFORMA_AFILIADO_LABELS, STATUS_OPERACIONAL_LABELS } from "@/lib/afiliados"
import {
  carregarPainel,
  parsePeriodoPainel,
  DIAS_VENDA_PENDENTE_ANTIGA,
  type PeriodoPainel,
  type ResumoRetorno,
  type PainelAfiliados,
} from "@/lib/afiliados/painel"
import { FASE_OFERTA_LABELS } from "@/lib/afiliados/oferta-fase"
import { ROTINA_LABELS } from "@/lib/sops/gatilho"
import { PageHeader, Surface, Badge, EmptyState } from "@/components/ui/primitives"
import { AfiliadosMainNav } from "@/components/afiliados/afiliados-main-nav"
import { usd, pct, corRoi, dataPainel } from "@/components/afiliados/painel-format"
import { SemAlteracaoBotao } from "@/components/afiliados/sem-alteracao-botao"
import { RotinaDiariaChecklist } from "@/components/afiliados/rotina-diaria-checklist"
import { urlCampanha } from "@/lib/afiliados/urls"
import FilaClient from "./fila/FilaClient"

export const dynamic = "force-dynamic"

type SearchParams = Promise<{ periodo?: string; detalhe?: string }>

const DETALHES = ["nao-reconciliados", "divergencia", "sync", "sem-metrica", "vendas", "politicas"] as const
type DetalheSaude = (typeof DETALHES)[number]

function parseDetalhe(v: string | undefined): DetalheSaude | null {
  return (DETALHES as readonly string[]).includes(v ?? "") ? (v as DetalheSaude) : null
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

function Chip({
  href,
  tom,
  titulo,
  valor,
  ativo,
}: {
  href: string
  tom: "ok" | "atencao" | "alerta" | "ausente"
  titulo: string
  valor: string
  ativo: boolean
}) {
  return (
    <Link href={href} className="ce-painel-chip" data-tom={tom} data-ativo={ativo ? "true" : "false"}>
      <span className="ce-painel-chip-titulo">{titulo}</span>
      <span className="ce-painel-chip-valor font-mono">{valor}</span>
    </Link>
  )
}

function CardPlacar({
  titulo,
  r,
  mostrarEscala,
  taxas,
  taxaPadrao,
}: {
  titulo: string
  r: { total: ResumoRetorno; teste: ResumoRetorno; escala: ResumoRetorno; vendasSemCampanha: number }
  mostrarEscala: boolean
  taxas: PainelAfiliados["taxas"]
  taxaPadrao: number
}) {
  const t = r.total
  const listaTaxas = Object.entries(taxas)
  return (
    <Surface className="ce-painel-card-destaque">
      <h3 className="font-display ce-painel-card-title">{titulo}</h3>
      <div className="ce-painel-roi">
        <div>
          <p className="ce-painel-label">ROI confirmado</p>
          <p className="font-mono ce-painel-roi-valor" style={{ color: corRoi(t.roiConfirmado) }}>{pct(t.roiConfirmado)}</p>
        </div>
        <div>
          <p className="ce-painel-label">ROI projetado</p>
          <p className="font-mono ce-painel-roi-valor" style={{ color: corRoi(t.roiProjetado) }}>{pct(t.roiProjetado)}</p>
        </div>
      </div>
      <dl className="ce-painel-ledger font-mono">
        <div><dt>Gasto</dt><dd>{usd(t.gasto)}</dd></div>
        <div><dt>Comissão aprovada ({t.vendasAprovadas})</dt><dd>{usd(t.comissaoAprovada)}</dd></div>
        <div><dt>Comissão pendente ({t.vendasPendentes})</dt><dd>{usd(t.comissaoPendente)}</dd></div>
        <div><dt>Comissão estornada</dt><dd>{usd(t.comissaoEstornada)}</dd></div>
        <div><dt>Comissão projetada</dt><dd>{usd(t.comissaoProjetada)}</dd></div>
        <div><dt>Lucro líquido</dt><dd style={{ color: corRoi(t.lucro) }}>{usd(t.lucro)}</dd></div>
        <div><dt>CPA real</dt><dd>{usd(t.cpaReal)}</dd></div>
      </dl>
      {mostrarEscala && (
        <p className="ce-painel-nota">
          Em escala: gasto {usd(r.escala.gasto)} · aprovada {usd(r.escala.comissaoAprovada)} · ROI {pct(r.escala.roiConfirmado)}
        </p>
      )}
      <p className="ce-painel-nota">
        Taxa de aprovação (90 dias):{" "}
        {listaTaxas.length === 0
          ? `sem vendas resolvidas — usando padrão ${Math.round(taxaPadrao * 100)}%`
          : listaTaxas
              .map(
                ([plat, tx]) =>
                  `${PLATAFORMA_AFILIADO_LABELS[plat] ?? plat} ${Math.round(tx.taxa * 100)}% (${tx.origem === "historica" ? `histórica, n=${tx.amostra}` : `padrão, n=${tx.amostra}`})`,
              )
              .join(" · ")}
      </p>
    </Surface>
  )
}

function BarraTeto({ gasto, teto }: { gasto: number | null; teto: number | null }) {
  if (teto == null) {
    return <p className="ce-painel-nota">Comissão ausente — a barra de teto não tem base.</p>
  }
  if (gasto == null) {
    return <p className="ce-painel-nota">Gasto em BRL sem PTAX — fora do teto em USD.</p>
  }
  const pctBarra = teto > 0 ? Math.min(100, (gasto / teto) * 100) : 0
  return (
    <div className="ce-painel-teto">
      <div className="ce-painel-teto-meta font-mono">
        <span>{usd(gasto)}</span>
        <span>teto {usd(teto)}</span>
      </div>
      <div className="ce-painel-teto-trilho" role="meter" aria-valuemin={0} aria-valuemax={teto} aria-valuenow={gasto}>
        <div className="ce-painel-teto-fill" style={{ width: `${pctBarra}%` }} />
        <span className="ce-painel-teto-marca" style={{ left: "50%" }} title="50%" />
        <span className="ce-painel-teto-marca" style={{ left: "60%" }} title="60%" />
        <span className="ce-painel-teto-marca" style={{ left: "100%" }} title="100%" />
      </div>
    </div>
  )
}

export default async function AfiliadosPainelPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const periodo = parsePeriodoPainel(sp.periodo)
  const detalhe = parseDetalhe(sp.detalhe)

  let painel: PainelAfiliados
  let contas: Array<{ slug: string }>
  try {
    ;[painel, contas] = await Promise.all([
      carregarPainel(db, { periodo }),
      db.contaTrafego.findMany({ where: { status: "ATIVA" }, select: { slug: true } }),
    ])
  } catch {
    return (
      <div>
        <PageHeader kicker="Afiliados" title="Painel · Hoje" />
        <AfiliadosMainNav />
        <div className="ce-painel-erro">
          <h2 className="font-display">Não foi possível carregar o Painel</h2>
          <p>Os números não foram carregados. Recarregue a página.</p>
        </div>
      </div>
    )
  }

  const { saude } = painel
  const linkVenda = contas.length === 1 ? `/afiliados/${contas[0].slug}/vendas` : "/afiliados/configuracao"
  const hrefDetalhe = (d: DetalheSaude) => `/afiliados?detalhe=${d}${periodo === "30d" || periodo === "90d" ? `&periodo=${periodo}` : ""}`

  const tomSync: "ok" | "atencao" | "alerta" | "ausente" = !saude.sync.capturedAt
    ? "ausente"
    : saude.sync.atrasado || saude.sync.status === "failed"
      ? "alerta"
      : saude.sync.status === "partial_success" || !saude.sync.complianceColetado || !saude.sync.changeColetado
        ? "atencao"
        : "ok"

  const tomPoliticas: "ok" | "atencao" | "ausente" = saude.politicasNaoColetado
    ? "ausente"
    : saude.politicas.length > 0
      ? "atencao"
      : "ok"

  const rotinasBadge = painel.rotinas.filter((r) => r.rotina === "SEMANAL" || r.rotina === "MENSAL")
  const analisePeriodos: PeriodoPainel[] = ["30d", "90d"]

  return (
    <div>
      <PageHeader
        kicker="Afiliados"
        title="Painel · Hoje"
        description="Saúde, placar em USD, fila do dia e ofertas ativas."
        actions={
          <>
            <nav aria-label="Análise" style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-xs)" }}>
              {analisePeriodos.map((p) => (
                <Link
                  key={p}
                  href={`/afiliados?periodo=${p}`}
                  className="ce-nav-tab"
                  data-active={p === periodo}
                  aria-current={p === periodo ? "true" : undefined}
                >
                  {p}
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

      <Secao titulo="Saúde dos dados & Compliance" sub="Chips no topo. Recurso não coletado não conta como OK.">
        <div className="ce-painel-chips">
          <Chip
            href={hrefDetalhe("nao-reconciliados")}
            tom={saude.naoReconciliados === 0 ? "ok" : "atencao"}
            titulo="Não-reconciliados"
            valor={String(saude.naoReconciliados)}
            ativo={detalhe === "nao-reconciliados"}
          />
          <Chip
            href={hrefDetalhe("divergencia")}
            tom={saude.divergencias.length === 0 ? "ok" : "atencao"}
            titulo="Divergência de gasto"
            valor={String(saude.divergencias.length)}
            ativo={detalhe === "divergencia"}
          />
          <Chip
            href={hrefDetalhe("sync")}
            tom={tomSync}
            titulo="Sync n8n/AdLoop"
            valor={
              !saude.sync.capturedAt
                ? "Não coletado"
                : saude.sync.atrasado && saude.sync.status === "success"
                  ? "Atrasado"
                  : (saude.sync.status ?? "—")
            }
            ativo={detalhe === "sync"}
          />
          <Chip
            href={hrefDetalhe("sem-metrica")}
            tom={saude.snapshotsAtrasados.length === 0 ? "ok" : "atencao"}
            titulo="Sem métrica"
            valor={String(saude.snapshotsAtrasados.length)}
            ativo={detalhe === "sem-metrica"}
          />
          <Chip
            href={hrefDetalhe("vendas")}
            tom={saude.vendasSemCampanha === 0 ? "ok" : "atencao"}
            titulo="Vendas sem campanha"
            valor={String(saude.vendasSemCampanha)}
            ativo={detalhe === "vendas"}
          />
          <Chip
            href={hrefDetalhe("politicas")}
            tom={tomPoliticas}
            titulo="Políticas Ads"
            valor={saude.politicasNaoColetado ? "Não coletado" : String(saude.politicas.length)}
            ativo={detalhe === "politicas"}
          />
        </div>
        {painel.faltouPtax && (
          <p className="ce-painel-aviso">PTAX indisponível: valores em BRL ficaram de fora dos totais em USD.</p>
        )}
        {detalhe && (
          <Surface className="ce-painel-status" style={{ marginTop: "var(--space-md)" }}>
            {detalhe === "nao-reconciliados" && (
              <p>
                {saude.naoReconciliados === 0
                  ? "Nada a reconciliar."
                  : `${contagem(saude.naoReconciliados, "linha não reconciliada", "linhas não reconciliadas")}. `}
                {saude.naoReconciliados > 0 && (
                  <Link href="/afiliados/nao-reconciliados" className="ce-link-accent">Abrir bandeja →</Link>
                )}
              </p>
            )}
            {detalhe === "divergencia" && (
              saude.divergencias.length === 0 ? (
                <p>Nenhum gasto em campanha pausada.</p>
              ) : (
                <ul>
                  {saude.divergencias.map((d) => (
                    <li key={d.campanhaId}>
                      <Link href={`/afiliados/campanhas/${d.campanhaId}`} className="ce-link-accent">{d.nome}</Link>
                      {" "}· {usd(d.gasto)}
                    </li>
                  ))}
                </ul>
              )
            )}
            {detalhe === "sync" && (
              <div>
                <p>
                  Último sync: {saude.sync.capturedAt ? dataPainel(saude.sync.capturedAt) : "nunca"} · status{" "}
                  {saude.sync.status ?? "Não coletado"}
                </p>
                <p className="ce-painel-nota">
                  Recursos: {saude.sync.resourcesCollected.length ? saude.sync.resourcesCollected.join(", ") : "Não coletado"}
                </p>
                {!saude.sync.complianceColetado && <p className="ce-painel-nota">Compliance: Não coletado</p>}
                {!saude.sync.changeColetado && <p className="ce-painel-nota">Change events: Não coletado</p>}
                {!saude.sync.termosColetados && <p className="ce-painel-nota">Termos de pesquisa: Não coletado</p>}
                {painel.faltouPtax && <p className="ce-painel-aviso">PTAX faltou na conversão BRL→USD.</p>}
              </div>
            )}
            {detalhe === "sem-metrica" && (
              saude.snapshotsAtrasados.length === 0 ? (
                <p>Ingestão em dia.</p>
              ) : (
                <ul>
                  {saude.snapshotsAtrasados.map((s) => (
                    <li key={s.campanhaId} className="ce-painel-saude-linha">
                      <span>
                        <Link href={`/afiliados/campanhas/${s.campanhaId}`} className="ce-link-accent">{s.nome}</Link>
                        {" "}· último:{" "}
                        {s.ultimaAtividade
                          ? `${dataPainel(s.ultimaAtividade)}${s.origemAtividade === "indice" ? " (índice)" : ""}`
                          : "nunca"}
                      </span>
                      <SemAlteracaoBotao campanhaId={s.campanhaId} nome={s.nome} />
                    </li>
                  ))}
                </ul>
              )
            )}
            {detalhe === "vendas" && (
              <div>
                <p>
                  {saude.vendasSemCampanha === 0
                    ? "Todas as vendas do mês com campanha."
                    : contagem(saude.vendasSemCampanha, "venda do mês sem campanha", "vendas do mês sem campanha")}
                </p>
                {saude.vendasPendentesAntigas > 0 && (
                  <p className="ce-painel-nota">
                    {contagem(
                      saude.vendasPendentesAntigas,
                      `venda pendente há ${DIAS_VENDA_PENDENTE_ANTIGA}+ dias`,
                      `vendas pendentes há ${DIAS_VENDA_PENDENTE_ANTIGA}+ dias`,
                    )}
                    {" — "}
                    <Link href={linkVenda} className="ce-link-accent">atualizar status</Link>
                  </p>
                )}
              </div>
            )}
            {detalhe === "politicas" && (
              saude.politicasNaoColetado ? (
                <p>Não coletado — o último sync não trouxe o recurso de anúncios.</p>
              ) : saude.politicas.length === 0 ? (
                <p>Nenhuma reprovação ou limitação coletada.</p>
              ) : (
                <ul>
                  {saude.politicas.map((p) => (
                    <li key={p.campanhaId}>
                      <Link href={`/afiliados/campanhas/${p.campanhaId}`} className="ce-link-accent">{p.nome}</Link>
                      {" "}· {p.primaryStatus ?? "LIMITED"}
                    </li>
                  ))}
                </ul>
              )
            )}
          </Surface>
        )}
      </Secao>

      <Secao titulo="Placar" sub="Totais em USD. BRL converte pela PTAX de venda do dia. 30d e 90d ficam para análise.">
        <div className="ce-painel-placar">
          {painel.placar.map((j) => (
            <CardPlacar
              key={j.janela}
              titulo={j.janela === "ontem" ? "Ontem" : j.janela === "7d" ? "Últimos 7 dias" : "Mês atual"}
              r={j.retorno}
              mostrarEscala={j.mostrarEscala}
              taxas={painel.taxas}
              taxaPadrao={painel.taxaPadrao}
            />
          ))}
        </div>
        {painel.analise && (
          <div style={{ marginTop: "var(--space-md)" }}>
            <CardPlacar
              titulo={`Análise · ${painel.analise.periodo}`}
              r={painel.analise.retorno}
              mostrarEscala={
                painel.analise.retorno.escala.gasto > 0 ||
                painel.analise.retorno.escala.comissaoAprovada > 0 ||
                painel.analise.retorno.escala.comissaoPendente > 0
              }
              taxas={painel.taxas}
              taxaPadrao={painel.taxaPadrao}
            />
          </div>
        )}
      </Secao>

      <Secao titulo="Fila de Decisão do Dia" sub="Só itens abertos. SOP recomendado, nunca bloqueio além do checklist do teto.">
        <div className="ce-painel-duas-colunas">
          <div>
            <FilaClient itens={painel.filaDoDia} />
            <p className="ce-painel-nota">
              <Link href="/afiliados/fila" className="ce-link-accent">Fila completa →</Link>
            </p>
          </div>
          <Surface style={{ padding: "var(--space-md)" }}>
            <div className="ce-painel-rotina-head">
              <h3 className="font-display">Rotina Diária</h3>
              <div className="ce-painel-rotina-badges">
                {rotinasBadge.map((r) => (
                  <Link
                    key={r.sopId}
                    href="/sops"
                    className="ce-painel-badge-rotina"
                    data-ok={r.vencida ? "false" : "true"}
                  >
                    {ROTINA_LABELS[r.rotina]}
                  </Link>
                ))}
              </div>
            </div>
            {painel.rotinaDiaria ? (
              <>
                <p className="ce-painel-nota">{painel.rotinaDiaria.titulo}{painel.rotinaDiaria.vencida ? " · vencida" : ""}</p>
                <RotinaDiariaChecklist
                  sopId={painel.rotinaDiaria.sopId}
                  passos={painel.rotinaDiaria.passos}
                  execucaoId={painel.rotinaDiaria.execucaoId}
                  passosConcluidos={painel.rotinaDiaria.passosConcluidos}
                />
              </>
            ) : (
              <EmptyState>
                <p>Nenhuma rotina diária cadastrada.</p>
              </EmptyState>
            )}
          </Surface>
        </div>
      </Secao>

      <Secao titulo="Ofertas Ativas" sub="Teto = 100% da comissão em USD. Checkouts nulos aparecem como não coletado.">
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
                        <Link href={`/afiliados/ofertas/${o.id}`} style={{ color: "var(--foreground)" }} title={o.nomeBruto}>
                          {o.nome}
                        </Link>
                      </h3>
                      <Badge variant={o.fase === "ESCALA" ? "default" : "secondary"}>{FASE_OFERTA_LABELS[o.fase]}</Badge>
                      {o.comissaoAlta && <Badge variant="warning">Comissão alta</Badge>}
                    </div>
                    {o.campanhas.map((c) => (
                      <div key={c.id} className="ce-painel-campanha-ativa">
                        <Link href={urlCampanha({ campanhaId: c.id, ofertaId: o.id })} className="ce-link-accent">
                          {c.nome} · {STATUS_OPERACIONAL_LABELS[c.status] ?? c.status}
                        </Link>
                        <BarraTeto gasto={c.gastoAcumuladoUsd} teto={c.tetoUsd} />
                        <p className="ce-painel-nota">
                          Checkouts: {c.checkoutsCount == null ? "Não coletado" : c.checkoutsCount}
                          {" · "}
                          {c.statusEntrega}
                          {c.selo7d ? " · 7D" : ""}
                          {c.seloEdicao ? ` · ${c.seloEdicao}` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="ce-painel-oferta-metrics">
                    <div>
                      <p className="ce-painel-label">Gasto (mês)</p>
                      <p className="font-mono ce-painel-roi-valor">{usd(o.retorno.gasto)}</p>
                    </div>
                    <div>
                      <p className="ce-painel-label">ROI confirmado</p>
                      <p className="font-mono ce-painel-roi-valor" style={{ color: corRoi(o.retorno.roiConfirmado) }}>{pct(o.retorno.roiConfirmado)}</p>
                    </div>
                    <div>
                      <p className="ce-painel-label">Comissão</p>
                      <p className="font-mono ce-painel-roi-valor">{usd(o.comissaoUsd)}</p>
                    </div>
                  </div>
                </div>
              </Surface>
            ))}
          </div>
        )}
      </Secao>

      <Secao
        titulo="Radar de Oportunidades"
        sub={
          painel.revisoesVencidas === 0
            ? "Garimpo, Análise e Aprovada."
            : `${contagem(painel.revisoesVencidas, "revisão vencida", "revisões vencidas")} neste bloco.`
        }
        acao={
          <Link href="/afiliados/ofertas?grupo=novas" className="ce-link-accent">
            Todas as novas ofertas →
          </Link>
        }
      >
        {painel.carteiraCheia ? (
          <Surface style={{ padding: "var(--space-md)" }}>
            <p>
              Carteira cheia ({painel.ofertasEmTeste}/{painel.limiteOfertasEmTeste})
              {painel.revisoesVencidas > 0
                ? ` · ${contagem(painel.revisoesVencidas, "revisão vencida", "revisões vencidas")}`
                : ""}
              {" · "}
              <Link href="/afiliados/ofertas?grupo=novas" className="ce-link-accent">ver Ofertas</Link>
            </p>
          </Surface>
        ) : painel.novasOfertas.length === 0 ? (
          <EmptyState>
            <p>Nenhuma oferta no Garimpo, Análise ou Aprovada.</p>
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
                        <Link href={`/afiliados/ofertas/${o.id}`} className="ce-link-accent" title={o.nomeBruto}>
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
    </div>
  )
}
