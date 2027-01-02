import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { despertarFilaAdiada } from "@/lib/afiliados/fila"
import { reavaliarCampanhasTestando } from "@/lib/afiliados/regras"

const PRIORIDADE_ORDEM: Record<string, number> = { ALTA: 0, MEDIA: 1, BAIXA: 2 }

/** Lista a fila ativa (ABERTO, depois de despertar adiamentos vencidos), ordenada por prioridade. */
export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  await despertarFilaAdiada(db)
  await reavaliarCampanhasTestando(db)
  const itens = await db.itemFila.findMany({
    where: { status: "ABERTO" },
    orderBy: { createdAt: "desc" },
  })
  itens.sort((a, b) => PRIORIDADE_ORDEM[a.prioridade] - PRIORIDADE_ORDEM[b.prioridade])

  return NextResponse.json(itens)
}
