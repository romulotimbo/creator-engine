import type { PrismaClient } from "@prisma/client"
import { decimalNum } from "@/lib/afiliados"
import { despertarFilaAdiada } from "./fila"
import { reavaliarCampanhasTestando } from "./regras"
import { faseDaOferta, GRUPOS_FASE, type FaseOferta } from "./oferta-fase"
import { comissaoAprovadaDasVendas } from "./oferta-capsula"

/**
 * Lista única de Ofertas (afiliados-visao-gerencial, F3): cada linha é uma
 * `OfertaDecisao` (com o produto que gerou, se houver) ou um `ProdutoAfiliado`
 * criado fora do Radar. O `id` da linha é o id da OfertaDecisao ou, para o
 * produto órfão, o id do produto — a ficha `/afiliados/ofertas/[id]` resolve
 * os dois.
 */

export const GRUPOS_OFERTA = ["ativas", "novas", "paradas", "todas"] as const
export type GrupoOferta = (typeof GRUPOS_OFERTA)[number]

export const GRUPO_OFERTA_LABELS: Record<GrupoOferta, string> = {
  ativas: "Teste & Escala",
  novas: "Garimpo & Análise",
  paradas: "Pausadas & Encerradas",
  todas: "Todas",
}

export function parseGrupoOferta(v: string | null | undefined): GrupoOferta {
  return (GRUPOS_OFERTA as readonly string[]).includes(v ?? "") ? (v as GrupoOferta) : "ativas"
}

export function faseNoGrupo(fase: FaseOferta, grupo: GrupoOferta): boolean {
  return grupo === "todas" || GRUPOS_FASE[grupo].includes(fase)
}

export type LinhaOferta = {
  id: string
  origem: "radar" | "produto"
  nome: string
  fase: FaseOferta
  ofertaDecisaoId: string | null
  produtoId: string | null
  // Radar
  score: number | null
  comissaoValor: number | null
  cpcMedioEsperado: number | null
  volumeBuscaMensal: number | null
  nextReviewAt: string | null
  plataformas: string[]
  vertical: string | null
  geoPrioritario: string | null
  tendenciaTrafego30d: number | null
  statusTendencia: string | null
  epcRede: number | null
  brandBiddingPermitido: boolean | null
  completudeDados: string | null
  cpaAlvoBreakeven: number | null
  budgetTesteAlocado: number | null
  criadaEm: string
  // Operação
  produtoStatus: string | null
  pausaOrigem: string | null
  campanhasNoAr: number
  campanhasTotal: number
  gastoTotal: number | null
  comissaoAprovada: number | null
  roiReal: number | null
  decisoesPendentes: number
}

function num(v: { toString(): string } | number | null | undefined): number | null {
  return v == null ? null : decimalNum(v)
}

const NO_AR = ["TESTANDO", "ESCALANDO"]

