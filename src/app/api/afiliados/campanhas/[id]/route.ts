import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { campanhaUpdateSchema, decimalNum } from "@/lib/afiliados"
import { recomputeProdutoRollups } from "@/lib/afiliados/rollups"
import { avaliarRitmoEntrega } from "@/lib/afiliados/regras/mensuracao-escala"
import { gastoDiarioRecente } from "@/lib/afiliados/gasto-acumulado"
import { despertarFilaAdiada } from "@/lib/afiliados/fila"
import { avaliarRegrasCampanha } from "@/lib/afiliados/regras"
import {
  aplicarSincronizacaoProduto,
  ReativacaoBloqueadaError,
  sincronizarProdutoAposExclusao,
  validarMudancaCampanha,
  type DecisaoSincronizacao,
} from "@/lib/afiliados/pausa-produto"

type Params = { params: Promise<{ id: string }> }

function serialize(c: {
  budgetDiarioDefinido: { toString(): string } | null
  budgetTesteAlocado: { toString(): string } | null
  [k: string]: unknown
}) {
  return {
    ...c,
    budgetDiarioDefinido: c.budgetDiarioDefinido != null ? decimalNum(c.budgetDiarioDefinido) : null,
    budgetTesteAlocado: c.budgetTesteAlocado != null ? decimalNum(c.budgetTesteAlocado) : null,
  }
}

export async function GET(_: Request, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  const campanha = await db.campanha.findUnique({
    where: { id },
    include: {
      snapshots: { orderBy: { dataSnapshot: "desc" } },
      contaTrafego: { select: { id: true, slug: true, nome: true } },
      statusLogs: { orderBy: { data: "desc" } },
    },
  })
  if (!campanha) return NextResponse.json({ error: "Campanha não encontrada" }, { status: 404 })

  await despertarFilaAdiada(db)
  await avaliarRegrasCampanha(db, id)
  // ItemFila é referência polimórfica fraca (sem FK) — busca separada por tipoAlvo/alvoId.
  const itensFila = await db.itemFila.findMany({
    where: { tipoAlvo: "CAMPANHA", alvoId: id, status: "ABERTO" },
    orderBy: { createdAt: "desc" },
  })

  // Alerta de ritmo de entrega (ticket 10) — informativo, só relevante em ESCALANDO.
  // Gasto de um dia: ingestão = o dia; leitura manual = delta ÷ dias desde a anterior.
  const gastoDia = gastoDiarioRecente(
    campanha.snapshots.map((s) => ({
      dataSnapshot: s.dataSnapshot,
      gasto: s.gasto != null ? decimalNum(s.gasto) : null,
      gastoAcumulado: s.gastoAcumulado != null ? decimalNum(s.gastoAcumulado) : null,
    })),
  )
  const budgetDiario = campanha.budgetDiarioDefinido != null ? decimalNum(campanha.budgetDiarioDefinido) : null
  const ritmoEntrega =
    campanha.status === "ESCALANDO" && gastoDia != null ? avaliarRitmoEntrega(gastoDia, budgetDiario) : null

  return NextResponse.json({ ...serialize(campanha), itensFila, ritmoEntrega })
}

export async function PATCH(req: Request, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  try {
    const existing = await db.campanha.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: "Campanha não encontrada" }, { status: 404 })

    const body = campanhaUpdateSchema.parse(await req.json())

    // Mão única: ESCALANDO só sai por PAUSADO/ENCERRADO, nunca de volta a TESTANDO.
    if (body.status !== undefined && body.status !== existing.status) {
      if (existing.status === "ESCALANDO" && body.status === "TESTANDO") {
        return NextResponse.json(
          { error: "Campanha ESCALANDO não pode voltar para TESTANDO — só PAUSADO ou ENCERRADO" },
          { status: 422 },
        )
      }
    }

    // Ciclo produto ↔ campanhas: reativar campanha de oferta pausada manualmente é bloqueado;
    // a última campanha saindo do ar pausa o produto (AUTOMATICA).
    let sincronizacao: DecisaoSincronizacao = { acao: "nenhuma" }
    if (body.status !== undefined && body.status !== existing.status) {
      sincronizacao = await validarMudancaCampanha(db, id, body.status)
    }

    const updated = await db.campanha.update({
      where: { id },
      data: {
        ...(body.nomeCampanhaGoogleAds !== undefined ? { nomeCampanhaGoogleAds: body.nomeCampanhaGoogleAds } : {}),
        ...(body.contaTrafegoId !== undefined ? { contaTrafegoId: body.contaTrafegoId || null } : {}),
        ...(body.nomeContaAds !== undefined ? { nomeContaAds: body.nomeContaAds || null } : {}),
        ...(body.geo !== undefined ? { geo: body.geo || null } : {}),
        ...(body.estrategia !== undefined ? { estrategia: body.estrategia ?? null } : {}),
        ...(body.papelConta !== undefined ? { papelConta: body.papelConta } : {}),
        ...(body.dataInicio !== undefined ? { dataInicio: body.dataInicio } : {}),
        ...(body.dataFim !== undefined ? { dataFim: body.dataFim } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.budgetDiarioDefinido !== undefined ? { budgetDiarioDefinido: body.budgetDiarioDefinido } : {}),
        ...(body.budgetTesteAlocado !== undefined ? { budgetTesteAlocado: body.budgetTesteAlocado } : {}),
        ...(body.linkPainelGoogleAds !== undefined ? { linkPainelGoogleAds: body.linkPainelGoogleAds || null } : {}),
        ...(body.moeda !== undefined ? { moeda: body.moeda || null } : {}),
        ...(body.linkBridge !== undefined ? { linkBridge: body.linkBridge || null } : {}),
        ...(body.tipoBridge !== undefined ? { tipoBridge: body.tipoBridge ?? null } : {}),
        ...(body.bridgeObservacoes !== undefined ? { bridgeObservacoes: body.bridgeObservacoes || null } : {}),
        ...(body.motivoEncerramento !== undefined ? { motivoEncerramento: body.motivoEncerramento ?? null } : {}),
        ...(body.observacoes !== undefined ? { observacoes: body.observacoes || null } : {}),
      },
    })

    if (body.status !== undefined && body.status !== existing.status) {
      await db.campanhaStatusLog.create({
        data: {
          campanhaId: id,
          statusAnterior: existing.status,
          statusNovo: body.status,
          motivo: body.motivoEncerramento ?? null,
        },
      })
      await aplicarSincronizacaoProduto(db, existing.produtoId, sincronizacao)
    }

    return NextResponse.json(serialize(updated))
  } catch (e: unknown) {
    const err = e as { name?: string; errors?: { message?: string }[]; message?: string }
    if (err.name === "ZodError") {
      return NextResponse.json({ error: err.errors?.[0]?.message || "Dados inválidos" }, { status: 422 })
    }
    if (e instanceof ReativacaoBloqueadaError) {
      return NextResponse.json({ error: e.message }, { status: 422 })
    }
    return NextResponse.json({ error: err.message ?? "Erro ao atualizar campanha" }, { status: 400 })
  }
}

export async function DELETE(_: Request, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  const existing = await db.campanha.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: "Campanha não encontrada" }, { status: 404 })

  await db.campanha.delete({ where: { id } })
  await recomputeProdutoRollups(db, existing.produtoId)
  await sincronizarProdutoAposExclusao(db, existing.produtoId)
  return NextResponse.json({ ok: true })
}
