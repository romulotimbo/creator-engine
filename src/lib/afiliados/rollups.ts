import type { PrismaClient } from "@prisma/client"
import { decimalNum } from "@/lib/afiliados"

export type RollupInputSnapshot = {
  gasto: number | { toString(): string } | null
  receitaConfirmada: number | { toString(): string } | null
  conversoes: number | { toString(): string } | null
  dataSnapshot: Date | string
}

export type CampanhaComSnapshots = {
  snapshots: RollupInputSnapshot[]
}

export type ProdutoRollups = {
  gastoTotalAcumulado: number | null
  receitaConfirmadaAcumulada: number | null
  roiReal: number | null
  cpaReal: number | null
  dataUltimaAtualizacaoDados: Date | null
  percentualBudgetConsumido: number | null
}

function num(v: number | { toString(): string } | null | undefined): number {
  if (v == null) return 0
  return decimalNum(v)
}

function latestSnapshot(snapshots: RollupInputSnapshot[]): RollupInputSnapshot | null {
  if (!snapshots.length) return null
  return [...snapshots].sort((a, b) => {
    const da = new Date(a.dataSnapshot).getTime()
    const db = new Date(b.dataSnapshot).getTime()
    return db - da
  })[0]
}

/**
 * Rollups do produto. Gasto = soma de `gasto` de todos os snapshots de cada
 * campanha (o gasto total da campanha): `gasto` é sempre o gasto do período —
 * diário na ingestão, delta desde a leitura anterior no manual/CSV (o acumulado
 * informado fica em `gastoAcumulado`). Receita e conversões continuam vindo do
 * snapshot mais recente (acumulados reportados pelo Ads, só referência).
 */
export function computeProdutoRollups(
  campanhas: CampanhaComSnapshots[],
  budgetTesteAlocado?: number | { toString(): string } | null,
): ProdutoRollups {
  if (!campanhas.length) {
    return {
      gastoTotalAcumulado: null,
      receitaConfirmadaAcumulada: null,
      roiReal: null,
      cpaReal: null,
      dataUltimaAtualizacaoDados: null,
      percentualBudgetConsumido: null,
    }
  }

  const latests = campanhas.map((c) => latestSnapshot(c.snapshots)).filter(Boolean) as RollupInputSnapshot[]
  if (!latests.length) {
    return {
      gastoTotalAcumulado: null,
      receitaConfirmadaAcumulada: null,
      roiReal: null,
      cpaReal: null,
      dataUltimaAtualizacaoDados: null,
      percentualBudgetConsumido: null,
    }
  }

  const gasto = campanhas.reduce(
    (acc, c) => acc + c.snapshots.reduce((soma, s) => soma + num(s.gasto), 0),
    0,
  )
  const receita = latests.reduce((acc, s) => acc + num(s.receitaConfirmada), 0)
  const conversoes = latests.reduce((acc, s) => acc + num(s.conversoes), 0)
  const dates = latests.map((s) => new Date(s.dataSnapshot))
  const maxDate = new Date(Math.max(...dates.map((d) => d.getTime())))

  const budget = budgetTesteAlocado != null ? num(budgetTesteAlocado) : 0

  return {
    gastoTotalAcumulado: gasto,
    receitaConfirmadaAcumulada: receita,
    roiReal: gasto > 0 ? (receita - gasto) / gasto : null,
    cpaReal: conversoes > 0 ? gasto / conversoes : null,
    dataUltimaAtualizacaoDados: maxDate,
    percentualBudgetConsumido: budget > 0 ? gasto / budget : null,
  }
}

/**
 * “Orçamento estourado sem decisão”: teste no ar, gasto > budget,
 * produto ATIVO e keep/kill de teto ainda não resolvido na fila.
 * Não lê `statusOperacional` (deprecated).
 */
export function alertaOrcamentoEstourado(input: {
  gasto: number | { toString(): string } | null | undefined
  budget: number | { toString(): string } | null | undefined
  produtoStatus: string | null | undefined
  temCampanhaTestando: boolean
  tetoJaDecidido?: boolean
}): boolean {
  if (input.produtoStatus !== "ATIVO") return false
  if (!input.temCampanhaTestando) return false
  if (input.tetoJaDecidido) return false
  const gasto = num(input.gasto)
  const budget = input.budget != null ? num(input.budget) : 0
  return budget > 0 && gasto > budget
}

