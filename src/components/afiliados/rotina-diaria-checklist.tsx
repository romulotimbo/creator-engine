"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { apiUrl } from "@/lib/api-url"

type Passo = { id: string; titulo: string; ordem: number }

export function RotinaDiariaChecklist({
  sopId,
  passos,
  execucaoId,
  passosConcluidos,
}: {
  sopId: string
  passos: Passo[]
  execucaoId: string | null
  passosConcluidos: string[]
}) {
  const router = useRouter()
  const [feitos, setFeitos] = useState<string[]>(passosConcluidos)
  const [execId, setExecId] = useState(execucaoId)
  const [saving, setSaving] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function persistir(proximos: string[]) {
    setSaving(true)
    setErro(null)
    try {
      const concluida = passos.length > 0 && passos.every((p) => proximos.includes(p.id))
      const res = await fetch(apiUrl(`/api/sops/${sopId}/executar`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          execucaoId: execId,
          passosConcluidos: proximos,
          concluida,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof body.error === "string" ? body.error : "Falha ao salvar a rotina")
      if (typeof body.id === "string") setExecId(body.id)
      setFeitos(proximos)
      router.refresh()
    } catch (err: unknown) {
      setErro(err instanceof Error ? err.message : "Falha ao salvar a rotina")
    } finally {
      setSaving(false)
    }
  }

  function toggle(id: string) {
    const proximos = feitos.includes(id) ? feitos.filter((x) => x !== id) : [...feitos, id]
    void persistir(proximos)
  }

  if (passos.length === 0) {
    return <p className="ce-painel-nota">A rotina diária ainda não tem passos.</p>
  }

  return (
    <div>
      {erro && <p className="ce-painel-acao-erro">{erro}</p>}
      <ul className="ce-painel-rotina-passos">
        {passos.map((p) => (
          <li key={p.id}>
            <label>
              <input
                type="checkbox"
                checked={feitos.includes(p.id)}
                disabled={saving}
                onChange={() => toggle(p.id)}
              />
              <span>{p.titulo}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}
