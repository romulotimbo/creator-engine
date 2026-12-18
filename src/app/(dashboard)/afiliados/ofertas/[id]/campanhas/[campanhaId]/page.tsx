import { notFound, redirect } from "next/navigation"
import { STATUS_OPERACIONAL_LABELS } from "@/lib/afiliados"
import { carregarFichaCampanha } from "@/lib/afiliados/campanha-ficha"
import { carregarCapsulaOferta } from "@/lib/afiliados/oferta-capsula-loader"
import { urlCampanha } from "@/lib/afiliados/urls"
import { CampanhaFichaClient } from "@/components/afiliados/campanha-ficha-client"
import { CampanhaTrilho } from "./CampanhaTrilho"

export const dynamic = "force-dynamic"

/** Campanha aberta dentro da cápsula da oferta (afiliados-oferta-capsula). */
export default async function CampanhaNaOfertaPage({
  params,
}: {
  params: Promise<{ id: string; campanhaId: string }>
}) {
  const { id, campanhaId } = await params
  const ficha = await carregarFichaCampanha(campanhaId)
  if (!ficha) notFound()
  // Campanha de outra oferta, ou `[id]` de produto que tem oferta: URL canônica.
  if (ficha.ofertaId !== id) redirect(urlCampanha({ campanhaId, ofertaId: ficha.ofertaId }))

  const { campanhas, ofertaId } = await carregarCapsulaOferta(id)

  return (
    <>
      <CampanhaTrilho
        ofertaId={ofertaId}
        campanhaId={campanhaId}
        nome={ficha.payload.nomeCampanhaGoogleAds}
        campanhas={campanhas.map((c) => ({
          id: c.id,
          nome: c.nomeCampanhaGoogleAds,
          status: STATUS_OPERACIONAL_LABELS[c.status] ?? c.status,
        }))}
      />
      <CampanhaFichaClient key={campanhaId} initial={ficha.payload} />
    </>
  )
}
