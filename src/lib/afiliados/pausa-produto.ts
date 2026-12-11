import type { Prisma, PrismaClient } from "@prisma/client"
import { decimalNum } from "@/lib/afiliados"
import { mudarStatusCampanha } from "@/lib/afiliados/campanha-status"
import { expirarFilaCampanhas } from "@/lib/afiliados/fila"

type Client = PrismaClient | Prisma.TransactionClient

const NO_AR = ["TESTANDO", "ESCALANDO"] as const

export type LeituraTrafego = {
  trafego: "NO_AR" | "SEM_TRAFEGO"
  produtoStatus: string
  produtoId: string
  produtoSlug: string
  gasto: number | null
  budget: number | null
  campanhaId: string | null
}

export function leituraTrafegoDeProduto(p: {
  id: string
  slug: string
  status: string
  gastoTotalAcumulado?: { toString(): string } | number | null
  budgetTesteAlocado?: { toString(): string } | number | null
  campanhas: Array<{ id: string; status: string }>
}): LeituraTrafego {
  const noAr = p.campanhas.find((c) => (NO_AR as readonly string[]).includes(c.status))
  return {
    trafego: noAr ? "NO_AR" : "SEM_TRAFEGO",
    produtoStatus: p.status,
    produtoId: p.id,
    produtoSlug: p.slug,
    gasto: p.gastoTotalAcumulado != null ? decimalNum(p.gastoTotalAcumulado) : null,
    budget: p.budgetTesteAlocado != null ? decimalNum(p.budgetTesteAlocado) : null,
    campanhaId: noAr?.id ?? p.campanhas[0]?.id ?? null,
  }
}

export function produtoAceitaCampanhaNova(status: string): boolean {
  return status === "ATIVO"
}

export function deveCascatearPausaProduto(status: string | undefined): status is "PAUSADO" | "ARQUIVADO" {
  return status === "PAUSADO" || status === "ARQUIVADO"
}

export const PRODUTO_LEITURA_SELECT = {
  id: true,
  slug: true,
  status: true,
  gastoTotalAcumulado: true,
  budgetTesteAlocado: true,
  campanhas: { select: { id: true, status: true } },
} as const

export function leituraTrafegoDeOferta(o: {
  statusDecisao: string
  produtosGerados?: Array<{
    id: string
    slug: string
    status: string
    gastoTotalAcumulado?: { toString(): string } | number | null
    budgetTesteAlocado?: { toString(): string } | number | null
    campanhas: Array<{ id: string; status: string }>
  }>
}): LeituraTrafego | null {
  if (o.statusDecisao !== "EM_EXECUCAO") return null
  const produtos = o.produtosGerados ?? []
  if (!produtos.length) return null
  const noAr = produtos.find((p) => p.campanhas.some((c) => (NO_AR as readonly string[]).includes(c.status)))
  return leituraTrafegoDeProduto(noAr ?? produtos[0])
}

/**
 * Pausa campanhas TESTANDO/ESCALANDO do produto e expira a fila aberta delas.
 * ENCERRADO/PAUSADO ficam. Não escreve no Google Ads.
 */
export async function cascatearPausaProduto(
  client: Client,
  produtoId: string,
  motivo: "produto pausado" | "produto arquivado",
): Promise<string[]> {
  const campanhas = await client.campanha.findMany({
    where: { produtoId, status: { in: [...NO_AR] } },
    select: { id: true },
  })
  const ids = campanhas.map((c) => c.id)
  for (const id of ids) {
    await mudarStatusCampanha(client, id, "PAUSADO", motivo)
  }
  await expirarFilaCampanhas(client, ids)
  return ids
}

// ── Ciclo de status produto ↔ campanhas (afiliados-visao-gerencial, F2) ──────

export class ReativacaoBloqueadaError extends Error {
  constructor(public readonly produtoStatus: string) {
    super(
      produtoStatus === "ARQUIVADO"
        ? "A oferta está arquivada — reative a oferta antes de religar uma campanha."
        : "A oferta foi pausada manualmente — reative a oferta primeiro.",
    )
    this.name = "ReativacaoBloqueadaError"
  }
}

export type DecisaoSincronizacao =
  | { acao: "nenhuma" }
  | { acao: "pausar_produto" }
  | { acao: "reativar_produto" }
  | { acao: "bloquear" }

/**
 * Decide o efeito de uma mudança de status de campanha sobre o produto:
 * - campanha volta ao ar em produto PAUSADO por pausa AUTOMÁTICA → reativa o produto;
 * - em produto pausado MANUALMENTE (ou origem desconhecida) ou ARQUIVADO → bloqueia;
 * - campanha sai do ar e nenhuma outra do produto fica no ar → pausa o produto (AUTOMÁTICA).
 * `outrasNoAr` = campanhas do produto no ar, sem contar a que está mudando.
 */
