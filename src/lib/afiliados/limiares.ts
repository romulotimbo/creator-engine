import type { PrismaClient } from "@prisma/client"
import { z } from "zod"

/**
 * Mecanismo genérico de limiares (afiliados-limiares). Cada chave documenta seu
 * shape esperado aqui — validação Zod na leitura evita que LimiarGlobal vire
 * "gaveta de tudo" sem tipagem (design.md → Risks).
 */
export const LIMIAR_SCHEMAS = {
  "teste.pisoVolumeBuscaMensal": z.number(),
  "radar.pisoMagnitudePct": z.number(),
  "segmento.volumeMinimoConversoes": z.number(),
  "segmento.diferencaCpaMinimaPct": z.number(),
  "folego.tetoInicialUsd": z.number(),
  "folego.tetoCaixaFormadoUsd": z.number(),
  "conversaoOffline.ativoPorFase": z.object({
    TESTANDO: z.boolean().optional(),
    ESCALANDO: z.boolean().optional(),
  }),
  // Ticket 09 não travou um número concreto ("valor concreto não é decisão de
  // modelagem, fica para configuração") — defaults abaixo são ponto de partida
  // ajustável, sem calibração de dado real ainda (mesma natureza do ticket 10).
  "escala.volumeMinimoVendas": z.number(),
  "escala.roiMinimoFolga": z.number(),
  // Ticket 10: corte de continuidade mensal, binário, sem zona intermediária.
  "escala.roiMinimoMensal": z.number(),
  // afiliados-visao-gerencial: ROI projetado no Painel (nunca alimenta regra).
  "afiliados.taxaAprovacaoPadrao": z.number().min(0).max(1),
  "afiliados.taxaAprovacaoAmostraMin": z.number().int().min(1),
  // Critério do SOP 1 (escolha de produtos) — o SOP exibe, não copia.
  "afiliados.comissaoMinimaUsd": z.number(),
  "afiliados.limiteOfertasEmTeste": z.number().int().min(1),
  "afiliados.comissaoAltaUsd": z.number().positive(),
  "afiliados.syncAtrasoHoras": z.number().positive(),
  // Regra teste.semTracao + SOP 5 (destravar campanha).
  "teste.semTracao.horasMinimas": z.number(),
  "teste.semTracao.cliquesMin": z.number(),
  "teste.semTracao.incrementoPct": z.tuple([z.number(), z.number()]),
  "teste.cpaInicialPctComissao": z.tuple([z.number(), z.number()]),
} as const

export type LimiarKey = keyof typeof LIMIAR_SCHEMAS
export type LimiarValue<K extends LimiarKey> = z.infer<(typeof LIMIAR_SCHEMAS)[K]>

/** Defaults documentados — usados quando a chave não foi semeada (nunca falha). */
export const LIMIAR_DEFAULTS: { [K in LimiarKey]: LimiarValue<K> } = {
  "teste.pisoVolumeBuscaMensal": 300,
  "radar.pisoMagnitudePct": 40,
  "segmento.volumeMinimoConversoes": 3,
  "segmento.diferencaCpaMinimaPct": 25,
  "folego.tetoInicialUsd": 200,
  "folego.tetoCaixaFormadoUsd": 600,
  "conversaoOffline.ativoPorFase": { TESTANDO: false, ESCALANDO: true },
  "escala.volumeMinimoVendas": 5,
  "escala.roiMinimoFolga": 0.3,
  "escala.roiMinimoMensal": 0.15,
  "afiliados.taxaAprovacaoPadrao": 0.8,
  "afiliados.taxaAprovacaoAmostraMin": 20,
  "afiliados.comissaoMinimaUsd": 50,
  "afiliados.limiteOfertasEmTeste": 5,
  "afiliados.comissaoAltaUsd": 170,
  "afiliados.syncAtrasoHoras": 26,
  "teste.semTracao.horasMinimas": 48,
  "teste.semTracao.cliquesMin": 5,
  "teste.semTracao.incrementoPct": [5, 10],
  "teste.cpaInicialPctComissao": [50, 70],
}

