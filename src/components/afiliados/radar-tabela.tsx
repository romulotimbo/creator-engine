"use client"

import { useEffect, useMemo, useState } from "react"
import { Surface, Button, Badge } from "@/components/ui/primitives"
import Link from "next/link"
import {
  STATUS_DECISAO_LABELS,
  STATUS_PRODUTO_LABELS,
  COMPLETUDE_DADOS_LABELS,
  DISCOVERY_SOURCE_LABELS,
  SATURACAO_AFILIADOS_LABELS,
} from "@/lib/afiliados"
import type { LeituraTrafego } from "@/lib/afiliados/pausa-produto"
import { isReviewDue } from "@/lib/afiliados/review"
import {
  Rocket, Edit2, Trash2, Search, ArrowUpDown, Filter, AlertTriangle, Columns3, Ban, Check,
} from "lucide-react"

export interface RadarOfertaItem {
  id: string
  nome: string
  plataformas: string[]
  vertical: string | null
  geoPrioritario: string | null
  geosPermitidos?: string[]
  visitasTotais: number | null
  tendenciaTrafego30d: number | null
  tendenciaTrafego60d: number | null
  tendenciaTrafego90d: number | null
  statusTendencia: string | null
  comissaoValor: number | null
  epcRede: number | null
  cvrRede: number | null
  refundPct: number | null
  cpcMinimo: number | null
  cpcMaximo: number | null
  cpcMedioEsperado: number | null
  volumeBuscaMensal: number | null
  brandBiddingPermitido: boolean
  keywordsPrioritarias: string[]
  scoreCalculado: number
  completudeDados: "COMPLETO" | "PARCIAL" | "INCOMPLETO"
  statusDecisao: string
  budgetTesteAlocado: number | null
  observacoes: string | null
  nextReviewAt?: string | null
  domainUsed?: string | null
  networkId?: string | null
  discoverySource?: string | null
  termsVerifiedAt?: string | null
  createdAt?: string | null
  saturacaoAfiliados?: string | null
  conversionPoint?: string | null
  tipoProduto?: string | null
  ltvEstimadoRebill?: number | null
  criterioPausa?: string | null
  curvaAscendente?: {
    prioridade: string
    resumo: string
    evidencia: { termos?: Array<{ termo: string; janela: string | null }> } | null
  } | null
  criterioEscala?: string | null
  leituraTrafego?: LeituraTrafego | null
}

const COL_STORAGE_KEY = "ce.radar.colunas"

type ColId =
  | "completude"
  | "score"
  | "vertical"
  | "geo"
  | "volume"
  | "epc"
  | "comissao"
  | "refund"
  | "t30"
  | "cpc"
  | "brand"
  | "revisao"
  | "status"
  | "idade"
  | "saturacao"
  | "origem"

const COL_META: { id: ColId; label: string; defaultOn: boolean }[] = [
  { id: "completude", label: "Completude", defaultOn: true },
  { id: "score", label: "Score", defaultOn: true },
  { id: "vertical", label: "Vertical", defaultOn: true },
  { id: "geo", label: "Geo", defaultOn: true },
  { id: "volume", label: "Vol. buscas", defaultOn: true },
  { id: "epc", label: "EPC", defaultOn: true },
  { id: "comissao", label: "Comissão", defaultOn: true },
  { id: "refund", label: "Refund", defaultOn: true },
  { id: "t30", label: "Tendência 30d", defaultOn: true },
  { id: "cpc", label: "CPC Ads", defaultOn: true },
  { id: "brand", label: "Brand bidding", defaultOn: true },
  { id: "revisao", label: "Próxima revisão", defaultOn: true },
  { id: "status", label: "Status", defaultOn: true },
  { id: "idade", label: "Idade", defaultOn: false },
  { id: "saturacao", label: "Saturação", defaultOn: false },
  { id: "origem", label: "Origem", defaultOn: false },
]

function defaultVisibility(): Record<ColId, boolean> {
  return Object.fromEntries(COL_META.map((c) => [c.id, c.defaultOn])) as Record<ColId, boolean>
}

