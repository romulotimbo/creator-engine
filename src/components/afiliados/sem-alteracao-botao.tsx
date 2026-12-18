"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { apiUrl } from "@/lib/api-url"

/**
 * "Sem alteração" na Saúde dos dados do Painel: registra a leitura de hoje
 * repetindo o acumulado, com gasto/impressões/cliques do dia = 0.
 */
export function SemAlteracaoBotao({ campanhaId, nome }: { campanhaId: string; nome: string }) {
  const router = useRouter()
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function registrar() {
    const ok = window.confirm(
      `Registrar hoje sem alteração para "${nome}"?\n\nO gasto acumulado fica igual ao da última leitura, e o dia de hoje fica com gasto, impressões e cliques = 0.`,
    )
    if (!ok) return
    setEnviando(true)
    setErro(null)
    try {
      const res = await fetch(apiUrl(`/api/afiliados/campanhas/${campanhaId}/snapshots/sem-alteracao`), { method: "POST" })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        setErro(body.error ?? "Não foi possível registrar.")
        return
      }
      router.refresh()
    } catch {
      setErro("Falha de rede ao registrar.")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className="ce-btn ce-btn-ghost ce-painel-acao-mini"
        onClick={registrar}
        disabled={enviando}
        title="Conferi no Google Ads e nada mudou desde a última leitura"
      >
        {enviando ? "Registrando…" : "Sem alteração"}
      </button>
      {erro && (
        <span className="ce-painel-acao-erro" role="alert">
          {erro}
        </span>
      )}
    </>
  )
}