export function decidirSincronizacaoProduto(input: {
  produtoStatus: string
  pausaOrigem: string | null
  novoStatusCampanha: string
  outrasNoAr: number
}): DecisaoSincronizacao {
  const vaiAoAr = (NO_AR as readonly string[]).includes(input.novoStatusCampanha)
  if (vaiAoAr) {
    if (input.produtoStatus === "ATIVO") return { acao: "nenhuma" }
    if (input.produtoStatus === "PAUSADO" && input.pausaOrigem === "AUTOMATICA") return { acao: "reativar_produto" }
    return { acao: "bloquear" }
  }
  if (input.produtoStatus === "ATIVO" && input.outrasNoAr === 0) return { acao: "pausar_produto" }
  return { acao: "nenhuma" }
}

/** Grava a mudança de status do produto com origem — usado pelo PATCH manual e pela sincronização. */
export async function registrarStatusProduto(
  client: Client,
  produtoId: string,
  input: {
    statusAnterior: "ATIVO" | "PAUSADO" | "ARQUIVADO" | null
    statusNovo: "ATIVO" | "PAUSADO" | "ARQUIVADO"
    origem: "MANUAL" | "AUTOMATICA"
    motivo?: string | null
    atualizar?: boolean
  },
): Promise<void> {
  if (input.atualizar !== false) {
    await client.produtoAfiliado.update({
      where: { id: produtoId },
      data: {
        status: input.statusNovo,
        pausaOrigem: input.statusNovo === "ATIVO" ? null : input.origem,
      },
    })
  }
  await client.produtoStatusLog.create({
    data: {
      produtoId,
      statusAnterior: input.statusAnterior,
      statusNovo: input.statusNovo,
      origem: input.origem,
      motivo: input.motivo ?? null,
    },
  })
}

/**
 * Valida (antes de gravar) a reativação de uma campanha. Lança
 * `ReativacaoBloqueadaError` se o produto foi pausado manualmente/arquivado.
 */
export async function validarMudancaCampanha(
  client: Client,
  campanhaId: string,
  novoStatus: string,
): Promise<DecisaoSincronizacao> {
  const campanha = await client.campanha.findUnique({
    where: { id: campanhaId },
    select: {
      produto: {
        select: { status: true, pausaOrigem: true, campanhas: { select: { id: true, status: true } } },
      },
    },
  })
  if (!campanha) return { acao: "nenhuma" }
  const decisao = decidirSincronizacaoProduto({
    produtoStatus: campanha.produto.status,
    pausaOrigem: campanha.produto.pausaOrigem,
    novoStatusCampanha: novoStatus,
    outrasNoAr: campanha.produto.campanhas.filter(
      (c) => c.id !== campanhaId && (NO_AR as readonly string[]).includes(c.status),
    ).length,
  })
  if (decisao.acao === "bloquear") throw new ReativacaoBloqueadaError(campanha.produto.status)
  return decisao
}

/** Aplica no produto a decisão tomada por `validarMudancaCampanha` (depois de gravar a campanha). */
export async function aplicarSincronizacaoProduto(
  client: Client,
  produtoId: string,
  decisao: DecisaoSincronizacao,
): Promise<void> {
  if (decisao.acao === "pausar_produto") {
    await registrarStatusProduto(client, produtoId, {
      statusAnterior: "ATIVO",
      statusNovo: "PAUSADO",
      origem: "AUTOMATICA",
      motivo: "última campanha no ar saiu do ar",
    })
  } else if (decisao.acao === "reativar_produto") {
    await registrarStatusProduto(client, produtoId, {
      statusAnterior: "PAUSADO",
      statusNovo: "ATIVO",
      origem: "AUTOMATICA",
      motivo: "campanha reativada",
    })
  }
}

/** Depois de excluir uma campanha: se o produto ATIVO ficou sem campanha no ar (e já teve), pausa automaticamente. */
export async function sincronizarProdutoAposExclusao(client: Client, produtoId: string): Promise<void> {
  const produto = await client.produtoAfiliado.findUnique({
    where: { id: produtoId },
    select: { status: true, campanhas: { select: { status: true } } },
  })
  if (!produto || produto.status !== "ATIVO" || produto.campanhas.length === 0) return
  if (produto.campanhas.some((c) => (NO_AR as readonly string[]).includes(c.status))) return
  await aplicarSincronizacaoProduto(client, produtoId, { acao: "pausar_produto" })
}
