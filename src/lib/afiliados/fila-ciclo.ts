import type { PrismaClient } from "@prisma/client"
import { criarItemFilaComDedup, STATUS_ITEM_FILA_TERMINAIS } from "@/lib/afiliados/fila"
import { sopParaRegra } from "@/lib/sops/gatilho"

type FilaClient = {
  itemFila: PrismaClient["itemFila"]
  campanhaSnapshot?: PrismaClient["campanhaSnapshot"]
  vendaAfiliado?: PrismaClient["vendaAfiliado"]
}

export function instanteLeituraMaisRecente(
  snapshotUpdatedAt: Date | null | undefined,
  vendaUpdatedAt: Date | null | undefined,
): Date | null {
  if (!snapshotUpdatedAt) return vendaUpdatedAt ?? null
  if (!vendaUpdatedAt) return snapshotUpdatedAt
  return snapshotUpdatedAt.getTime() >= vendaUpdatedAt.getTime() ? snapshotUpdatedAt : vendaUpdatedAt
}

export function leituraAvancou(atual: Date | null, gravado: Date | null): boolean {
  if (!atual) return false
  if (!gravado) return true
  return atual.getTime() > gravado.getTime()
}

/** Instante da última escrita de snapshot ou venda da campanha. Refresh e ajuste não entram. */
export async function cursorLeituraCampanha(client: FilaClient, campanhaId: string): Promise<Date | null> {
  const [snapshot, venda] = await Promise.all([
    client.campanhaSnapshot?.findFirst
      ? client.campanhaSnapshot.findFirst({
          where: { campanhaId },
          orderBy: { updatedAt: "desc" },
          select: { updatedAt: true },
        })
      : Promise.resolve(null),
    client.vendaAfiliado?.findFirst
      ? client.vendaAfiliado.findFirst({
          where: { campanhaId },
          orderBy: { updatedAt: "desc" },
          select: { updatedAt: true },
        })
      : Promise.resolve(null),
  ])
  return instanteLeituraMaisRecente(snapshot?.updatedAt ?? null, venda?.updatedAt ?? null)
}

export async function silenciarItemCampanhaComoAdiar(
  client: FilaClient,
  item: { id: string; alvoId: string },
): Promise<void> {
  const cursor = await cursorLeituraCampanha(client, item.alvoId)
  await client.itemFila.update({
    where: { id: item.id },
    data: { status: "ADIADO", leituraCursor: cursor, adiadoAte: null },
  })
}

async function expirarAbertosDaRegra(client: FilaClient, campanhaId: string, regra: string): Promise<void> {
  if (typeof client.itemFila.updateMany !== "function") return
  await client.itemFila.updateMany({
    where: {
      tipoAlvo: "CAMPANHA",
      alvoId: campanhaId,
      regra,
      status: { in: ["ABERTO", "ADIADO"] },
    },
    data: { status: "EXPIRADO", resolvidoEm: new Date() },
  })
}

async function encerrarEpisodioDispensado(client: FilaClient, campanhaId: string, regra: string): Promise<void> {
  if (typeof client.itemFila.findFirst !== "function" || typeof client.itemFila.update !== "function") return
  const dispensado = await client.itemFila.findFirst({
    where: {
      tipoAlvo: "CAMPANHA",
      alvoId: campanhaId,
      regra,
      status: "DISPENSADO",
      episodioEncerradoEm: null,
    },
    orderBy: { resolvidoEm: "desc" },
    select: { id: true, status: true },
  })
  if (!dispensado || dispensado.status !== "DISPENSADO") return
  await client.itemFila.update({
    where: { id: dispensado.id },
    data: { episodioEncerradoEm: new Date() },
  })
}

async function episodioDispensadoAberto(client: FilaClient, campanhaId: string, regra: string): Promise<boolean> {
  if (typeof client.itemFila.findFirst !== "function") return false
  const dispensado = await client.itemFila.findFirst({
    where: {
      tipoAlvo: "CAMPANHA",
      alvoId: campanhaId,
      regra,
      status: "DISPENSADO",
    },
    orderBy: { resolvidoEm: "desc" },
    select: { id: true, status: true, episodioEncerradoEm: true },
  })
  return dispensado?.status === "DISPENSADO" && dispensado.episodioEncerradoEm == null
}

/**
 * Sincroniza o item de uma regra de campanha com a condição atual:
 * falsa → expira ABERTO/ADIADO e encerra episódio dispensado;
 * verdadeira → respeita Adiar até nova leitura e o lock de Dispensar.
 */
export async function sincronizarItemRegraCampanha(
  client: FilaClient,
  input: {
    campanhaId: string
    regra: string
    condicao: boolean
    prioridade?: "ALTA" | "MEDIA" | "BAIXA"
    resumo?: string
    evidencia?: unknown
  },
): Promise<void> {
  if (!input.condicao) {
    await expirarAbertosDaRegra(client, input.campanhaId, input.regra)
    await encerrarEpisodioDispensado(client, input.campanhaId, input.regra)
    return
  }

  const aberto = await client.itemFila.findFirst({
    where: {
      regra: input.regra,
      tipoAlvo: "CAMPANHA",
      alvoId: input.campanhaId,
      status: { notIn: [...STATUS_ITEM_FILA_TERMINAIS] },
    },
  })

  if (aberto?.status === "ADIADO") {
    const cursorAtual = await cursorLeituraCampanha(client, input.campanhaId)
    if (!leituraAvancou(cursorAtual, aberto.leituraCursor ?? null)) return
    if (typeof client.itemFila.update === "function") {
      await client.itemFila.update({
        where: { id: aberto.id },
        data: { status: "ABERTO", leituraCursor: null, adiadoAte: null },
      })
    }
    return
  }

  if (aberto) return

  if (await episodioDispensadoAberto(client, input.campanhaId, input.regra)) return

  if (!input.prioridade || !input.resumo) return
  await criarItemFilaComDedup(client as PrismaClient, {
    tipoAlvo: "CAMPANHA",
    alvoId: input.campanhaId,
    regra: input.regra,
    prioridade: input.prioridade,
    resumo: input.resumo,
    evidencia: input.evidencia,
  })
}

export async function aplicarSilencioSopCampanha(
  client: FilaClient & {
    sop?: PrismaClient["sop"]
  },
  input: { sopId: string; campanhaId: string; gatilho: string | null },
): Promise<number> {
  const itens = await client.itemFila.findMany({
    where: {
      tipoAlvo: "CAMPANHA",
      alvoId: input.campanhaId,
      status: { in: ["ABERTO", "ADIADO"] },
    },
  })
  let silenciados = 0
  for (const item of itens) {
    const recomendado = sopParaRegra([{ id: input.sopId, gatilho: input.gatilho }], item.regra)
    if (!recomendado) continue
    await silenciarItemCampanhaComoAdiar(client, item)
    silenciados += 1
  }
  return silenciados
}
