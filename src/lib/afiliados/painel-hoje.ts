/**
 * Helpers puros do Painel · Hoje (status de entrega, revisão, nome curto).
 */

const DIA_MS = 24 * 60 * 60 * 1000

export function nomeExibido(nomeCurto: string | null | undefined, nome: string): string {
  const curto = nomeCurto?.trim()
  return curto ? curto : nome
}

export function revisaoVencida(nextReviewAt: Date | string | null | undefined, agora: Date): boolean {
  if (nextReviewAt == null) return false
  return new Date(nextReviewAt).getTime() <= agora.getTime()
}

export type StatusEntrega =
  | "OK"
  | "SEM LEITURA"
  | `SEM MÉTRICA ${number}d`
  | `0 IMPRESSÕES · ${number}d`
  | "ANÚNCIO LIMITADO/REPROVADO"
  | "Não coletado"

export function statusEntregaCampanha(input: {
  adsPrimaryStatus: string | null | undefined
  adsAdCompliance: unknown
  complianceColetado: boolean
  snapshots: Array<{ dataSnapshot: Date; impressoes: number | null }>
  dataInicio: Date | null
  createdAt: Date
  agora: Date
  atividadeAtrasada: boolean
  diasSemMetrica: number
}): string {
  const primary = (input.adsPrimaryStatus ?? "").toUpperCase()
  const compliance = input.adsAdCompliance as
    | { approved_limited_count?: number; disapproved_count?: number }
    | null
    | undefined
  const limitado =
    primary === "LIMITED" ||
    primary === "NOT_ELIGIBLE" ||
    (compliance?.approved_limited_count ?? 0) > 0 ||
    (compliance?.disapproved_count ?? 0) > 0
  if (limitado) return "ANÚNCIO LIMITADO/REPROVADO"

  if (!input.complianceColetado && input.adsPrimaryStatus == null && input.adsAdCompliance == null) {
    // entrega ainda pode ser lida pelos snapshots; compliance em si degrada noutro campo
  }

  if (input.snapshots.length === 0) return "SEM LEITURA"

  if (input.atividadeAtrasada) return `SEM MÉTRICA ${Math.max(2, input.diasSemMetrica)}d`

  const ordenados = [...input.snapshots].sort(
    (a, b) => new Date(b.dataSnapshot).getTime() - new Date(a.dataSnapshot).getTime(),
  )
  if ((ordenados[0]?.impressoes ?? 0) === 0) {
    let dias = 0
    for (const s of ordenados) {
      if ((s.impressoes ?? 0) !== 0) break
      dias++
    }
    return `0 IMPRESSÕES · ${dias}d`
  }
  return "OK"
}

export function horasDesde(quando: Date, agora: Date): number {
  return Math.max(0, Math.floor((agora.getTime() - quando.getTime()) / (60 * 60 * 1000)))
}

export function seloUltimaEdicao(input: {
  changeColetado: boolean
  ultimoChangeAt: Date | null
  agora: Date
}): string | null {
  if (!input.changeColetado) return "Não coletado"
  if (!input.ultimoChangeAt) return null
  const horas = horasDesde(input.ultimoChangeAt, input.agora)
  if (horas > 24) return null
  return `Última edição: há ${horas}h`
}

export function campanhaNovaAte7d(dataInicio: Date | null, createdAt: Date, agora: Date): boolean {
  const inicio = dataInicio ?? createdAt
  return agora.getTime() - new Date(inicio).getTime() < 7 * DIA_MS
}

export function diasEntre(a: Date, b: Date): number {
  const da = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate())
  const db = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate())
  return Math.max(0, Math.round((db - da) / DIA_MS))
}
