"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { apiUrl } from "@/lib/api-url"
import { STATUS_DECISAO_LABELS } from "@/lib/afiliados"
import { Button, Input, Select, FormError } from "@/components/ui/primitives"

/**
 * Mudança de fase antes da conversão (Garimpo → Análise → Aprovada, ou
 * Pausar/Descartar), gravando DecisionLogOferta pela rota do Radar. Depois da
 * conversão (EM_EXECUCAO) a fase vem das campanhas — este controle some.
 * Nunca bloqueado por SOP: o SOP da nova fase aparece recomendado na aba SOPs.
 */
const DESTINOS = ["GARIMPO", "ANALISE", "APROVADO_TESTE", "PAUSADO", "DESCARTADO"] as const

export default function MudarFaseOferta({ ofertaId, statusAtual }: { ofertaId: string; statusAtual: string }) {
  const router = useRouter()
  const [destino, setDestino] = useState("")
  const [justificativa, setJustificativa] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function salvar() {
    if (!destino) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/radar/${ofertaId}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ statusDecisao: destino, justificativaDecisao: justificativa || undefined }),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof b.error === "string" ? b.error : "Falha")
      setDestino("")
      setJustificativa("")
      router.push(`/afiliados/ofertas/${ofertaId}?aba=sops`)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <Select value={destino} onChange={(e) => setDestino(e.target.value)} style={{ width: "auto" }} aria-label="Mover para a fase">
        <option value="">Mover para…</option>
        {DESTINOS.filter((d) => d !== statusAtual).map((d) => (
          <option key={d} value={d}>
            {STATUS_DECISAO_LABELS[d]}
          </option>
        ))}
      </Select>
      {destino && (
        <>
          <Input
            style={{ width: 260 }}
            value={justificativa}
            onChange={(e) => setJustificativa(e.target.value)}
            placeholder="justificativa (vai para o histórico)"
          />
          <Button onClick={salvar} disabled={saving}>
            {saving ? "Salvando…" : "Confirmar"}
          </Button>
        </>
      )}
      {error && <FormError>{error}</FormError>}
    </div>
  )
}