function loadVisibility(): Record<ColId, boolean> {
  const base = defaultVisibility()
  try {
    const raw = localStorage.getItem(COL_STORAGE_KEY)
    if (!raw) return base
    const parsed = JSON.parse(raw) as Partial<Record<ColId, boolean>>
    for (const col of COL_META) {
      if (typeof parsed[col.id] === "boolean") base[col.id] = parsed[col.id]!
    }
    return base
  } catch {
    return base
  }
}

function toReviewableOffer(o: RadarOfertaItem) {
  return {
    approvalStatus: o.statusDecisao === "ANALISE" ? "pending" : o.statusDecisao,
    nextReviewAt: o.nextReviewAt ?? null,
  }
}

function daysSince(iso?: string | null) {
  if (!iso) return null
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  return Math.max(0, Math.floor((Date.now() - t) / 86400000))
}

const RADAR_NUMERIC = new Set(["score", "volume", "epc", "comissao", "refund", "t30", "cpc", "idade"])

function valorRadar(o: RadarOfertaItem, col: string): number | string | null {
  switch (col) {
    case "nome": return o.nome || null
    case "redes": return o.plataformas.length ? o.plataformas.join(", ") : null
    case "completude": return o.completudeDados || null
    case "score": return o.scoreCalculado
    case "vertical": return o.vertical
    case "geo": return o.geoPrioritario
    case "volume": return o.volumeBuscaMensal
    case "epc": return o.epcRede
    case "comissao": return o.comissaoValor
    case "refund": return o.refundPct
    case "t30": return o.tendenciaTrafego30d
    case "cpc": return o.cpcMedioEsperado
    case "brand": return o.brandBiddingPermitido ? "sim" : "não"
    case "revisao": return o.nextReviewAt ?? null
    case "idade": return daysSince(o.createdAt)
    case "saturacao": return o.saturacaoAfiliados ?? null
    case "origem": return o.discoverySource ?? null
    case "status": return o.statusDecisao
    default: return null
  }
}

function compararRadar(a: number | string | null, b: number | string | null, asc: boolean) {
  const va = a == null || a === ""
  const vb = b == null || b === ""
  if (va && vb) return 0
  if (va) return 1
  if (vb) return -1
  const cmp = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "pt-BR")
  return asc ? cmp : -cmp
}

function formatReviewDate(iso?: string | null) {
  if (!iso) return "—"
  return new Date(iso).toLocaleDateString("pt-BR")
}

const selectStyle: React.CSSProperties = {
  padding: "4px 8px",
  borderRadius: "var(--radius-sm)",
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface-raised)",
  color: "var(--foreground)",
  fontSize: 12,
}

function formatMoneyUsd(value: number | null) {
  if (value == null) return "—"
  return `$${value.toFixed(2)}`
}

function LeituraTrafegoBadges({ leitura }: { leitura: LeituraTrafego }) {
  const noAr = leitura.trafego === "NO_AR"
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center" }}>
      <Badge variant={noAr ? "default" : "secondary"} style={{ fontSize: 9, padding: "1px 4px" }}>
        {noAr ? "No ar" : "Sem tráfego"}
      </Badge>
      <Badge variant="outline" style={{ fontSize: 9, padding: "1px 4px" }}>
        {STATUS_PRODUTO_LABELS[leitura.produtoStatus] || leitura.produtoStatus}
      </Badge>
      <span style={{ fontSize: 10, color: "var(--muted-foreground)" }}>
        {formatMoneyUsd(leitura.gasto)} / {formatMoneyUsd(leitura.budget)}
      </span>
      <Link href="/afiliados/produtos" style={{ fontSize: 10, color: "var(--primary)" }}>
        Catálogo
      </Link>
      {leitura.campanhaId && (
        <Link href={`/afiliados/campanhas/${leitura.campanhaId}`} style={{ fontSize: 10, color: "var(--primary)" }}>
          Ficha
        </Link>
      )}
    </div>
  )
}

