import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { LIMIAR_DEFAULTS, LIMIAR_DESCRICOES, LIMIAR_SCHEMAS, type LimiarKey } from "@/lib/afiliados/limiares"

/**
 * Limiares globais (afiliados-limiares) editáveis em Configuração. Só chaves
 * documentadas em LIMIAR_SCHEMAS são aceitas, validadas pelo mesmo Zod da leitura.
 * Override por produto continua em ProdutoAfiliado.limiaresOverride.
 */
export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const globais = await db.limiarGlobal.findMany()
  const porChave = new Map(globais.map((g) => [g.chave, g]))
  return NextResponse.json(
    (Object.keys(LIMIAR_SCHEMAS) as LimiarKey[]).map((chave) => ({
      chave,
      descricao: LIMIAR_DESCRICOES[chave],
      padrao: LIMIAR_DEFAULTS[chave],
      valor: porChave.get(chave)?.valor ?? null,
    })),
  )
}

const putSchema = z.object({
  chave: z.string(),
  // null = volta ao padrão documentado
  valor: z.unknown(),
})

export async function PUT(req: Request) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const body = putSchema.safeParse(await req.json())
  if (!body.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 422 })
  const { chave, valor } = body.data
  if (!(chave in LIMIAR_SCHEMAS)) return NextResponse.json({ error: "Limiar desconhecido" }, { status: 422 })

  if (valor === null) {
    await db.limiarGlobal.deleteMany({ where: { chave } })
    return NextResponse.json({ chave, valor: null })
  }

  const parsed = LIMIAR_SCHEMAS[chave as LimiarKey].safeParse(valor)
  if (!parsed.success) {
    return NextResponse.json({ error: `Valor inválido para ${chave}: ${parsed.error.errors[0]?.message ?? ""}` }, { status: 422 })
  }
  const descricao = LIMIAR_DESCRICOES[chave as LimiarKey]
  await db.limiarGlobal.upsert({
    where: { chave },
    create: { chave, valor: parsed.data as Prisma.InputJsonValue, descricao },
    update: { valor: parsed.data as Prisma.InputJsonValue },
  })
  return NextResponse.json({ chave, valor: parsed.data })
}
