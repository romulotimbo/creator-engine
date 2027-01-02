import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { z } from "zod"
import { aplicarSilencioSopCampanha } from "@/lib/afiliados/fila-ciclo"
import { sopParaRegra } from "@/lib/sops/gatilho"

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

async function resolverCampanhaId(input: {
  campanhaId?: string | null
  produtoId?: string | null
  gatilho: string | null
}): Promise<string | null> {
  if (input.campanhaId) return input.campanhaId
  if (!input.produtoId) return null
  const campanhas = await db.campanha.findMany({
    where: { produtoId: input.produtoId },
    select: { id: true },
  })
  if (!campanhas.length) return null
  const itens = await db.itemFila.findMany({
    where: {
      tipoAlvo: "CAMPANHA",
      alvoId: { in: campanhas.map((c) => c.id) },
      status: { in: ["ABERTO", "ADIADO"] },
    },
    select: { alvoId: true, regra: true },
  })
  const casados = itens.filter((i) => sopParaRegra([{ gatilho: input.gatilho }], i.regra))
  const ids = [...new Set(casados.map((i) => i.alvoId))]
  if (ids.length === 1) return ids[0]
  if (campanhas.length === 1) return campanhas[0].id
  return null
}

async function silenciarSeConcluido(opts: {
  concluida: boolean
  sopId: string
  gatilho: string | null
  campanhaId: string | null
}) {
  if (!opts.concluida || !opts.campanhaId) return
  await aplicarSilencioSopCampanha(db, {
    sopId: opts.sopId,
    campanhaId: opts.campanhaId,
    gatilho: opts.gatilho,
  })
}

// Registra (ou atualiza) uma execução do SOP (modo guiado) com os passos marcados (RF-CE03)
export async function POST(req: Request, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const { id } = await params
    const d = schema.parse(await req.json())
    const sop = await db.sop.findUnique({ where: { id }, select: { versao: true, gatilho: true } })
    if (!sop) return NextResponse.json({ error: "SOP não encontrado" }, { status: 404 })

    const campanhaId = await resolverCampanhaId({
      campanhaId: d.campanhaId,
      produtoId: d.produtoId,
      gatilho: sop.gatilho,
    })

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
      const atualizada = await db.execucaoSop.update({
        where: { id: d.execucaoId },
        data: { ...comum, campanhaId: campanhaId ?? existente.campanhaId },
      })
      await silenciarSeConcluido({
        concluida: d.concluida,
        sopId: id,
        gatilho: sop.gatilho,
        campanhaId: atualizada.campanhaId,
      })
      return NextResponse.json(atualizada)
    }

    const execucao = await db.execucaoSop.create({
      data: {
        sopId: id,
        personaUsada: d.personaUsada || null,
        ofertaDecisaoId: d.ofertaDecisaoId || null,
        produtoId: d.produtoId || null,
        campanhaId,
        // A execução guarda a versão seguida: o histórico continua fazendo sentido se o SOP mudar.
        versaoSop: sop.versao,
        ...comum,
      },
    })
    await silenciarSeConcluido({
      concluida: d.concluida,
      sopId: id,
      gatilho: sop.gatilho,
      campanhaId: execucao.campanhaId,
    })
    return NextResponse.json(execucao, { status: 201 })
  } catch (e: any) {
    if (e.name === "ZodError") return NextResponse.json({ error: e.errors[0]?.message || "Dados inválidos" }, { status: 422 })
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
}
