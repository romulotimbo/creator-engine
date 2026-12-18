import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import {
  CampanhaNotFoundError,
  GastoAcumuladoInvalidoError,
  SnapshotDoDiaExistenteError,
  registrarSemAlteracao,
} from "@/lib/afiliados/snapshot"
import { listarSnapshotsGasto } from "@/lib/afiliados/snapshot-lista"

type Params = { params: Promise<{ id: string }> }

/**
 * "Sem alteração" (Saúde dos dados do Painel): grava o snapshot de hoje com o
 * mesmo acumulado e zero de entrega. 409 se já houver leitura do dia.
 */
export async function POST(_req: Request, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id: campanhaId } = await params

  try {
    const result = await registrarSemAlteracao(db, campanhaId)
    const { gastoTotalCampanha } = await listarSnapshotsGasto(db, campanhaId)
    return NextResponse.json(
      {
        ok: true,
        snapshotId: result.snapshotId,
        dataSnapshot: result.dataSnapshot.toISOString().slice(0, 10),
        gastoAcumulado: result.gastoAcumulado,
        gastoTotalCampanha,
      },
      { status: 201 },
    )
  } catch (e: unknown) {
    if (e instanceof CampanhaNotFoundError) return NextResponse.json({ error: e.message }, { status: 404 })
    if (e instanceof SnapshotDoDiaExistenteError) return NextResponse.json({ error: e.message }, { status: 409 })
    if (e instanceof GastoAcumuladoInvalidoError) return NextResponse.json({ error: e.message }, { status: 422 })
    const err = e as { message?: string }
    return NextResponse.json({ error: err.message ?? "Erro ao registrar sem alteração" }, { status: 400 })
  }
}
