import { db } from "@/lib/db"
import { PageHeader } from "@/components/ui/primitives"
import { AfiliadosMainNav } from "@/components/afiliados/afiliados-main-nav"
import { despertarFilaAdiada } from "@/lib/afiliados/fila"
import { reavaliarCampanhasTestando } from "@/lib/afiliados/regras"
import { urlSopsOferta } from "@/lib/afiliados/urls"
import FilaClient from "./FilaClient"
import { sopParaRegra } from "@/lib/sops/gatilho"

const PRIORIDADE_ORDEM: Record<string, number> = { ALTA: 0, MEDIA: 1, BAIXA: 2 }

export default async function FilaPage() {
  await despertarFilaAdiada(db)
  await reavaliarCampanhasTestando(db)
  const itens = await db.itemFila.findMany({
    where: { status: "ABERTO" },
    orderBy: { createdAt: "desc" },
  })
  itens.sort((a, b) => PRIORIDADE_ORDEM[a.prioridade] - PRIORIDADE_ORDEM[b.prioridade])

  const campanhaIds = itens.filter((i) => i.tipoAlvo === "CAMPANHA").map((i) => i.alvoId)
  const ofertaIds = itens.filter((i) => i.tipoAlvo === "OFERTA").map((i) => i.alvoId)

  const [campanhas, ofertas, sops] = await Promise.all([
    db.campanha.findMany({
      where: { id: { in: campanhaIds } },
      select: { id: true, nomeCampanhaGoogleAds: true, produto: { select: { id: true, nome: true, ofertaDecisaoId: true } } },
    }),
    db.ofertaDecisao.findMany({ where: { id: { in: ofertaIds } }, select: { id: true, nome: true } }),
    db.sop.findMany({ where: { gatilho: { not: null }, status: { not: "DEPRECIADO" } }, select: { titulo: true, gatilho: true } }),
  ])
  // Ficha da oferta: id da OfertaDecisao ou, para produto sem Radar, id do produto.
  const ofertaDoAlvo = new Map<string, string>()
  for (const c of campanhas) ofertaDoAlvo.set(c.id, c.produto.ofertaDecisaoId ?? c.produto.id)
  for (const o of ofertas) ofertaDoAlvo.set(o.id, o.id)

  const labelPorAlvo = new Map<string, string>()
  for (const c of campanhas) labelPorAlvo.set(c.id, `${c.nomeCampanhaGoogleAds} · ${c.produto.nome}`)
  for (const o of ofertas) labelPorAlvo.set(o.id, o.nome)

  return (
    <div>
      <PageHeader
        kicker="Afiliados"
        title="Fila de decisão"
        description={`${itens.length} item(ns) aguardando confirmação`}
      />
      <AfiliadosMainNav />
      <FilaClient
        itens={itens.map((i) => ({
          id: i.id,
          tipoAlvo: i.tipoAlvo,
          alvoId: i.alvoId,
          alvoLabel: labelPorAlvo.get(i.alvoId) || i.alvoId,
          regra: i.regra,
          prioridade: i.prioridade,
          resumo: i.resumo,
          status: i.status,
          evidencia: i.evidencia as Record<string, unknown> | null,
          createdAt: i.createdAt.toISOString(),
          sop: (() => {
            const sop = sopParaRegra(sops, i.regra)
            const oferta = ofertaDoAlvo.get(i.alvoId)
            return sop && oferta
              ? {
                  titulo: sop.titulo,
                  href: urlSopsOferta(oferta, i.tipoAlvo === "CAMPANHA" ? i.alvoId : null),
                }
              : null
          })(),
        }))}
      />
    </div>
  )
}
