import type { PrismaClient } from "@prisma/client"
import { decimalNum } from "@/lib/afiliados"
import { getLimiar, LIMIAR_SCHEMAS, type LimiarKey } from "@/lib/afiliados/limiares"
import { CAMPOS_VINCULAVEIS, type CampoVinculadoKey } from "./campos"
import { motivoRecomendacao } from "./gatilho"

/**
 * SOPs no contexto de uma oferta (afiliados-visao-gerencial, F4).
 * O SOP descreve o *como*; o critério de *quando* vive nos limiares — a
 * descrição do passo pode citar `{{limiar:<chave>}}`, que é trocado pelo
 * valor vigente na hora de exibir (nunca copiado para o texto).
 */

const PLACEHOLDER = /\{\{limiar:([a-zA-Z0-9_.]+)\}\}/g

export function chavesLimiarNoTexto(texto: string | null | undefined): LimiarKey[] {
  if (!texto) return []
  return [...texto.matchAll(PLACEHOLDER)]
    .map((m) => m[1])
    .filter((k): k is LimiarKey => k in LIMIAR_SCHEMAS)
}

export function formatarLimiar(valor: unknown): string {
  if (Array.isArray(valor)) return valor.join("–")
  if (valor && typeof valor === "object") return JSON.stringify(valor)
  return String(valor)
}

export function interpolarLimiares(texto: string | null | undefined, valores: Record<string, unknown>): string | null {
  if (!texto) return texto ?? null
  return texto.replace(PLACEHOLDER, (orig, chave: string) => (chave in valores ? formatarLimiar(valores[chave]) : orig))
}

export type SopPassoView = {
  id: string
  titulo: string
  descricao: string | null
  ferramenta: string | null
  campoVinculado: string | null
}

export type SopView = {
  id: string
  titulo: string
  versao: string
  status: string
  descricao: string | null
  gatilho: string | null
  motivo: string | null
  passos: SopPassoView[]
}

export type ExecucaoView = {
  id: string
  sopId: string
  status: string
  versaoSop: string | null
  passosConcluidos: string[]
  observacoes: Record<string, string>
  iniciadaEm: string
  concluidaEm: string | null
}

export type SopsDaOferta = {
  ofertaDecisaoId: string | null
  produtoId: string | null
  campanhaId: string | null
  fase: string
  valores: Record<string, unknown>
  sops: SopView[]
  execucoes: ExecucaoView[]
}

function serial(v: unknown): unknown {
  if (v == null) return null
  if (typeof v === "object" && v !== null && "toFixed" in v && "toString" in v) return decimalNum(v as { toString(): string })
  if (v instanceof Date) return v.toISOString()
  return v
}

export async function carregarSopsDaOferta(
  client: PrismaClient,
  ctx: {
    ofertaDecisaoId: string | null
    produtoId: string | null
    campanhaId?: string | null
    fase: string
    regrasAbertas: string[]
  },
): Promise<SopsDaOferta> {
  const [sops, oferta, produto, execucoes] = await Promise.all([
    client.sop.findMany({
      where: { status: { not: "DEPRECIADO" }, OR: [{ categoria: "AFILIADOS" }, { gatilho: { not: null } }] },
      include: { passos: { orderBy: { ordem: "asc" } } },
      orderBy: { titulo: "asc" },
    }),
    ctx.ofertaDecisaoId ? client.ofertaDecisao.findUnique({ where: { id: ctx.ofertaDecisaoId } }) : null,
    ctx.produtoId ? client.produtoAfiliado.findUnique({ where: { id: ctx.produtoId } }) : null,
    client.execucaoSop.findMany({
      where: {
        OR: [
          ...(ctx.ofertaDecisaoId ? [{ ofertaDecisaoId: ctx.ofertaDecisaoId }] : []),
          ...(ctx.produtoId ? [{ produtoId: ctx.produtoId }] : []),
        ],
      },
      orderBy: { iniciadaEm: "desc" },
    }),
  ])

  const valores: Record<string, unknown> = {}
  for (const [key, c] of Object.entries(CAMPOS_VINCULAVEIS) as Array<[CampoVinculadoKey, (typeof CAMPOS_VINCULAVEIS)[CampoVinculadoKey]]>) {
    const fonte = (c.alvo === "oferta" ? oferta : produto) as Record<string, unknown> | null
    if (fonte) valores[key] = serial(fonte[c.campo])
  }

  // Limiares citados nas descrições — valores vigentes (override do produto > global > default).
  const chaves = new Set(sops.flatMap((s) => [s.descricao, ...s.passos.map((p) => p.descricao)].flatMap(chavesLimiarNoTexto)))
  const limiares: Record<string, unknown> = {}
  for (const k of chaves) limiares[k] = await getLimiar(client, k, { produtoId: ctx.produtoId })

  const views: SopView[] = sops
    .map((s) => ({
      id: s.id,
      titulo: s.titulo,
      versao: s.versao,
      status: s.status,
      descricao: interpolarLimiares(s.descricao, limiares),
      gatilho: s.gatilho,
      motivo: motivoRecomendacao(s.gatilho, { fase: ctx.fase, regrasAbertas: ctx.regrasAbertas }),
      passos: s.passos.map((p) => ({
        id: p.id,
        titulo: p.titulo,
        descricao: interpolarLimiares(p.descricao, limiares),
        ferramenta: p.ferramenta,
        campoVinculado: p.campoVinculado,
      })),
    }))
    .sort((a, b) => Number(!!b.motivo) - Number(!!a.motivo))

  return {
    ofertaDecisaoId: ctx.ofertaDecisaoId,
    produtoId: ctx.produtoId,
    campanhaId: ctx.campanhaId ?? null,
    fase: ctx.fase,
    valores,
    sops: views,
    execucoes: execucoes.map((e) => ({
      id: e.id,
      sopId: e.sopId,
      status: e.status,
      versaoSop: e.versaoSop,
      passosConcluidos: Array.isArray(e.passosConcluidos) ? (e.passosConcluidos as string[]) : [],
      observacoes: (e.observacoes as Record<string, string> | null) ?? {},
      iniciadaEm: e.iniciadaEm.toISOString(),
      concluidaEm: e.concluidaEm?.toISOString() ?? null,
    })),
  }
}
