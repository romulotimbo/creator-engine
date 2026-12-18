import type { PrismaClient } from "@prisma/client"
import { decimalNum } from "@/lib/afiliados"

export type SnapshotGastoFicha = {
  id: string
  dataSnapshot: string
  /** gasto do período (delta) */
  gasto: number | null
  /** acumulado informado; null em linha da ingestão automática */
  gastoAcumulado: number | null
  receitaConfirmada: number | null
  roiReal: number | null
  cpaReal: number | null
  checkoutsCount: number | null
}

type SnapshotRow = {
  id: string
  dataSnapshot: Date
  gasto: { toString(): string } | null
  gastoAcumulado: { toString(): string } | null
  receitaConfirmada: { toString(): string } | null
  roiReal: { toString(): string } | null
  cpaReal: { toString(): string } | null
  checkoutsCount: number | null
}

const n = (v: { toString(): string } | null) => (v != null ? decimalNum(v) : null)

/** Snapshot do banco → linha do histórico de gasto da ficha (mais recente primeiro). */
export function snapshotParaFicha(s: SnapshotRow): SnapshotGastoFicha {
  return {
    id: s.id,
    dataSnapshot: s.dataSnapshot.toISOString().slice(0, 10),
    gasto: n(s.gasto),
    gastoAcumulado: n(s.gastoAcumulado),
    receitaConfirmada: n(s.receitaConfirmada),
    roiReal: n(s.roiReal),
    cpaReal: n(s.cpaReal),
    checkoutsCount: s.checkoutsCount,
  }
}

/** Histórico de gasto da campanha + gasto total (soma dos deltas = último acumulado). */
export async function listarSnapshotsGasto(
  client: PrismaClient,
  campanhaId: string,
): Promise<{ gastoTotalCampanha: number | null; snapshots: SnapshotGastoFicha[] }> {
  const [campanha, rows] = await Promise.all([
    client.campanha.findUnique({ where: { id: campanhaId }, select: { gastoTotalAcumulado: true } }),
    client.campanhaSnapshot.findMany({ where: { campanhaId }, orderBy: { dataSnapshot: "desc" } }),
  ])
  return {
    gastoTotalCampanha: n(campanha?.gastoTotalAcumulado ?? null),
    snapshots: rows.map(snapshotParaFicha),
  }
}
