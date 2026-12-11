import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { z } from "zod"

type Params = { params: Promise<{ id: string }> }

const schema = z.object({
  /** Continua uma execução existente (salvar progresso) em vez de criar outra. */
  execucaoId: z.string().optional().nullable(),
  personaUsada: z.string().optional().nullable(),
  // Alvo afiliados (afiliados-visao-gerencial): referências soltas, sem FK.
  ofertaDecisaoId: z.string().optional().nullable(),
  produtoId: z.string().optional().nullable(),
  campanhaId: z.string().optional().nullable(),
  passosConcluidos: z.array(z.string()).default([]),
  observacoes: z.record(z.string(), z.string()).optional().nullable(),
  concluida: z.boolean().default(false),
})

// Registra (ou atualiza) uma execução do SOP (modo guiado) com os passos marcados (RF-CE03)
export async function POST(req: Request, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const { id } = await params
    const d = schema.parse(await req.json())
    const sop = await db.sop.findUnique({ where: { id }, select: { versao: true } })
    if (!sop) return NextResponse.json({ error: "SOP não encontrado" }, { status: 404 })

    const comum = {
      passosConcluidos: d.passosConcluidos,
      observacoes: d.observacoes ?? undefined,
      status: d.concluida ? "concluida" : "em_andamento",
      concluidaEm: d.concluida ? new Date() : null,
    }

    if (d.execucaoId) {
      const existente = await db.execucaoSop.findUnique({ where: { id: d.execucaoId } })
      if (!existente || existente.sopId !== id) {
        return NextResponse.json({ error: "Execução não encontrada" }, { status: 404 })
      }
      const atualizada = await db.execucaoSop.update({ where: { id: d.execucaoId }, data: comum })
      return NextResponse.json(atualizada)
    }

    const execucao = await db.execucaoSop.create({
      data: {
        sopId: id,
        personaUsada: d.personaUsada || null,
        ofertaDecisaoId: d.ofertaDecisaoId || null,
        produtoId: d.produtoId || null,
        campanhaId: d.campanhaId || null,
        // A execução guarda a versão seguida: o histórico continua fazendo sentido se o SOP mudar.
        versaoSop: sop.versao,
        ...comum,
      },
    })
    return NextResponse.json(execucao, { status: 201 })
  } catch (e: any) {
    if (e.name === "ZodError") return NextResponse.json({ error: e.errors[0]?.message || "Dados inválidos" }, { status: 422 })
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
}
