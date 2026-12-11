import Link from "next/link"
import { db } from "@/lib/db"
import {
  carregarOfertas,
  faseNoGrupo,
  parseGrupoOferta,
  GRUPOS_OFERTA,
  GRUPO_OFERTA_LABELS,
  type LinhaOferta,
} from "@/lib/afiliados/ofertas"
import { FASE_OFERTA_LABELS, FASES_OFERTA } from "@/lib/afiliados/oferta-fase"
import { PageHeader, Surface, Badge, Button, EmptyState } from "@/components/ui/primitives"
import { AfiliadosMainNav } from "@/components/afiliados/afiliados-main-nav"
import { usd, pct, corRoi } from "@/components/afiliados/painel-format"

export const dynamic = "force-dynamic"

type SearchParams = Promise<{ grupo?: string }>

const th: React.CSSProperties = { padding: 8, textAlign: "left", fontWeight: 500 }
const td: React.CSSProperties = { padding: 8 }
const num: React.CSSProperties = { padding: 8, textAlign: "right", fontVariantNumeric: "tabular-nums" }

const ORDEM_FASE = new Map(FASES_OFERTA.map((f, i) => [f, i]))

function Nome({ o }: { o: LinhaOferta }) {
  return (
    <Link href={`/afiliados/ofertas/${o.id}`} className="ce-link-accent" style={{ fontWeight: 600 }}>
      {o.nome}
    </Link>
  )
}

function Fase({ o }: { o: LinhaOferta }) {
  return (
    <Badge variant={o.fase === "ESCALA" ? "default" : o.fase === "TESTE" ? "secondary" : "outline"}>
      {FASE_OFERTA_LABELS[o.fase]}
    </Badge>
  )
}

/** Colunas mudam com o grupo: Radar para novas, retorno para ativas, motivo para paradas. */
function Tabela({ grupo, linhas }: { grupo: string; linhas: LinhaOferta[] }) {
  const novas = grupo === "novas"
  const paradas = grupo === "paradas"
  return (
    <Surface className="ce-data-table">
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ color: "var(--muted-foreground)", fontSize: 11 }}>
            <th style={th}>Oferta</th>
            <th style={th}>Fase</th>
            {novas ? (
              <>
                <th style={{ ...th, textAlign: "right" }}>Score</th>
                <th style={{ ...th, textAlign: "right" }}>Comissão</th>
                <th style={{ ...th, textAlign: "right" }}>CPC médio</th>
                <th style={{ ...th, textAlign: "right" }}>Volume/mês</th>
                <th style={th}>Revisão</th>
              </>
            ) : (
              <>
                {paradas ? <th style={th}>Pausa</th> : <th style={{ ...th, textAlign: "right" }}>Campanhas no ar</th>}
                <th style={{ ...th, textAlign: "right" }}>Gasto total</th>
                <th style={{ ...th, textAlign: "right" }}>Comissão aprovada</th>
                <th style={{ ...th, textAlign: "right" }}>ROI confirmado</th>
                <th style={{ ...th, textAlign: "right" }}>Decisões</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {linhas.map((o) => (
            <tr key={o.id} style={{ borderTop: "1px solid var(--border)" }}>
              <td style={td}>
                <Nome o={o} />
                {o.origem === "produto" && (
                  <span style={{ fontSize: 11, color: "var(--muted-foreground)", marginLeft: 6 }}>(sem Radar)</span>
                )}
              </td>
              <td style={td}>
                <Fase o={o} />
              </td>
              {novas ? (
                <>
                  <td style={num}>{o.score != null ? o.score.toFixed(0) : "—"}</td>
                  <td style={num}>{usd(o.comissaoValor)}</td>
                  <td style={num}>{usd(o.cpcMedioEsperado)}</td>
                  <td style={num}>{o.volumeBuscaMensal?.toLocaleString("pt-BR") ?? "—"}</td>
                  <td style={td}>
                    {o.nextReviewAt
                      ? new Date(o.nextReviewAt) <= new Date()
                        ? <Badge variant="warning">vencida</Badge>
                        : o.nextReviewAt.slice(0, 10)
                      : "—"}
                  </td>
                </>
              ) : (
                <>
                  {paradas ? (
                    <td style={td}>
                      {o.pausaOrigem === "AUTOMATICA" ? "Automática" : o.pausaOrigem === "MANUAL" ? "Manual" : "—"}
                    </td>
                  ) : (
                    <td style={num}>
                      {o.campanhasNoAr}/{o.campanhasTotal}
                    </td>
                  )}
                  <td style={num}>{usd(o.gastoTotal)}</td>
                  <td style={num}>{usd(o.comissaoAprovada)}</td>
                  <td style={{ ...num, color: corRoi(o.roiReal), fontWeight: 600 }}>{pct(o.roiReal)}</td>
                  <td style={num}>{o.decisoesPendentes > 0 ? <Badge variant="warning">{o.decisoesPendentes}</Badge> : "—"}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </Surface>
  )
}

export default async function OfertasPage({ searchParams }: { searchParams: SearchParams }) {
  const grupo = parseGrupoOferta((await searchParams).grupo)
  const todas = await carregarOfertas(db)
  const contagem = Object.fromEntries(GRUPOS_OFERTA.map((g) => [g, todas.filter((o) => faseNoGrupo(o.fase, g)).length]))
  const linhas = todas
    .filter((o) => faseNoGrupo(o.fase, grupo))
    .sort((a, b) =>
      grupo === "novas"
        ? (b.score ?? -1) - (a.score ?? -1)
        : (ORDEM_FASE.get(a.fase)! - ORDEM_FASE.get(b.fase)!) || b.decisoesPendentes - a.decisoesPendentes || (b.gastoTotal ?? 0) - (a.gastoTotal ?? 0),
    )

  return (
    <div>
      <PageHeader
        kicker="Afiliados"
        title="Ofertas"
        description="Uma linha por oferta, do garimpo à escala. Fase derivada das campanhas."
        actions={
          <>
            <Link href="/afiliados/radar">
              <Button variant="ghost">🎯 Radar (cadastrar, importar CSV)</Button>
            </Link>
            <Link href="/afiliados/produtos">
              <Button variant="ghost">📦 Catálogo de produtos</Button>
            </Link>
          </>
        }
      />
      <AfiliadosMainNav />

      <nav className="ce-persona-nav" aria-label="Fase" style={{ marginBottom: "var(--space-md)" }}>
        {GRUPOS_OFERTA.map((g) => (
          <Link key={g} href={`/afiliados/ofertas?grupo=${g}`} data-active={g === grupo} className="ce-nav-tab">
            {GRUPO_OFERTA_LABELS[g]} ({contagem[g]})
          </Link>
        ))}
      </nav>

      {linhas.length === 0 ? (
        <EmptyState>
          <p>Nenhuma oferta neste grupo.</p>
        </EmptyState>
      ) : (
        <Tabela grupo={grupo} linhas={linhas} />
      )}
    </div>
  )
}
