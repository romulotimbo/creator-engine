import { cache } from "react"
import { notFound } from "next/navigation"
import { db } from "@/lib/db"
import { decimalNum } from "@/lib/afiliados"
import { despertarFilaAdiada } from "@/lib/afiliados/fila"
import { reavaliarCampanhasTestando } from "@/lib/afiliados/regras"
import { faseDaOferta } from "@/lib/afiliados/oferta-fase"
import { comissaoAprovadaDasVendas, totaisOferta, type CampanhaNumeros } from "@/lib/afiliados/oferta-capsula"

const produtoInclude = {
  campanhas: {
    include: { contaTrafego: { select: { nome: true, slug: true } } },
    orderBy: { createdAt: "desc" as const },
  },
  statusLogs: { orderBy: { data: "desc" as const } },
}

const n = (v: { toString(): string } | number | null | undefined) => (v == null ? null : decimalNum(v))

/**
 * Id canônico da oferta para um `[id]` da URL: a própria `OfertaDecisao`, o
 * produto sem Radar, ou — se o `[id]` é um produto que tem oferta — a oferta dele.
 * null quando nada existe.
 */
export const resolverOfertaId = cache(async (id: string): Promise<string | null> => {
  const oferta = await db.ofertaDecisao.findUnique({ where: { id }, select: { id: true } })
  if (oferta) return oferta.id
  const produto = await db.produtoAfiliado.findUnique({ where: { id }, select: { id: true, ofertaDecisaoId: true } })
  return produto ? (produto.ofertaDecisaoId ?? produto.id) : null
})

/**
 * Dados da cápsula da oferta, compartilhados pelo layout e pelas páginas dela
 * numa mesma requisição (`React.cache`). O `id` é a `OfertaDecisao` ou, para
 * produto sem Radar, o `ProdutoAfiliado`.
 */
export const carregarCapsulaOferta = cache(async (id: string) => {
  const oferta = await db.ofertaDecisao.findUnique({
    where: { id },
    include: {
      network: { select: { nome: true, prazoPagamentoDias: true } },
      decisoes: { orderBy: { createdAt: "desc" } },
      produtosGerados: { include: produtoInclude, take: 1 },
    },
  })
  const produto =
    oferta?.produtosGerados[0] ??
    (oferta ? null : await db.produtoAfiliado.findFirst({ where: { id, ofertaDecisaoId: null }, include: produtoInclude }))
  if (!oferta && !produto) notFound()

  const campanhas = produto?.campanhas ?? []
  const campanhaIds = campanhas.map((c) => c.id)
  const alvoIds = [...campanhaIds, ...(oferta ? [oferta.id] : [])]

  await despertarFilaAdiada(db)
  await reavaliarCampanhasTestando(db)
  const [itensFila, vendasCount, vendasAprovadas] = await Promise.all([
    db.itemFila.findMany({ where: { alvoId: { in: alvoIds } }, orderBy: { createdAt: "desc" } }),
    produto
      ? db.vendaAfiliado.count({ where: { OR: [{ produtoId: produto.id }, { campanhaId: { in: campanhaIds } }] } })
      : Promise.resolve(0),
    produto
      ? db.vendaAfiliado.findMany({
          where: { produtoId: produto.id, status: "APROVADA" },
          select: { status: true, valorComissao: true },
        })
      : Promise.resolve([]),
  ])

  const numerosCampanhas: CampanhaNumeros[] = campanhas.map((c) => ({
    id: c.id,
    gasto: n(c.gastoTotalAcumulado),
    comissao: n(c.receitaConfirmadaAcumulada),
    roi: n(c.roiReal),
  }))

  return {
    /** Id canônico da oferta na URL. */
    ofertaId: oferta?.id ?? produto!.id,
    oferta,
    produto,
    nome: oferta?.nome ?? produto!.nome,
    fase: faseDaOferta({ statusDecisao: oferta?.statusDecisao, produto }),
    campanhas,
    numerosCampanhas,
    totais: totaisOferta(numerosCampanhas, comissaoAprovadaDasVendas(vendasAprovadas)),
    itensFila,
    abertos: itensFila.filter((i) => i.status === "ABERTO"),
    vendasCount,
  }
})

export type CapsulaOferta = Awaited<ReturnType<typeof carregarCapsulaOferta>>
