"use client"

import Link from "next/link"
import { useMemo, useState, useSyncExternalStore } from "react"
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, Search } from "lucide-react"
import type { GrupoOferta, LinhaOferta } from "@/lib/afiliados/ofertas"
import { FASE_OFERTA_LABELS, FASES_OFERTA } from "@/lib/afiliados/oferta-fase"
import { PLATAFORMA_AFILIADO_LABELS } from "@/lib/afiliados"
import { Badge, Surface, EmptyState } from "@/components/ui/primitives"
import { usd, pct, corRoi } from "@/components/afiliados/painel-format"

/**
 * Tabela de Ofertas (client): busca, ordenação por coluna e seleção de colunas.
 * As colunas visíveis ficam no localStorage por grupo (Novas/Ativas/Paradas/Todas),
 * porque cada grupo pede leitura diferente (Radar × retorno).
 */

type Valor = number | string | null
type Coluna = {
  id: string
  label: string
  numerica?: boolean
  valor: (o: LinhaOferta) => Valor
  render?: (o: LinhaOferta) => React.ReactNode
}

const ORDEM_FASE = new Map(FASES_OFERTA.map((f, i) => [f, i]))
const hoje = () => new Date().toISOString().slice(0, 10)

const COLUNAS: Coluna[] = [
  {
    id: "fase",
    label: "Fase",
    valor: (o) => ORDEM_FASE.get(o.fase) ?? null,
    render: (o) => (
      <Badge variant={o.fase === "ESCALA" ? "default" : o.fase === "TESTE" ? "secondary" : "outline"}>
        {FASE_OFERTA_LABELS[o.fase]}
      </Badge>
    ),
  },
  {
    id: "plataformas",
    label: "Rede",
    valor: (o) => o.plataformas.join(", ") || null,
    render: (o) => o.plataformas.map((p) => PLATAFORMA_AFILIADO_LABELS[p] ?? p).join(", ") || "—",
  },
  { id: "vertical", label: "Vertical", valor: (o) => o.vertical },
  { id: "geo", label: "Geo prioritário", valor: (o) => o.geoPrioritario },
  { id: "score", label: "Score", numerica: true, valor: (o) => o.score, render: (o) => (o.score != null ? o.score.toFixed(0) : "—") },
  { id: "completude", label: "Completude", valor: (o) => o.completudeDados },
  { id: "comissao", label: "Comissão", numerica: true, valor: (o) => o.comissaoValor, render: (o) => usd(o.comissaoValor) },
  { id: "epc", label: "EPC rede", numerica: true, valor: (o) => o.epcRede, render: (o) => usd(o.epcRede) },
  { id: "cpc", label: "CPC médio", numerica: true, valor: (o) => o.cpcMedioEsperado, render: (o) => usd(o.cpcMedioEsperado) },
  {
    id: "volume",
    label: "Volume/mês",
    numerica: true,
    valor: (o) => o.volumeBuscaMensal,
    render: (o) => o.volumeBuscaMensal?.toLocaleString("pt-BR") ?? "—",
  },
  {
    id: "t30",
    label: "Tendência 30d",
    numerica: true,
    valor: (o) => o.tendenciaTrafego30d,
    render: (o) =>
      o.tendenciaTrafego30d != null ? (
        <span style={{ color: o.tendenciaTrafego30d >= 0 ? "var(--success)" : "var(--destructive)" }}>
          {o.tendenciaTrafego30d > 0 ? "+" : ""}
          {o.tendenciaTrafego30d.toFixed(0)}%
        </span>
      ) : (
        "—"
      ),
  },
  {
    id: "brand",
    label: "Marca permitida",
    valor: (o) => (o.brandBiddingPermitido == null ? null : o.brandBiddingPermitido ? "Sim" : "Não"),
  },
  { id: "breakeven", label: "CPA breakeven", numerica: true, valor: (o) => o.cpaAlvoBreakeven, render: (o) => usd(o.cpaAlvoBreakeven) },
  { id: "budget", label: "Budget de teste", numerica: true, valor: (o) => o.budgetTesteAlocado, render: (o) => usd(o.budgetTesteAlocado) },
  {
    id: "revisao",
    label: "Revisão",
    valor: (o) => o.nextReviewAt,
    render: (o) =>
      o.nextReviewAt ? (o.nextReviewAt.slice(0, 10) <= hoje() ? <Badge variant="warning">vencida</Badge> : o.nextReviewAt.slice(0, 10)) : "—",
  },
  {
    id: "campanhas",
    label: "Campanhas no ar",
    numerica: true,
    valor: (o) => o.campanhasNoAr,
    render: (o) => `${o.campanhasNoAr}/${o.campanhasTotal}`,
  },
  {
    id: "pausa",
    label: "Pausa",
    valor: (o) => o.pausaOrigem,
    render: (o) => (o.pausaOrigem === "AUTOMATICA" ? "Automática" : o.pausaOrigem === "MANUAL" ? "Manual" : "—"),
  },
  { id: "gasto", label: "Gasto total", numerica: true, valor: (o) => o.gastoTotal, render: (o) => usd(o.gastoTotal) },
  { id: "comissaoAprovada", label: "Comissão aprovada", numerica: true, valor: (o) => o.comissaoAprovada, render: (o) => usd(o.comissaoAprovada) },
  {
    id: "roi",
    label: "ROI confirmado",
    numerica: true,
    valor: (o) => o.roiReal,
    render: (o) => <span style={{ color: corRoi(o.roiReal), fontWeight: 600 }}>{pct(o.roiReal)}</span>,
  },
  {
    id: "decisoes",
    label: "Decisões",
    numerica: true,
    valor: (o) => o.decisoesPendentes,
    render: (o) => (o.decisoesPendentes > 0 ? <Badge variant="warning">{o.decisoesPendentes}</Badge> : "—"),
  },
  { id: "criada", label: "Criada em", valor: (o) => o.criadaEm, render: (o) => o.criadaEm.slice(0, 10) },
]

