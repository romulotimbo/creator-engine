/**
 * "Oferta" é a unidade gerencial da UI (afiliados-visao-gerencial): a
 * `OfertaDecisao` do Radar + o `ProdutoAfiliado` que ela gerou (1:1 na
 * prática) + as `Campanha`s do produto. A fase exibida é DERIVADA — nenhum
 * status novo é gravado:
 *
 * - com produto: campanha ESCALANDO → ESCALA; TESTANDO → TESTE; produto
 *   ARQUIVADO → ENCERRADA; PAUSADO → PAUSADA; ATIVO sem campanha no ar →
 *   APROVADA se nunca teve campanha, PAUSADA se já teve;
 * - sem produto: deriva de `OfertaDecisao.statusDecisao`.
 */

export const FASES_OFERTA = [
  "GARIMPO",
  "ANALISE",
  "APROVADA",
  "TESTE",
  "ESCALA",
  "PAUSADA",
  "ENCERRADA",
  "DESCARTADA",
] as const

export type FaseOferta = (typeof FASES_OFERTA)[number]

export const FASE_OFERTA_LABELS: Record<FaseOferta, string> = {
  GARIMPO: "Garimpo",
  ANALISE: "Análise",
  APROVADA: "Aprovada p/ teste",
  TESTE: "Teste",
  ESCALA: "Escala",
  PAUSADA: "Pausada",
  ENCERRADA: "Encerrada",
  DESCARTADA: "Descartada",
}

/** Agrupamentos usados no filtro da lista de Ofertas. */
export const GRUPOS_FASE: Record<"novas" | "ativas" | "paradas", readonly FaseOferta[]> = {
  novas: ["GARIMPO", "ANALISE", "APROVADA"],
  ativas: ["TESTE", "ESCALA"],
  paradas: ["PAUSADA", "ENCERRADA", "DESCARTADA"],
}

export function faseEhAtiva(fase: FaseOferta): boolean {
  return fase === "TESTE" || fase === "ESCALA"
}

export type FaseInput = {
  statusDecisao?: string | null
  produto?: {
    status: string
    campanhas: Array<{ status: string }>
  } | null
}

export function faseDaOferta(input: FaseInput): FaseOferta {
  const produto = input.produto
  if (produto) {
    const status = produto.campanhas.map((c) => c.status)
    if (status.includes("ESCALANDO")) return "ESCALA"
    if (status.includes("TESTANDO")) return "TESTE"
    if (produto.status === "ARQUIVADO") return "ENCERRADA"
    if (produto.status === "PAUSADO") return "PAUSADA"
    return produto.campanhas.length === 0 ? "APROVADA" : "PAUSADA"
  }

  switch (input.statusDecisao) {
    case "GARIMPO":
      return "GARIMPO"
    case "ANALISE":
      return "ANALISE"
    case "APROVADO_TESTE":
    case "EM_EXECUCAO":
      return "APROVADA"
    case "PAUSADO":
      return "PAUSADA"
    case "DESCARTADO":
      return "DESCARTADA"
    default:
      return "GARIMPO"
  }
}