export type CampanhaRollups = {
  gastoTotalAcumulado: number | null
  receitaConfirmadaAcumulada: number | null
  roiReal: number | null
  cpaReal: number | null
}

/**
 * Rollup próprio da Campanha. `gasto` é a SOMA de todos os snapshots da
 * campanha: cada `gasto` é o gasto do período terminado em `dataSnapshot`
 * (diário na ingestão automática; delta desde a leitura anterior na entrada
 * manual/CSV, derivado em `gasto-acumulado.ts`). A soma é, portanto, o último
 * acumulado informado — e continua certa se a campanha misturar as duas vias.
 *
 * `receita` é a soma de comissões de vendas confirmadas atribuídas a esta
 * campanha — VendaAfiliado é a fonte de verdade de ROI, não
 * CampanhaSnapshot.receitaConfirmada (que permanece só auditoria/referência
 * do Ads).
 */
export function computeCampanhaRollups(
  snapshots: RollupInputSnapshot[],
  vendasAprovadas: Array<{ valorComissao: number | { toString(): string } }>,
): CampanhaRollups {
  if (!snapshots.length) {
    return { gastoTotalAcumulado: null, receitaConfirmadaAcumulada: null, roiReal: null, cpaReal: null }
  }

  const gasto = snapshots.reduce((acc, s) => acc + num(s.gasto), 0)
  const receita = vendasAprovadas.reduce((acc, v) => acc + num(v.valorComissao), 0)
  const numVendas = vendasAprovadas.length

  return {
    gastoTotalAcumulado: gasto,
    receitaConfirmadaAcumulada: receita,
    roiReal: gasto > 0 ? (receita - gasto) / gasto : null,
    cpaReal: numVendas > 0 ? gasto / numVendas : null,
  }
}

export async function recomputeCampanhaRollups(
  client: PrismaClient,
  campanhaId: string,
): Promise<CampanhaRollups> {
  const [campanha, vendasAprovadas] = await Promise.all([
    client.campanha.findUnique({
      where: { id: campanhaId },
      select: {
        snapshots: { select: { gasto: true, receitaConfirmada: true, conversoes: true, dataSnapshot: true } },
      },
    }),
    client.vendaAfiliado.findMany({
      where: { campanhaId, status: "APROVADA" },
      select: { valorComissao: true },
    }),
  ])

  const rollups = computeCampanhaRollups(campanha?.snapshots ?? [], vendasAprovadas)

  await client.campanha.update({
    where: { id: campanhaId },
    data: {
      gastoTotalAcumulado: rollups.gastoTotalAcumulado,
      receitaConfirmadaAcumulada: rollups.receitaConfirmadaAcumulada,
      roiReal: rollups.roiReal,
      cpaReal: rollups.cpaReal,
    },
  })

  return rollups
}

export async function recomputeProdutoRollups(
  client: PrismaClient,
  produtoId: string,
): Promise<ProdutoRollups> {
  const [campanhas, produto] = await Promise.all([
    client.campanha.findMany({
      where: { produtoId },
      select: {
        snapshots: {
          select: { gasto: true, receitaConfirmada: true, conversoes: true, dataSnapshot: true },
        },
      },
    }),
    client.produtoAfiliado.findUnique({
      where: { id: produtoId },
      select: { budgetTesteAlocado: true },
    }),
  ])

  const rollups = computeProdutoRollups(campanhas, produto?.budgetTesteAlocado ?? null)

  await client.produtoAfiliado.update({
    where: { id: produtoId },
    data: {
      gastoTotalAcumulado: rollups.gastoTotalAcumulado,
      receitaConfirmadaAcumulada: rollups.receitaConfirmadaAcumulada,
      roiReal: rollups.roiReal,
      cpaReal: rollups.cpaReal,
      dataUltimaAtualizacaoDados: rollups.dataUltimaAtualizacaoDados,
    },
  })

  return rollups
}
