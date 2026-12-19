"use client"

export default function AfiliadosPainelError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="ce-painel-erro">
      <h1 className="font-display">Não foi possível carregar o Painel</h1>
      <p>{error.message || "Falha ao carregar os números. Tente de novo."}</p>
      <button type="button" className="ce-btn ce-btn-primary" onClick={() => reset()}>
        Tentar de novo
      </button>
    </div>
  )
}
