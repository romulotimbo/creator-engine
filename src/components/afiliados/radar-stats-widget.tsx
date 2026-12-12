"use client"

interface RadarStatsWidgetProps {
  totalOfertas: number
  ofertasEmAnalise: number
  budgetTotalAlocado: number
  scoreMedio: number
  ofertasIncompletas: number
}

export function RadarStatsWidget({
  totalOfertas,
  ofertasEmAnalise,
  budgetTotalAlocado,
  scoreMedio,
  ofertasIncompletas,
}: RadarStatsWidgetProps) {
  const item = { fontSize: 13, color: "var(--muted-foreground)" }
  const n = { fontWeight: 700, color: "var(--foreground)" }
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "8px 20px",
        alignItems: "baseline",
        marginBottom: "var(--space-sm)",
        padding: "8px 12px",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-sm)",
        background: "var(--surface)",
      }}
    >
      <span style={item}>
        Ofertas <strong style={n}>{totalOfertas}</strong>
        <span> ({ofertasEmAnalise} em análise)</span>
      </span>
      <span style={item}>
        Budget de teste <strong style={{ ...n, color: "var(--accent)" }}>${budgetTotalAlocado.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong>
      </span>
      <span style={item}>
        Score médio <strong style={n}>{scoreMedio.toFixed(1)}</strong>
      </span>
      <span style={item}>
        Sem dados de Ads <strong style={{ ...n, color: ofertasIncompletas > 0 ? "var(--warning)" : "var(--foreground)" }}>{ofertasIncompletas}</strong>
      </span>
    </div>
  )
}