/** Descrição curta exibida em Configuração → Limiares. */
export const LIMIAR_DESCRICOES: { [K in LimiarKey]: string } = {
  "teste.pisoVolumeBuscaMensal": "Volume mínimo de busca mensal para a oferta entrar em teste",
  "radar.pisoMagnitudePct": "Magnitude mínima (%) da curva ascendente no Radar",
  "segmento.volumeMinimoConversoes": "Conversões mínimas por segmento para sugerir ajuste de lance",
  "segmento.diferencaCpaMinimaPct": "Diferença mínima de CPA (%) entre segmentos para sugerir ajuste",
  "folego.tetoInicialUsd": "Teto de fôlego do reteste sem caixa formado (USD)",
  "folego.tetoCaixaFormadoUsd": "Teto de fôlego do reteste com caixa formado (USD)",
  "conversaoOffline.ativoPorFase": "Upload de conversão offline ativo por fase da campanha",
  "escala.volumeMinimoVendas": "Vendas aprovadas mínimas para o gatilho de escala",
  "escala.roiMinimoFolga": "ROI mínimo (fração) para o gatilho de escala",
  "escala.roiMinimoMensal": "ROI mínimo mensal (fração) para continuar escalando",
  "afiliados.taxaAprovacaoPadrao": "Taxa de aprovação usada no ROI projetado quando não há histórico suficiente",
  "afiliados.taxaAprovacaoAmostraMin": "Vendas resolvidas (90d) mínimas para usar a taxa histórica da plataforma",
  "afiliados.comissaoMinimaUsd": "Comissão mínima (USD) para escolher produto a testar (SOP 1)",
  "afiliados.limiteOfertasEmTeste": "Quantidade de ofertas em teste a partir da qual o Radar recolhe (carteira cheia)",
  "afiliados.comissaoAltaUsd": "Comissão (USD) a partir da qual a oferta ganha badge de comissão alta",
  "afiliados.syncAtrasoHoras": "Horas sem sync AdLoop bem-sucedido para o chip Sync sair do verde",
  "teste.semTracao.horasMinimas": "Horas desde o início da campanha antes de avaliar falta de tração",
  "teste.semTracao.cliquesMin": "Cliques mínimos nos últimos 2 dias para considerar que a campanha tem tração",
  "teste.semTracao.incrementoPct": "Faixa de incremento (%) de CPA/orçamento a cada 24h ao destravar",
  "teste.cpaInicialPctComissao": "Faixa do CPA desejado inicial como % da comissão",
}

function readOverride<K extends LimiarKey>(
  chave: K,
  limiaresOverride: unknown,
): LimiarValue<K> | undefined {
  if (!limiaresOverride || typeof limiaresOverride !== "object") return undefined
  const record = limiaresOverride as Record<string, unknown>
  if (!(chave in record)) return undefined
  const parsed = LIMIAR_SCHEMAS[chave].safeParse(record[chave])
  return parsed.success ? (parsed.data as LimiarValue<K>) : undefined
}

/**
 * Resolve um limiar: override do produto > LimiarGlobal > default documentado.
 * Aceita `limiaresOverride` já carregado (evita round-trip) ou `produtoId` para
 * buscar sob demanda.
 */
export async function getLimiar<K extends LimiarKey>(
  client: PrismaClient,
  chave: K,
  opts?: { produtoId?: string | null; limiaresOverride?: unknown },
): Promise<LimiarValue<K>> {
  let override = opts?.limiaresOverride
  if (override === undefined && opts?.produtoId) {
    const produto = await client.produtoAfiliado.findUnique({
      where: { id: opts.produtoId },
      select: { limiaresOverride: true },
    })
    override = produto?.limiaresOverride ?? null
  }

  const fromOverride = readOverride(chave, override)
  if (fromOverride !== undefined) return fromOverride

  const global = await client.limiarGlobal.findUnique({ where: { chave } })
  if (global) {
    const parsed = LIMIAR_SCHEMAS[chave].safeParse(global.valor)
    if (parsed.success) return parsed.data as LimiarValue<K>
  }

  return LIMIAR_DEFAULTS[chave]
}

export const limiarGlobalSchema = z.object({
  chave: z.string().min(1),
  valor: z.unknown(),
  descricao: z.string().optional().nullable(),
})
