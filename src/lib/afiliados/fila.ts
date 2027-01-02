import { z } from "zod"

export const tipoAlvoFilaEnum = z.enum(["OFERTA", "CAMPANHA"])
export const statusItemFilaEnum = z.enum(["ABERTO", "ADIADO", "APLICADO", "DISPENSADO", "EXPIRADO"])
export const prioridadeFilaEnum = z.enum(["ALTA", "MEDIA", "BAIXA"])

export const TIPO_ALVO_FILA_LABELS: Record<string, string> = {
  OFERTA: "Oferta",
  CAMPANHA: "Campanha",
}

export const STATUS_ITEM_FILA_LABELS: Record<string, string> = {
  ABERTO: "Aberto",
  ADIADO: "Adiado",
  APLICADO: "Aplicado",
  DISPENSADO: "Dispensado",
  EXPIRADO: "Expirado",
}

export const PRIORIDADE_FILA_LABELS: Record<string, string> = {
  ALTA: "Alta",
  MEDIA: "Média",
  BAIXA: "Baixa",
}

/** Estados terminais — regra pode gerar novo item para o mesmo alvo depois disso. */
export const STATUS_ITEM_FILA_TERMINAIS = ["APLICADO", "DISPENSADO", "EXPIRADO"] as const

/** Adiar de oferta (Radar) esconde o item da fila ativa por 48 horas corridas. Item de campanha não usa este prazo. */
export const PRAZO_ADIAR_MS = 48 * 60 * 60 * 1000

export function adiadoAteDesde(agora: Date): Date {
  return new Date(agora.getTime() + PRAZO_ADIAR_MS)
}

/**
 * Promove a ABERTO todo ADIADO de oferta sem prazo ou com prazo já vencido.
 * Item de campanha permanece ADIADO até a próxima leitura de gasto/venda.
 * Chamado no início de cada leitura da fila ativa — não há cron.
 */
export async function despertarFilaAdiada(
  client: {
    itemFila: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      updateMany: (args: any) => Promise<unknown>
    }
  },
  now: Date = new Date(),
): Promise<void> {
  await client.itemFila.updateMany({
    where: {
      status: "ADIADO",
      tipoAlvo: "OFERTA",
      OR: [{ adiadoAte: null }, { adiadoAte: { lte: now } }],
    },
    data: { status: "ABERTO", adiadoAte: null },
  })
}

export const REGRA_TESTE_TETO = "teste.tetoComissao"

export async function alvosComTetoDecidido(
  client: {
    itemFila: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      findMany: (args: any) => Promise<Array<{ alvoId: string }>>
    }
  },
  campanhaIds: string[],
): Promise<Set<string>> {
  if (!campanhaIds.length) return new Set()
  const rows = await client.itemFila.findMany({
    where: {
      tipoAlvo: "CAMPANHA",
      alvoId: { in: campanhaIds },
      regra: REGRA_TESTE_TETO,
      status: { in: [...STATUS_ITEM_FILA_TERMINAIS] },
    },
    select: { alvoId: true },
  })
  return new Set(rows.map((r) => r.alvoId))
}

export async function expirarFilaCampanhas(
  client: {
    itemFila: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      updateMany: (args: any) => Promise<unknown>
    }
  },
  campanhaIds: string[],
): Promise<void> {
  if (!campanhaIds.length) return
  await client.itemFila.updateMany({
    where: {
      tipoAlvo: "CAMPANHA",
      alvoId: { in: campanhaIds },
      status: { in: ["ABERTO", "ADIADO"] },
    },
    data: { status: "EXPIRADO", resolvidoEm: new Date() },
  })
}

const ajusteConfirmSchema = z.object({
  tipoAjuste: z.enum(["BUDGET", "CPA_ALVO", "LANCE_SEGMENTO"]),
  valorAplicado: z.coerce.number(),
  valorAnterior: z.coerce.number().optional().nullable(),
  motivo: z.string().optional().nullable(),
})