const PADRAO_POR_GRUPO: Record<GrupoOferta, string[]> = {
  novas: ["fase", "plataformas", "score", "comissao", "cpc", "volume", "t30", "revisao"],
  ativas: ["fase", "campanhas", "gasto", "comissaoAprovada", "roi", "decisoes"],
  paradas: ["fase", "pausa", "gasto", "comissaoAprovada", "roi", "decisoes"],
  todas: ["fase", "plataformas", "score", "comissao", "gasto", "roi", "decisoes"],
}

const EVENTO = "ce-ofertas-colunas"
const chave = (g: GrupoOferta) => `ce.ofertas.colunas.${g}`

function useColunasSalvas(grupo: GrupoOferta): string[] {
  const raw = useSyncExternalStore(
    (cb) => {
      window.addEventListener(EVENTO, cb)
      window.addEventListener("storage", cb)
      return () => {
        window.removeEventListener(EVENTO, cb)
        window.removeEventListener("storage", cb)
      }
    },
    () => localStorage.getItem(chave(grupo)),
    () => null,
  )
  return useMemo(() => {
    if (!raw) return PADRAO_POR_GRUPO[grupo]
    try {
      const ids = JSON.parse(raw) as unknown
      return Array.isArray(ids) ? ids.filter((id): id is string => COLUNAS.some((c) => c.id === id)) : PADRAO_POR_GRUPO[grupo]
    } catch {
      return PADRAO_POR_GRUPO[grupo]
    }
  }, [raw, grupo])
}

function salvarColunas(grupo: GrupoOferta, ids: string[] | null) {
  if (ids) localStorage.setItem(chave(grupo), JSON.stringify(ids))
  else localStorage.removeItem(chave(grupo))
  window.dispatchEvent(new Event(EVENTO))
}

function comparar(a: Valor, b: Valor, asc: boolean): number {
  if (a == null && b == null) return 0
  if (a == null) return 1 // vazios sempre no fim
  if (b == null) return -1
  const r = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "pt-BR")
  return asc ? r : -r
}

const th: React.CSSProperties = { padding: 8, fontWeight: 500, whiteSpace: "nowrap", userSelect: "none" }
const td: React.CSSProperties = { padding: 8 }
const botao: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  padding: "6px 10px",
  borderRadius: "var(--radius-sm)",
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface-raised)",
  color: "var(--foreground)",
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
}

function Seta({ id, ordem }: { id: string; ordem: { id: string; asc: boolean } | null }) {
  if (ordem?.id !== id) return <ArrowUpDown size={12} style={{ opacity: 0.4 }} />
  return ordem.asc ? <ArrowUp size={12} /> : <ArrowDown size={12} />
}

