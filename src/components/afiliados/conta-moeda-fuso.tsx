"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { apiUrl } from "@/lib/api-url"
import { Button, Field, Input, Surface, FormError } from "@/components/ui/primitives"

export type ContaMoedaLinha = {
  slug: string
  nome: string
  currencyCode: string | null
  timeZone: string | null
  googleAdsCustomerId: string | null
}

export function ContaMoedaFuso({ contas }: { contas: ContaMoedaLinha[] }) {
  const router = useRouter()
  const [saving, setSaving] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [rascunho, setRascunho] = useState<Record<string, { currencyCode: string; timeZone: string }>>({})

  function valor(c: ContaMoedaLinha) {
    return rascunho[c.slug] ?? { currencyCode: c.currencyCode ?? "", timeZone: c.timeZone ?? "" }
  }

  async function salvar(c: ContaMoedaLinha) {
    const v = valor(c)
    setSaving(c.slug)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/${c.slug}`), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currencyCode: v.currencyCode.trim() || null,
          timeZone: v.timeZone.trim() || null,
        }),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Falha ao salvar")
      router.refresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Falha ao salvar")
    } finally {
      setSaving(null)
    }
  }

  if (contas.length === 0) return null

  return (
    <div style={{ marginBottom: "var(--space-lg)" }}>
      <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, marginBottom: "var(--space-xs)" }}>Moeda e fuso das contas Ads</h2>
      <p style={{ fontSize: 12, color: "var(--muted-foreground)", marginBottom: "var(--space-sm)" }}>
        A ingestão AdLoop preenche estes campos. Corrija aqui se a conta estiver em BRL ou noutro fuso.
      </p>
      {error && <FormError>{error}</FormError>}
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
        {contas.map((c) => {
          const v = valor(c)
          return (
            <Surface key={c.slug} style={{ padding: "var(--space-md)" }}>
              <p style={{ fontWeight: 600, marginBottom: 8 }}>{c.nome}</p>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 12, alignItems: "end" }}>
                <Field label="Moeda">
                  <Input
                    value={v.currencyCode}
                    onChange={(e) => setRascunho((r) => ({ ...r, [c.slug]: { ...v, currencyCode: e.target.value } }))}
                    placeholder="USD"
                  />
                </Field>
                <Field label="Fuso">
                  <Input
                    value={v.timeZone}
                    onChange={(e) => setRascunho((r) => ({ ...r, [c.slug]: { ...v, timeZone: e.target.value } }))}
                    placeholder="America/Sao_Paulo"
                  />
                </Field>
                <Button type="button" disabled={saving === c.slug} onClick={() => void salvar(c)}>
                  {saving === c.slug ? "…" : "Salvar"}
                </Button>
              </div>
            </Surface>
          )
        })}
      </div>
    </div>
  )
}
