"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { urlCampanha, urlOferta } from "@/lib/afiliados/urls"

/** Trilho "Campanhas › nome" e seletor entre as campanhas da oferta. */
export function CampanhaTrilho({
  ofertaId,
  campanhaId,
  nome,
  campanhas,
}: {
  ofertaId: string
  campanhaId: string
  nome: string
  campanhas: Array<{ id: string; nome: string; status: string }>
}) {
  const router = useRouter()
  return (
    <div className="ce-campanha-trilho">
      <nav aria-label="Trilho">
        <ol>
          <li>
            <Link href={urlOferta(ofertaId, "campanhas")} className="ce-link-accent">
              Campanhas
            </Link>
          </li>
          <li aria-current="page" className="ce-campanha-trilho-titulo">
            {nome}
          </li>
        </ol>
      </nav>
      {campanhas.length > 1 && (
        <label className="ce-campanha-seletor">
          <span>Campanha</span>
          <select
            className="ce-input"
            value={campanhaId}
            onChange={(e) => router.push(urlCampanha({ campanhaId: e.target.value, ofertaId }))}
          >
            {campanhas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome} · {c.status}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}