export async function carregarOfertas(client: PrismaClient): Promise<LinhaOferta[]> {
  const produtoSelect = {
    id: true,
    nome: true,
    status: true,
    pausaOrigem: true,
    gastoTotalAcumulado: true,
    receitaConfirmadaAcumulada: true,
    roiReal: true,
    nextReviewAt: true,
    comissaoValor: true,
    plataformaAfil: true,
    cpaAlvoBreakeven: true,
    budgetTesteAlocado: true,
    createdAt: true,
    campanhas: { select: { id: true, status: true, gastoTotalAcumulado: true, receitaConfirmadaAcumulada: true } },
  } as const

  await despertarFilaAdiada(client)
  await reavaliarCampanhasTestando(client)
  const [ofertas, orfaos, itens, vendasAprovadas] = await Promise.all([
    client.ofertaDecisao.findMany({
      select: {
        id: true,
        nome: true,
        statusDecisao: true,
        scoreCalculado: true,
        comissaoValor: true,
        cpcMedioEsperado: true,
        volumeBuscaMensal: true,
        nextReviewAt: true,
        plataformas: true,
        vertical: true,
        geoPrioritario: true,
        tendenciaTrafego30d: true,
        statusTendencia: true,
        epcRede: true,
        brandBiddingPermitido: true,
        completudeDados: true,
        cpaAlvoBreakeven: true,
        budgetTesteAlocado: true,
        createdAt: true,
        produtosGerados: { select: produtoSelect },
      },
    }),
    client.produtoAfiliado.findMany({ where: { ofertaDecisaoId: null }, select: produtoSelect }),
    client.itemFila.findMany({
      where: { status: "ABERTO" },
      select: { tipoAlvo: true, alvoId: true },
    }),
    client.vendaAfiliado.findMany({
      where: { status: "APROVADA", produtoId: { not: null } },
      select: { produtoId: true, status: true, valorComissao: true },
    }),
  ])

  const vendasPorProduto = new Map<string, typeof vendasAprovadas>()
  for (const v of vendasAprovadas) {
    if (!v.produtoId) continue
    const lista = vendasPorProduto.get(v.produtoId) ?? []
    lista.push(v)
    vendasPorProduto.set(v.produtoId, lista)
  }

  const pendentesPorAlvo = new Map<string, number>()
  for (const i of itens) pendentesPorAlvo.set(i.alvoId, (pendentesPorAlvo.get(i.alvoId) ?? 0) + 1)

  type Produto = (typeof orfaos)[number]
  const operacao = (p: Produto | null, ofertaId: string | null) => {
    if (!p) {
      return {
        produtoStatus: null,
        pausaOrigem: null,
        campanhasNoAr: 0,
        campanhasTotal: 0,
        gastoTotal: null,
        comissaoAprovada: null,
        roiReal: null,
        decisoesPendentes: ofertaId ? pendentesPorAlvo.get(ofertaId) ?? 0 : 0,
      }
    }
    // Gasto no rollup da campanha. Comissão da oferta = vendas APROVADA do produto,
    // inclusive as ainda sem campanhaId (não infla o rollup da campanha).
    const gasto = p.campanhas.reduce((acc, c) => acc + (num(c.gastoTotalAcumulado) ?? 0), 0)
    const temRollup = p.campanhas.some((c) => c.gastoTotalAcumulado != null)
    const gastoTotal = temRollup ? gasto : num(p.gastoTotalAcumulado)
    const receita = comissaoAprovadaDasVendas(vendasPorProduto.get(p.id) ?? [])
    return {
      produtoStatus: p.status,
      pausaOrigem: p.pausaOrigem,
      campanhasNoAr: p.campanhas.filter((c) => NO_AR.includes(c.status)).length,
      campanhasTotal: p.campanhas.length,
      gastoTotal,
      comissaoAprovada: receita,
      roiReal: gastoTotal != null && gastoTotal > 0 ? (receita - gastoTotal) / gastoTotal : null,
      decisoesPendentes:
        p.campanhas.reduce((acc, c) => acc + (pendentesPorAlvo.get(c.id) ?? 0), 0) +
        (ofertaId ? pendentesPorAlvo.get(ofertaId) ?? 0 : 0),
    }
  }

  const linhas: LinhaOferta[] = [
    ...ofertas.map((o) => {
      const produto = o.produtosGerados[0] ?? null
      return {
        id: o.id,
        origem: "radar" as const,
        nome: o.nome,
        fase: faseDaOferta({ statusDecisao: o.statusDecisao, produto }),
        ofertaDecisaoId: o.id,
        produtoId: produto?.id ?? null,
        score: o.scoreCalculado,
        comissaoValor: num(o.comissaoValor) ?? num(produto?.comissaoValor),
        cpcMedioEsperado: num(o.cpcMedioEsperado),
        volumeBuscaMensal: o.volumeBuscaMensal,
        nextReviewAt: (o.nextReviewAt ?? produto?.nextReviewAt)?.toISOString() ?? null,
        plataformas: o.plataformas.length ? o.plataformas : produto ? [produto.plataformaAfil] : [],
        vertical: o.vertical,
        geoPrioritario: o.geoPrioritario,
        tendenciaTrafego30d: num(o.tendenciaTrafego30d),
        statusTendencia: o.statusTendencia,
        epcRede: num(o.epcRede),
        brandBiddingPermitido: o.brandBiddingPermitido,
        completudeDados: o.completudeDados,
        cpaAlvoBreakeven: num(produto?.cpaAlvoBreakeven) ?? num(o.cpaAlvoBreakeven),
        budgetTesteAlocado: num(produto?.budgetTesteAlocado) ?? num(o.budgetTesteAlocado),
        criadaEm: o.createdAt.toISOString(),
        ...operacao(produto, o.id),
      }
    }),
    ...orfaos.map((p) => ({
      id: p.id,
      origem: "produto" as const,
      nome: p.nome,
      fase: faseDaOferta({ produto: p }),
      ofertaDecisaoId: null,
      produtoId: p.id,
      score: null,
      comissaoValor: num(p.comissaoValor),
      cpcMedioEsperado: null,
      volumeBuscaMensal: null,
      nextReviewAt: p.nextReviewAt?.toISOString() ?? null,
      plataformas: [p.plataformaAfil],
      vertical: null,
      geoPrioritario: null,
      tendenciaTrafego30d: null,
      statusTendencia: null,
      epcRede: null,
      brandBiddingPermitido: null,
      completudeDados: null,
      cpaAlvoBreakeven: num(p.cpaAlvoBreakeven),
      budgetTesteAlocado: num(p.budgetTesteAlocado),
      criadaEm: p.createdAt.toISOString(),
      ...operacao(p, null),
    })),
  ]

  return linhas
}