export function RadarTabela({
  ofertas,
  onEdit,
  onDelete,
  onMigrar,
}: {
  ofertas: RadarOfertaItem[]
  onEdit: (oferta: RadarOfertaItem) => void
  onDelete: (id: string) => void
  onMigrar: (oferta: RadarOfertaItem) => void
}) {
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [platformFilter, setPlatformFilter] = useState("ALL")
  const [completudeFilter, setCompletudeFilter] = useState("ALL")
  const [verticalFilter, setVerticalFilter] = useState("ALL")
  const [origemFilter, setOrigemFilter] = useState("ALL")
  const [onlyReviewDue, setOnlyReviewDue] = useState(false)
  const [sortBy, setSortBy] = useState("score")
  const [sortAsc, setSortAsc] = useState(false)
  const [cols, setCols] = useState<Record<ColId, boolean>>(defaultVisibility)
  const [showCols, setShowCols] = useState(false)

  useEffect(() => {
    setCols(loadVisibility())
  }, [])

  function toggleCol(id: ColId) {
    setCols((prev) => {
      const next = { ...prev, [id]: !prev[id] }
      localStorage.setItem(COL_STORAGE_KEY, JSON.stringify(next))
      return next
    })
  }

  const today = new Date().toISOString().slice(0, 10)
  const todasRedes = Array.from(new Set(ofertas.flatMap((o) => o.plataformas))).sort()
  const verticais = Array.from(new Set(ofertas.map((o) => o.vertical).filter(Boolean) as string[])).sort()
  const origens = Array.from(new Set(ofertas.map((o) => o.discoverySource).filter(Boolean) as string[])).sort()
  const reviewDueCount = ofertas.filter((o) => isReviewDue(toReviewableOffer(o), today)).length

  const filtered = useMemo(() => {
    return ofertas
      .filter((o) => {
        const q = search.trim().toLowerCase()
        const matchSearch = !q || [o.nome, o.vertical, o.geoPrioritario, ...o.plataformas]
          .filter((v): v is string => Boolean(v))
          .some((v) => v.toLowerCase().includes(q))
        const matchStatus = statusFilter === "ALL" || o.statusDecisao === statusFilter
        const matchPlatform = platformFilter === "ALL" || o.plataformas.includes(platformFilter)
        const matchReview = !onlyReviewDue || isReviewDue(toReviewableOffer(o), today)
        const matchCompletude = completudeFilter === "ALL" || o.completudeDados === completudeFilter
        const matchVertical = verticalFilter === "ALL" || o.vertical === verticalFilter
        const matchOrigem = origemFilter === "ALL" || o.discoverySource === origemFilter
        return matchSearch && matchStatus && matchPlatform && matchReview && matchCompletude && matchVertical && matchOrigem
      })
      .sort((a, b) => compararRadar(valorRadar(a, sortBy), valorRadar(b, sortBy), sortAsc))
  }, [ofertas, search, statusFilter, platformFilter, onlyReviewDue, completudeFilter, verticalFilter, origemFilter, sortBy, sortAsc, today])

  function toggleSort(field: string) {
    if (sortBy === field) setSortAsc(!sortAsc)
    else {
      setSortBy(field)
      setSortAsc(!RADAR_NUMERIC.has(field))
    }
  }

  const visibleCount = COL_META.filter((c) => cols[c.id]).length + 2

  return (
    <Surface style={{ padding: "var(--space-md)", overflowX: "auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: "var(--space-md)", flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 240 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, backgroundColor: "var(--surface-raised)", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", padding: "6px 10px", width: "100%", maxWidth: 320 }}>
            <Search size={16} style={{ color: "var(--muted-foreground)" }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome, rede, vertical ou geo"
              style={{ background: "none", border: "none", outline: "none", color: "var(--foreground)", fontSize: 13, width: "100%" }}
            />
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <Filter size={14} style={{ color: "var(--muted-foreground)" }} />
            <span>Rede:</span>
            <select value={platformFilter} onChange={(e) => setPlatformFilter(e.target.value)} style={selectStyle}>
              <option value="ALL">Todas as Redes</option>
              {todasRedes.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <span>Status:</span>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={selectStyle}>
              <option value="ALL">Todos os Status</option>
              {Object.entries(STATUS_DECISAO_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <span>Completude:</span>
            <select value={completudeFilter} onChange={(e) => setCompletudeFilter(e.target.value)} style={selectStyle}>
              <option value="ALL">Todas</option>
              <option value="COMPLETO">Completo</option>
              <option value="PARCIAL">Parcial</option>
              <option value="INCOMPLETO">Incompleto</option>
            </select>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <span>Vertical:</span>
            <select value={verticalFilter} onChange={(e) => setVerticalFilter(e.target.value)} style={selectStyle}>
              <option value="ALL">Todas</option>
              {verticais.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <span>Origem:</span>
            <select value={origemFilter} onChange={(e) => setOrigemFilter(e.target.value)} style={selectStyle}>
              <option value="ALL">Todas</option>
              {origens.map((v) => <option key={v} value={v}>{DISCOVERY_SOURCE_LABELS[v] || v}</option>)}
            </select>
          </div>
          <button
            type="button"
            onClick={() => setOnlyReviewDue((v) => !v)}
            title="Ofertas com aprovação pendente ou revisão vencida"
            style={{
              display: "flex", alignItems: "center", gap: 6, padding: "4px 10px",
              borderRadius: "var(--radius-sm)",
              border: `1px solid ${onlyReviewDue ? "var(--warning)" : "var(--border)"}`,
              backgroundColor: onlyReviewDue ? "rgba(234, 179, 8, 0.15)" : "var(--surface-raised)",
              color: onlyReviewDue ? "var(--warning)" : "var(--foreground)",
              fontSize: 12, fontWeight: 600, cursor: "pointer",
            }}
          >
            <AlertTriangle size={13} /> Precisa de revisão
            {reviewDueCount > 0 && (
              <Badge variant={onlyReviewDue ? "warning" : "secondary"} style={{ fontSize: 9, padding: "1px 5px" }}>
                {reviewDueCount}
              </Badge>
            )}
          </button>
          <div style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => setShowCols((v) => !v)}
              style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--border)", backgroundColor: "var(--surface-raised)", color: "var(--foreground)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
            >
              <Columns3 size={13} /> Colunas
            </button>
            {showCols && (
              <div style={{ position: "absolute", right: 0, top: "110%", zIndex: 20, background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, padding: 8, minWidth: 200, boxShadow: "0 8px 24px rgba(0,0,0,0.35)" }}>
                {COL_META.map((c) => (
                  <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, padding: "4px 6px", cursor: "pointer" }}>
                    <input type="checkbox" checked={cols[c.id]} onChange={() => toggleCol(c.id)} />
                    {c.label}
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textIndent: 0 }}>
        <thead>
          <tr style={{ borderBottom: "1px solid var(--border)", color: "var(--muted-foreground)", textAlign: "left" }}>
            <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("nome")}>
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Oferta <ArrowUpDown size={12} /></div>
            </th>
            <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("redes")}>
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Redes <ArrowUpDown size={12} /></div>
            </th>
            {cols.completude && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("completude")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Completude <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.score && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("score")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Score <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.vertical && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("vertical")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Vertical <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.geo && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("geo")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Geo <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.volume && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("volume")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Vol. buscas <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.epc && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("epc")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>EPC <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.comissao && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("comissao")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Comissão <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.refund && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("refund")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Refund <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.t30 && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("t30")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Tendência 30d <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.cpc && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("cpc")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>CPC Ads <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.brand && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("brand")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Brand <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.revisao && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("revisao")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Revisão <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.idade && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("idade")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Idade <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.saturacao && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("saturacao")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Saturação <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.origem && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("origem")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Origem <ArrowUpDown size={12} /></div>
              </th>
            )}
            {cols.status && (
              <th style={{ padding: "8px 12px", cursor: "pointer" }} onClick={() => toggleSort("status")}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>Status <ArrowUpDown size={12} /></div>
              </th>
            )}
            <th style={{ padding: "8px 12px", textAlign: "right" }}>Ações</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((item) => {
            const isEmExecucao = item.statusDecisao === "EM_EXECUCAO"
            const isCompleto = item.completudeDados === "COMPLETO"
            const reviewDue = isReviewDue(toReviewableOffer(item), today)
            const idade = daysSince(item.createdAt)
            const geosN = item.geosPermitidos?.length ?? 0

            return (
              <tr
                key={item.id}
                style={{
                  borderBottom: "1px solid var(--border-subtle)",
                  backgroundColor: reviewDue ? "rgba(234, 179, 8, 0.06)" : "transparent",
                }}
              >
                <td style={{ padding: "10px 12px", fontWeight: 600 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--foreground)", fontSize: 14 }}>
                    {reviewDue && <AlertTriangle size={13} style={{ color: "var(--warning)", flexShrink: 0 }} aria-label="Precisa de revisão" />}
                    {item.curvaAscendente && (
                      <span
                        title={`${item.curvaAscendente.resumo}${
                          item.curvaAscendente.evidencia?.termos?.length
                            ? " — " + item.curvaAscendente.evidencia.termos.map((t) => `${t.termo} (${t.janela ?? "—"})`).join(", ")
                            : ""
                        }`}
                        style={{ fontSize: 13, flexShrink: 0, cursor: "help" }}
                      >
                        {item.curvaAscendente.prioridade === "ALTA" ? "🔥" : "📈"}
                      </span>
                    )}
                    <Link href={`/afiliados/ofertas/${item.id}`} style={{ color: "var(--primary)", textDecoration: "none" }}>
                      {item.nome}
                    </Link>
                  </div>
                </td>
                <td style={{ padding: "10px 12px" }}>
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                    {item.plataformas.map((p) => (
                      <span key={p} style={{ backgroundColor: "var(--surface-raised)", border: "1px solid var(--border)", borderRadius: 4, padding: "2px 6px", fontSize: 10, fontWeight: 600 }}>
                        {p}
                      </span>
                    ))}
                  </div>
                </td>
                {cols.completude && (
                  <td style={{ padding: "10px 12px" }}>
                    <Badge variant={isCompleto ? "default" : "secondary"} style={{ fontSize: 9, padding: "1px 4px" }}>
                      {COMPLETUDE_DADOS_LABELS[item.completudeDados]}
                    </Badge>
                  </td>
                )}
                {cols.score && (
                  <td style={{ padding: "10px 12px" }}>
                    <span style={{ fontWeight: 700, fontSize: 14, color: item.scoreCalculado >= 70 ? "var(--success)" : item.scoreCalculado >= 40 ? "var(--accent)" : "var(--muted-foreground)" }}>
                      {item.scoreCalculado.toFixed(1)}
                    </span>
                  </td>
                )}
                {cols.vertical && <td style={{ padding: "10px 12px" }}>{item.vertical || "—"}</td>}
                {cols.geo && (
                  <td style={{ padding: "10px 12px" }}>
                    {item.geoPrioritario || "—"}
                    {geosN > 0 && <span style={{ color: "var(--muted-foreground)", fontSize: 11 }}> · {geosN}</span>}
                  </td>
                )}
                {cols.volume && (
                  <td style={{ padding: "10px 12px" }}>
                    {item.volumeBuscaMensal != null ? item.volumeBuscaMensal.toLocaleString("pt-BR") : "—"}
                  </td>
                )}
                {cols.epc && <td style={{ padding: "10px 12px", fontWeight: 600 }}>{item.epcRede != null ? `$${item.epcRede.toFixed(2)}` : "—"}</td>}
                {cols.comissao && <td style={{ padding: "10px 12px" }}>{item.comissaoValor != null ? `$${item.comissaoValor.toFixed(2)}` : "—"}</td>}
                {cols.refund && <td style={{ padding: "10px 12px" }}>{item.refundPct != null ? `${item.refundPct.toFixed(1)}%` : "—"}</td>}
                {cols.t30 && (
                  <td style={{ padding: "10px 12px" }}>
                    {item.tendenciaTrafego30d != null ? (
                      <span style={{ color: item.tendenciaTrafego30d >= 0 ? "var(--success)" : "var(--danger)", fontWeight: 600 }}>
                        {item.tendenciaTrafego30d >= 0 ? `+${item.tendenciaTrafego30d}%` : `${item.tendenciaTrafego30d}%`}
                      </span>
                    ) : "—"}
                  </td>
                )}
                {cols.cpc && (
                  <td style={{ padding: "10px 12px" }}>
                    {item.cpcMedioEsperado != null ? `$${item.cpcMedioEsperado.toFixed(2)}` : <span style={{ color: "var(--muted-foreground)", fontSize: 11 }}>Sem Ads</span>}
                  </td>
                )}
                {cols.brand && (
                  <td style={{ padding: "10px 12px" }} title={item.brandBiddingPermitido ? "Brand bidding permitido" : "Brand bidding proibido"}>
                    {item.brandBiddingPermitido ? <Check size={14} style={{ color: "var(--success)" }} /> : <Ban size={14} style={{ color: "var(--danger)" }} />}
                  </td>
                )}
                {cols.revisao && (
                  <td style={{ padding: "10px 12px" }}>
                    {reviewDue ? (
                      <Badge variant="warning" style={{ fontSize: 10 }}>Vencida {formatReviewDate(item.nextReviewAt)}</Badge>
                    ) : (
                      formatReviewDate(item.nextReviewAt)
                    )}
                  </td>
                )}
                {cols.idade && <td style={{ padding: "10px 12px" }}>{idade != null ? `${idade}d` : "—"}</td>}
                {cols.saturacao && <td style={{ padding: "10px 12px" }}>{item.saturacaoAfiliados ? SATURACAO_AFILIADOS_LABELS[item.saturacaoAfiliados] || item.saturacaoAfiliados : "—"}</td>}
                {cols.origem && <td style={{ padding: "10px 12px" }}>{item.discoverySource ? DISCOVERY_SOURCE_LABELS[item.discoverySource] || item.discoverySource : "—"}</td>}
                {cols.status && (
                  <td style={{ padding: "10px 12px" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
                      <Badge variant={isEmExecucao ? "default" : "outline"} style={{ fontSize: 11 }}>
                        {STATUS_DECISAO_LABELS[item.statusDecisao] || item.statusDecisao}
                      </Badge>
                      {item.leituraTrafego && (
                        <LeituraTrafegoBadges leitura={item.leituraTrafego} />
                      )}
                    </div>
                  </td>
                )}
                <td style={{ padding: "10px 12px", textAlign: "right" }}>
                  <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                    {!isEmExecucao && (
                      <Button onClick={() => onMigrar(item)} style={{ fontSize: 12, padding: "4px 8px", backgroundColor: "var(--accent)" }} title="Criar Campanha na Conta de Tráfego">
                        <Rocket size={13} style={{ marginRight: 4 }} /> Go!
                      </Button>
                    )}
                    <Button variant="ghost" onClick={() => onEdit(item)} title="Editar dados" style={{ padding: "4px 8px" }}>
                      <Edit2 size={13} />
                    </Button>
                    <Button variant="ghost" onClick={() => onDelete(item.id)} title="Excluir oferta" style={{ padding: "4px 8px" }}>
                      <Trash2 size={13} style={{ color: "var(--danger)" }} />
                    </Button>
                  </div>
                </td>
              </tr>
            )
          })}
          {filtered.length === 0 && (
            <tr>
              <td colSpan={visibleCount} style={{ padding: "var(--space-lg)", textAlign: "center", color: "var(--muted-foreground)" }}>
                Nenhuma oferta encontrada para os filtros selecionados.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </Surface>
  )
}
