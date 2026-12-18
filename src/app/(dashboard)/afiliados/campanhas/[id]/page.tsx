import { notFound, redirect } from "next/navigation"
import { db } from "@/lib/db"
import { ofertaIdDoProduto, urlCampanha } from "@/lib/afiliados/urls"

export const dynamic = "force-dynamic"

/**
 * Endereço antigo da ficha da campanha (afiliados-oferta-capsula): a campanha
 * agora abre dentro da cápsula da oferta dela.
 */
export default async function CampanhaEnderecoAntigo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const campanha = await db.campanha.findUnique({
    where: { id },
    select: { id: true, produto: { select: { id: true, ofertaDecisaoId: true } } },
  })
  if (!campanha) notFound()
  redirect(urlCampanha({ campanhaId: campanha.id, ofertaId: ofertaIdDoProduto(campanha.produto) }))
}
