const usdFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 })

export function usd(v: number | null | undefined): string {
  return v == null ? "—" : usdFmt.format(v)
}

/** Data de calendário (YYYY-MM-DD ou ISO) em dd/MM/yyyy, sem deslocar o fuso. */
export function dataPainel(iso: string | null | undefined): string {
  if (!iso) return "—"
  const [y, m, d] = iso.slice(0, 10).split("-")
  if (!y || !m || !d || y.length !== 4) return iso.slice(0, 10)
  return `${d}/${m}/${y}`
}

export function pct(v: number | null | undefined, digits = 0): string {
  if (v == null) return "—"
  const s = (v * 100).toFixed(digits)
  return `${v > 0 ? "+" : ""}${s}%`
}

export function corRoi(v: number | null | undefined): string {
  if (v == null) return "var(--muted-foreground)"
  return v >= 0 ? "var(--success)" : "var(--danger)"
}
