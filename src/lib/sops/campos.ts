/**
 * Campos que um passo de SOP pode vincular (`SopPasso.campoVinculado`).
 * O passo conclui quando o campo tem valor; preencher no SOP grava na oferta
 * pelas rotas que já validam e recalculam:
 *   - `oferta.*`  → PATCH /api/afiliados/radar/[id] (score/completude, log de domínio)
 *   - `produto.*` → PUT /api/produtos-afiliados/[id] (guardrails de orçamento)
 * Sem import de Prisma: usado no client.
 */

export type TipoCampo = "number" | "int" | "boolean" | "text" | "lista"

export type CampoVinculavel = {
  label: string
  alvo: "oferta" | "produto"
  campo: string
  tipo: TipoCampo
  sufixo?: string
}

export const CAMPOS_VINCULAVEIS = {
  "oferta.comissaoValor": { label: "Comissão (USD)", alvo: "oferta", campo: "comissaoValor", tipo: "number" },
  "oferta.tendenciaTrafego30d": { label: "Tendência de tráfego 30d (%)", alvo: "oferta", campo: "tendenciaTrafego30d", tipo: "number" },
  "oferta.statusTendencia": { label: "Leitura da tendência (estável, pico, queda…)", alvo: "oferta", campo: "statusTendencia", tipo: "text" },
  "oferta.volumeBuscaMensal": { label: "Volume de busca mensal", alvo: "oferta", campo: "volumeBuscaMensal", tipo: "int" },
  "oferta.cpcMinimo": { label: "CPC mínimo (USD)", alvo: "oferta", campo: "cpcMinimo", tipo: "number" },
  "oferta.cpcMedioEsperado": { label: "CPC médio esperado (USD)", alvo: "oferta", campo: "cpcMedioEsperado", tipo: "number" },
  "oferta.cpcMaximo": { label: "CPC máximo (USD)", alvo: "oferta", campo: "cpcMaximo", tipo: "number" },
  "oferta.cpaAlvoBreakeven": { label: "CPA breakeven (USD)", alvo: "oferta", campo: "cpaAlvoBreakeven", tipo: "number" },
  "oferta.budgetTesteAlocado": { label: "Orçamento de teste (USD)", alvo: "oferta", campo: "budgetTesteAlocado", tipo: "number" },
  "oferta.brandBiddingPermitido": { label: "Lance na marca permitido", alvo: "oferta", campo: "brandBiddingPermitido", tipo: "boolean" },
  "oferta.keywordsPrioritarias": { label: "Palavras-chave prioritárias (vírgula)", alvo: "oferta", campo: "keywordsPrioritarias", tipo: "lista" },
  "oferta.domainUsed": { label: "Domínio da landing", alvo: "oferta", campo: "domainUsed", tipo: "text" },
  "oferta.criterioPausa": { label: "Critério de pausa", alvo: "oferta", campo: "criterioPausa", tipo: "text" },
  "oferta.criterioEscala": { label: "Critério de escala", alvo: "oferta", campo: "criterioEscala", tipo: "text" },
  "produto.linkLanding": { label: "URL da landing page", alvo: "produto", campo: "linkLanding", tipo: "text" },
  "produto.domainUsed": { label: "Domínio da landing (produto)", alvo: "produto", campo: "domainUsed", tipo: "text" },
} as const satisfies Record<string, CampoVinculavel>

export type CampoVinculadoKey = keyof typeof CAMPOS_VINCULAVEIS

export function campoVinculavel(key: string | null | undefined): CampoVinculavel | null {
  if (!key) return null
  return (CAMPOS_VINCULAVEIS as Record<string, CampoVinculavel>)[key] ?? null
}

/** Valor "preenchido" para fins de concluir passo: null/""/[] não contam; `false` conta (é resposta). */
export function campoPreenchido(valor: unknown): boolean {
  if (valor == null) return false
  if (typeof valor === "string") return valor.trim() !== ""
  if (Array.isArray(valor)) return valor.length > 0
  return true
}

/** Converte o texto digitado no tipo do campo; lança Error com mensagem amigável. */
export function parseValorCampo(campo: CampoVinculavel, raw: string): unknown {
  const v = raw.trim()
  switch (campo.tipo) {
    case "number": {
      const n = Number(v.replace(",", "."))
      if (v === "" || Number.isNaN(n)) throw new Error(`${campo.label}: informe um número`)
      return n
    }
    case "int": {
      const n = Number(v.replace(/[.\s]/g, ""))
      if (v === "" || !Number.isInteger(n)) throw new Error(`${campo.label}: informe um número inteiro`)
      return n
    }
    case "boolean":
      if (v === "true" || v === "sim") return true
      if (v === "false" || v === "nao" || v === "não") return false
      throw new Error(`${campo.label}: escolha sim ou não`)
    case "lista":
      return v.split(",").map((s) => s.trim()).filter(Boolean)
    default:
      if (!v) throw new Error(`${campo.label}: obrigatório`)
      return v
  }
}

export function formatarValorCampo(campo: CampoVinculavel, valor: unknown): string {
  if (!campoPreenchido(valor)) return ""
  if (campo.tipo === "boolean") return valor ? "Sim" : "Não"
  if (campo.tipo === "lista" && Array.isArray(valor)) return valor.join(", ")
  return String(valor)
}
