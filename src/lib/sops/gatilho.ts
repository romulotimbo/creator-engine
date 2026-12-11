/**
 * Gatilho de SOP (afiliados-visao-gerencial, F4). Gramática de `Sop.gatilho`:
 * lista separada por vírgula de
 *   - `fase:<FaseOferta>`   — recomendado enquanto a oferta está nessa fase
 *   - `regra:<id|prefixo>`  — recomendado quando há item aberto na Fila cuja
 *                             regra começa com esse id (ex.: `regra:reteste`)
 *   - `evento:CAMPANHA_NOVA` — recomendado ao criar campanha (fases APROVADA/TESTE)
 *   - `rotina:DIARIA|SEMANAL|MENSAL` — aparece no Painel quando vencida
 * SOP é sempre recomendação — nunca bloqueia transição (decisão de v1).
 */

export type GatilhoItem =
  | { tipo: "fase"; valor: string }
  | { tipo: "regra"; valor: string }
  | { tipo: "evento"; valor: string }
  | { tipo: "rotina"; valor: "DIARIA" | "SEMANAL" | "MENSAL" }

const ROTINAS = ["DIARIA", "SEMANAL", "MENSAL"] as const

export const ROTINA_LABELS: Record<(typeof ROTINAS)[number], string> = {
  DIARIA: "Diária",
  SEMANAL: "Semanal",
  MENSAL: "Mensal",
}

export function parseGatilho(gatilho: string | null | undefined): GatilhoItem[] {
  if (!gatilho) return []
  return gatilho
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap((parte): GatilhoItem[] => {
      const i = parte.indexOf(":")
      if (i < 1) return []
      const tipo = parte.slice(0, i).trim()
      const valor = parte.slice(i + 1).trim()
      if (!valor) return []
      if (tipo === "fase" || tipo === "regra" || tipo === "evento") return [{ tipo, valor }]
      if (tipo === "rotina" && (ROTINAS as readonly string[]).includes(valor)) {
        return [{ tipo, valor: valor as GatilhoItem["valor"] & (typeof ROTINAS)[number] }]
      }
      return []
    })
}

/** Por que o SOP é recomendado para esta oferta agora (null = não é). */
export function motivoRecomendacao(
  gatilho: string | null | undefined,
  ctx: { fase: string; regrasAbertas: string[] },
): string | null {
  for (const g of parseGatilho(gatilho)) {
    if (g.tipo === "fase" && g.valor === ctx.fase) return `fase atual`
    if (g.tipo === "regra") {
      const regra = ctx.regrasAbertas.find((r) => r === g.valor || r.startsWith(`${g.valor}.`) || r.startsWith(`${g.valor}:`))
      if (regra) return `decisão aberta: ${regra}`
    }
    if (g.tipo === "evento" && g.valor === "CAMPANHA_NOVA" && (ctx.fase === "APROVADA" || ctx.fase === "TESTE")) {
      return "ao criar campanha"
    }
  }
  return null
}

/** SOP recomendado para um item da Fila (regra exata ou prefixo). */
export function sopParaRegra<T extends { gatilho: string | null }>(sops: T[], regra: string): T | null {
  // regra mais específica primeiro (prefixo mais longo)
  let melhor: { sop: T; tamanho: number } | null = null
  for (const sop of sops) {
    for (const g of parseGatilho(sop.gatilho)) {
      if (g.tipo !== "regra") continue
      const casa = regra === g.valor || regra.startsWith(`${g.valor}.`) || regra.startsWith(`${g.valor}:`)
      if (casa && (!melhor || g.valor.length > melhor.tamanho)) melhor = { sop, tamanho: g.valor.length }
    }
  }
  return melhor?.sop ?? null
}

export function rotinaDoSop(gatilho: string | null | undefined): GatilhoItem | null {
  return parseGatilho(gatilho).find((g) => g.tipo === "rotina") ?? null
}

const DIA_MS = 24 * 60 * 60 * 1000

/** Rotina vencida: nunca concluída, ou última conclusão antes do início do período corrente. */
export function rotinaVencida(
  rotina: "DIARIA" | "SEMANAL" | "MENSAL",
  ultimaConclusao: Date | null,
  agora: Date,
): boolean {
  if (!ultimaConclusao) return true
  const hoje = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate())
  let inicio: number
  if (rotina === "DIARIA") inicio = hoje
  else if (rotina === "SEMANAL") {
    const dow = (agora.getUTCDay() + 6) % 7 // segunda = 0
    inicio = hoje - dow * DIA_MS
  } else inicio = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1)
  return ultimaConclusao.getTime() < inicio
}