/**
 * Ação do operador sobre um ItemFila: confirmar (→ APLICADO, opcionalmente
 * criando um ou mais `AjusteCampanha` com o(s) valor(es) real(is) aplicado(s)
 * — um item que empacota geo+dispositivo pode gerar um ajuste por segmento
 * confirmado, todos referenciando o mesmo `itemFilaId`), adiar (campanha:
 * oculto até a próxima leitura; oferta: 48h) ou dispensar (→ DISPENSADO). O formato
 * singular (`tipoAjuste`/`valorAplicado`)
 * é açúcar sintático para `ajustes: [um item]` — o backend sempre trabalha
 * com a lista.
 */
export const itemFilaAcaoSchema = z
  .discriminatedUnion("acao", [
    z.object({
      acao: z.literal("confirmar"),
      valorAplicado: z.coerce.number().optional().nullable(),
      tipoAjuste: z.enum(["BUDGET", "CPA_ALVO", "LANCE_SEGMENTO"]).optional().nullable(),
      valorAnterior: z.coerce.number().optional().nullable(),
      motivo: z.string().optional().nullable(),
      ajustes: z.array(ajusteConfirmSchema).optional(),
    }),
    z.object({ acao: z.literal("adiar") }),
    z.object({ acao: z.literal("dispensar"), motivo: z.string().optional().nullable() }),
  ])
  .refine(
    (data) => !(data.acao === "confirmar" && data.tipoAjuste && data.valorAplicado == null),
    { message: "valorAplicado é obrigatório ao confirmar um ajuste (tipoAjuste informado)", path: ["valorAplicado"] },
  )

/** Normaliza a ação de confirmação para a lista de ajustes a criar (formato singular vira lista de 1). */
export function ajustesDaConfirmacao(
  acao: Extract<z.infer<typeof itemFilaAcaoSchema>, { acao: "confirmar" }>,
): Array<z.infer<typeof ajusteConfirmSchema>> {
  if (acao.ajustes?.length) return acao.ajustes
  if (acao.tipoAjuste && acao.valorAplicado != null) {
    return [{ tipoAjuste: acao.tipoAjuste, valorAplicado: acao.valorAplicado, valorAnterior: acao.valorAnterior, motivo: acao.motivo }]
  }
  return []
}

/**
 * Cria um ItemFila com dedup por (regra, tipoAlvo, alvoId) enquanto o item
 * existente não estiver em estado terminal — a mesma regra não duplica um
 * item já ABERTO/ADIADO para o mesmo alvo. Prioridade é sempre atribuída pela
 * regra geradora, nunca recalculada aqui (D7, design.md).
 */
export async function criarItemFilaComDedup<
  Client extends {
    itemFila: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      findFirst: (args: any) => Promise<{ id: string } | null>
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      create: (args: any) => Promise<unknown>
    }
  },
>(
  client: Client,
  input: {
    tipoAlvo: "OFERTA" | "CAMPANHA"
    alvoId: string
    regra: string
    prioridade: "ALTA" | "MEDIA" | "BAIXA"
    resumo: string
    evidencia?: unknown
  },
): Promise<{ created: boolean; itemId: string }> {
  const existente = await client.itemFila.findFirst({
    where: {
      regra: input.regra,
      tipoAlvo: input.tipoAlvo,
      alvoId: input.alvoId,
      status: { notIn: STATUS_ITEM_FILA_TERMINAIS },
    },
  })
  if (existente) return { created: false, itemId: existente.id }

  const item = (await client.itemFila.create({
    data: {
      tipoAlvo: input.tipoAlvo,
      alvoId: input.alvoId,
      regra: input.regra,
      prioridade: input.prioridade,
      resumo: input.resumo,
      evidencia: input.evidencia ?? undefined,
    },
  })) as { id: string }
  return { created: true, itemId: item.id }
}
