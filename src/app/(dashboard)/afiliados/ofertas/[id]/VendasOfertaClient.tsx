"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { apiUrl } from "@/lib/api-url"
import { STATUS_VENDA_LABELS } from "@/lib/afiliados"
import { Badge, Select, Surface } from "@/components/ui/primitives"
import { usd, dataPainel } from "@/components/afiliados/painel-format"

type CampanhaOpt = { id: string; nome: string }
type VendaLinha = {
  id: string
  data: string
  status: string
  campanhaId: string | null
  valorVenda: number
  valorComissao: number
}

export default function VendasOfertaClient({
  vendas,
  campanhas,
}: {
  vendas: VendaLinha[]
  campanhas: CampanhaOpt[]
}) {
  const router = useRouter()
  const nomeCampanha = new Map(campanhas.map((c) => [c.id, c.nome]))
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function atribuir(vendaId: string, campanhaId: string) {
    if (!campanhaId) return
    setPendingId(vendaId)
    setErro(null)
    try {
      const res = await fetch(apiUrl(`/api/vendas-afiliados/${vendaId}`), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campanhaId }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof body.error === "string" ? body.error : "Falha ao vincular")
      router.refresh()
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : "Falha ao vincular")
    } finally {
      setPendingId(null)
    }
  }

  return (
    <Surface className="ce-ofertas-scroll">
      {erro && (
        <p style={{ color: "var(--danger)", fontSize: 13, margin: "0 0 8px" }}>{erro}</p>
      )}
      <table className="ce-ofertas-table" data-estatica="true">
        <thead>
          <tr>
            <th scope="col">Data</th>
            <th scope="col">Status</th>
            <th scope="col">Campanha</th>
            <th scope="col" data-num="true">Venda</th>
            <th scope="col" data-num="true">Comissão</th>
          </tr>
        </thead>
        <tbody>
          {vendas.map((v) => (
            <tr key={v.id}>
              <td data-num="true" style={{ textAlign: "left" }}>{dataPainel(v.data)}</td>
              <td>{STATUS_VENDA_LABELS[v.status]}</td>
              <td>
                {v.campanhaId ? (
                  nomeCampanha.get(v.campanhaId) ?? v.campanhaId
                ) : (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <Badge variant="warning">sem campanha</Badge>
                    <Select
                      defaultValue=""
                      disabled={pendingId === v.id || campanhas.length === 0}
                      onChange={(e) => atribuir(v.id, e.target.value)}
                      aria-label="Vincular campanha"
                      style={{ fontSize: 12, padding: "2px 6px", minWidth: 180 }}
                    >
                      <option value="">Vincular…</option>
                      {campanhas.map((c) => (
                        <option key={c.id} value={c.id}>{c.nome}</option>
                      ))}
                    </Select>
                  </span>
                )}
              </td>
              <td data-num="true">{usd(v.valorVenda)}</td>
              <td data-num="true">{usd(v.valorComissao)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Surface>
  )
}