export function OfertasTabela({ grupo, linhas }: { grupo: GrupoOferta; linhas: LinhaOferta[] }) {
  const visiveis = useColunasSalvas(grupo)
  const [busca, setBusca] = useState("")
  const [ordem, setOrdem] = useState<{ id: string; asc: boolean } | null>(null)
  const [mostrarColunas, setMostrarColunas] = useState(false)

  const colunas = COLUNAS.filter((c) => visiveis.includes(c.id))

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase()
    const base = q
      ? linhas.filter((o) =>
          [o.nome, o.vertical, o.geoPrioritario, ...o.plataformas.map((p) => PLATAFORMA_AFILIADO_LABELS[p] ?? p)]
            .filter(Boolean)
            .some((t) => String(t).toLowerCase().includes(q)),
        )
      : linhas
    if (!ordem) return base // ordem padrão do servidor
    const col = ordem.id === "nome" ? null : COLUNAS.find((c) => c.id === ordem.id)
    const valor = col ? col.valor : (o: LinhaOferta) => o.nome
    return [...base].sort((a, b) => comparar(valor(a), valor(b), ordem.asc))
  }, [linhas, busca, ordem])

  function alternarOrdem(id: string, numerica?: boolean) {
    setOrdem((o) => (o?.id === id ? { id, asc: !o.asc } : { id, asc: !numerica })) // números começam do maior
  }

  function alternarColuna(id: string) {
    const prox = visiveis.includes(id) ? visiveis.filter((c) => c !== id) : COLUNAS.map((c) => c.id).filter((c) => c === id || visiveis.includes(c))
    salvarColunas(grupo, prox)
  }

  return (
    <div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: "var(--space-sm)", flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: "1 1 260px", maxWidth: 360 }}>
          <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", opacity: 0.5 }} />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar oferta, rede, vertical…"
            aria-label="Buscar oferta"
            style={{
              width: "100%",
              padding: "6px 10px 6px 30px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--border-subtle)",
              background: "var(--surface-raised)",
              color: "var(--foreground)",
              fontSize: 13,
            }}
          />
        </div>
        <span style={{ fontSize: 12, color: "var(--muted-foreground)" }}>
          {filtradas.length} de {linhas.length}
        </span>
        <div style={{ marginLeft: "auto", position: "relative" }}>
          <button type="button" style={botao} onClick={() => setMostrarColunas((v) => !v)} aria-expanded={mostrarColunas}>
            <Columns3 size={13} /> Colunas
          </button>
          {mostrarColunas && (
            <div
              style={{
                position: "absolute",
                right: 0,
                top: "110%",
                zIndex: 20,
                background: "var(--card)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                padding: 8,
                minWidth: 220,
                maxHeight: 420,
                overflowY: "auto",
                boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
              }}
            >
              {COLUNAS.map((c) => (
                <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, padding: "4px 6px", cursor: "pointer" }}>
                  <input type="checkbox" checked={visiveis.includes(c.id)} onChange={() => alternarColuna(c.id)} />
                  {c.label}
                </label>
              ))}
              <button
                type="button"
                onClick={() => salvarColunas(grupo, null)}
                style={{ ...botao, width: "100%", justifyContent: "center", marginTop: 6 }}
              >
                Restaurar padrão
              </button>
            </div>
          )}
        </div>
      </div>

      {filtradas.length === 0 ? (
        <EmptyState>
          <p>{linhas.length === 0 ? "Nenhuma oferta neste grupo." : "Nenhuma oferta corresponde à busca."}</p>
        </EmptyState>
      ) : (
        <Surface className="ce-data-table" style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ color: "var(--muted-foreground)", fontSize: 11 }}>
                <th style={{ ...th, textAlign: "left", cursor: "pointer" }} onClick={() => alternarOrdem("nome")}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    Oferta <Seta id="nome" ordem={ordem} />
                  </span>
                </th>
                {colunas.map((c) => (
                  <th
                    key={c.id}
                    style={{ ...th, textAlign: c.numerica ? "right" : "left", cursor: "pointer" }}
                    onClick={() => alternarOrdem(c.id, c.numerica)}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      {c.label} <Seta id={c.id} ordem={ordem} />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtradas.map((o) => (
                <tr key={o.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={td}>
                    <Link href={`/afiliados/ofertas/${o.id}`} className="ce-link-accent" style={{ fontWeight: 600 }}>
                      {o.nome}
                    </Link>
                    {o.origem === "produto" && (
                      <span style={{ fontSize: 11, color: "var(--muted-foreground)", marginLeft: 6 }}>(sem Radar)</span>
                    )}
                  </td>
                  {colunas.map((c) => (
                    <td
                      key={c.id}
                      style={c.numerica ? { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" } : td}
                    >
                      {c.render ? c.render(o) : (c.valor(o) ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Surface>
      )}
    </div>
  )
}
