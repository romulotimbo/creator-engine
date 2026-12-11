const usdFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 })

export function usd(v: number | null | undefined): string {
  return v == null ? "—" : usdFmt.format(v)
}

export function pct(v: number | null | undefined, digits = 0): string {
  if (v == null) return "—"
  const s = (v * 100).toFixed(digits)
  return `${v > 0 ? "+" : ""}${s}%`
}

export function corRoi(v: number | null | undefined): string {
  if (v == null) return "var(--muted-foreground)"
  return v >= 0 ? "var(--success, #16a34a)" : "var(--destructive)"
}
