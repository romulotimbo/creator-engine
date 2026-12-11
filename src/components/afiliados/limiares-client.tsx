"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { apiUrl } from "@/lib/api-url"
import { Button, Input, Surface, FormError } from "@/components/ui/primitives"

export type LimiarLinha = { chave: string; descricao: string; padrao: unknown; valor: unknown }

const fmt = (v: unknown) => (v == null ? "" : JSON.stringify(v))

/** Edita LimiarGlobal. Valor em JSON (número, [min, max] ou objeto) — validado no servidor. */
export function LimiaresClient({ linhas }: { linhas: LimiarLinha[] }) {
  const router = useRouter()
  const [rascunho, setRascunho] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function salvar(chave: string, valor: unknown) {
    setSaving(chave)
    setError(null)
    try {
      const res = await fetch(apiUrl("/api/afiliados/limiares"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chave, valor }),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Falha")
      setRascunho((r) => ({ ...r, [chave]: "" }))
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha")
    } finally {
      setSaving(null)
    }
  }

  function submeter(chave: string) {
    const raw = (rascunho[chave] ?? "").trim()
    try {
      salvar(chave, JSON.parse(raw))
    } catch {
      setError(`${chave}: use JSON — ex.: 0.8, 48 ou [5, 10]`)
    }
  }

  return (
    <Surface className="ce-data-table">
      {error && <FormError>{error}</FormError>}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ color: "var(--muted-foreground)", fontSize: 11, textAlign: "left" }}>
            <th style={{ padding: 8 }}>Limiar</th>
            <th style={{ padding: 8 }}>Padrão</th>
            <th style={{ padding: 8 }}>Vigente</th>
            <th style={{ padding: 8 }}>Alterar</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.chave} style={{ borderTop: "1px solid var(--border)", verticalAlign: "top" }}>
              <td style={{ padding: 8 }}>
                <code style={{ fontSize: 12 }}>{l.chave}</code>
                <p style={{ fontSize: 12, color: "var(--muted-foreground)", marginTop: 2 }}>{l.descricao}</p>
              </td>
              <td style={{ padding: 8 }}>
                <code style={{ fontSize: 12 }}>{fmt(l.padrao)}</code>
              </td>
              <td style={{ padding: 8 }}>
                <code style={{ fontSize: 12, fontWeight: l.valor != null ? 700 : 400 }}>{l.valor != null ? fmt(l.valor) : "padrão"}</code>
              </td>
              <td style={{ padding: 8 }}>
                <div style={{ display: "flex", gap: 6 }}>
                  <Input
                    style={{ width: 120 }}
                    value={rascunho[l.chave] ?? ""}
                    onChange={(e) => setRascunho((r) => ({ ...r, [l.chave]: e.target.value }))}
                    placeholder={fmt(l.valor ?? l.padrao)}
                  />
                  <Button variant="ghost" disabled={saving === l.chave || !(rascunho[l.chave] ?? "").trim()} onClick={() => submeter(l.chave)}>
                    Salvar
                  </Button>
                  {l.valor != null && (
                    <Button variant="ghost" disabled={saving === l.chave} onClick={() => salvar(l.chave, null)}>
                      Padrão
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Surface>
  )
}
