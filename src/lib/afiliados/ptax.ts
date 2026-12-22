import type { PrismaClient } from "@prisma/client"
import { decimalNum } from "@/lib/afiliados"

/**
 * PTAX de venda do BCB. Conversão BRL→USD só na leitura (Painel e regras).
 * Sem cotação: devolve null — nunca inventa taxa.
 */

const BCB_DIA =
  "https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarDia(dataCotacao=@dataCotacao)"

export function dataUtc(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

export function formatarDataBcb(d: Date): string {
  const x = dataUtc(d)
  const mm = String(x.getUTCMonth() + 1).padStart(2, "0")
  const dd = String(x.getUTCDate()).padStart(2, "0")
  return `${mm}-${dd}-${x.getUTCFullYear()}`
}

export function converterBrlParaUsd(valorBrl: number, ptaxVenda: number): number {
  return valorBrl / ptaxVenda
}

export function ehBrl(moeda: string | null | undefined): boolean {
  if (!moeda) return false
  const m = moeda.trim().toUpperCase()
  return m === "BRL" || m === "R$" || m === "REAL"
}

export function ehUsd(moeda: string | null | undefined): boolean {
  if (!moeda) return true
  const m = moeda.trim().toUpperCase()
  return m === "USD" || m === "US$" || m === "DOLAR" || m === "DÓLAR"
}

/** Código canônico para comparar moedas (`R$` ≡ `BRL`). */
export function codigoMoedaCanonico(moeda: string | null | undefined): string | null {
  if (!moeda?.trim()) return null
  if (ehBrl(moeda)) return "BRL"
  const m = moeda.trim().toUpperCase()
  if (m === "USD" || m === "US$" || m === "DOLAR" || m === "DÓLAR") return "USD"
  return m
}

/**
 * Moeda do gasto Ads: a conta define o `cost` no Google Ads.
 * `Campanha.moeda` só entra quando a conta não tem `currencyCode`.
 */
export function moedaDoGastoAds(
  currencyCode: string | null | undefined,
  campanhaMoeda: string | null | undefined,
): string | null {
  const conta = currencyCode?.trim() || null
  if (conta) return conta
  return campanhaMoeda?.trim() || null
}

/** True quando a moeda Ads deve gravar/atualizar `Campanha.moeda`. */
export function moedaCampanhaDivergente(
  atual: string | null | undefined,
  ads: string | null | undefined,
): boolean {
  if (!ads?.trim()) return false
  if (!atual?.trim()) return true
  return codigoMoedaCanonico(atual) !== codigoMoedaCanonico(ads)
}

/** Valor inicial do campo Moeda na ficha: persistido, senão conta, senão vazio. */
export function moedaInicialFicha(
  campanhaMoeda: string | null | undefined,
  currencyCode: string | null | undefined,
): string {
  if (campanhaMoeda?.trim()) return campanhaMoeda.trim()
  if (currencyCode?.trim()) return currencyCode.trim()
  return ""
}

type FetchLike = typeof fetch

async function buscarPtaxBcb(data: Date, fetchFn: FetchLike): Promise<number | null> {
  const url = `${BCB_DIA}?@dataCotacao='${formatarDataBcb(data)}'&$format=json&$select=cotacaoVenda,dataHoraCotacao`
  const res = await fetchFn(url)
  if (!res.ok) return null
  const body = (await res.json()) as { value?: Array<{ cotacaoVenda?: number }> }
  const venda = body.value?.[0]?.cotacaoVenda
  return typeof venda === "number" && venda > 0 ? venda : null
}

async function persistir(client: PrismaClient, data: Date, ptaxVenda: number) {
  const dia = dataUtc(data)
  await client.taxaCambioPtax.upsert({
    where: { data: dia },
    update: { ptaxVenda, fonte: "BCB" },
    create: { data: dia, ptaxVenda, fonte: "BCB" },
  })
}

/**
 * Cotação de venda do dia; sábado/domingo/feriado cai na última PTAX
 * disponível (banco, depois BCB até 10 dias atrás).
 */
export async function obterPtaxVenda(
  client: PrismaClient,
  data: Date,
  fetchFn: FetchLike = fetch,
): Promise<{ data: Date; ptaxVenda: number } | null> {
  const dia = dataUtc(data)
  const local = await client.taxaCambioPtax.findUnique({ where: { data: dia } })
  if (local) return { data: dia, ptaxVenda: decimalNum(local.ptaxVenda) }

  try {
    const venda = await buscarPtaxBcb(dia, fetchFn)
    if (venda != null) {
      await persistir(client, dia, venda)
      return { data: dia, ptaxVenda: venda }
    }
  } catch {
    // BCB fora do ar: cai no fallback
  }

  const anterior = await client.taxaCambioPtax.findFirst({
    where: { data: { lte: dia } },
    orderBy: { data: "desc" },
  })
  if (anterior) return { data: dataUtc(anterior.data), ptaxVenda: decimalNum(anterior.ptaxVenda) }

  for (let i = 1; i <= 10; i++) {
    const tentativa = new Date(dia.getTime() - i * 86_400_000)
    try {
      const venda = await buscarPtaxBcb(tentativa, fetchFn)
      if (venda != null) {
        await persistir(client, tentativa, venda)
        return { data: tentativa, ptaxVenda: venda }
      }
    } catch {
      break
    }
  }
  return null
}

export type ConversaoUsd = { usd: number; faltouPtax: boolean }

/** Converte um valor na leitura. BRL sem PTAX fica de fora (usd=0, faltouPtax). */
export async function valorEmUsd(
  client: PrismaClient,
  valor: number,
  moeda: string | null | undefined,
  data: Date,
  fetchFn: FetchLike = fetch,
): Promise<ConversaoUsd> {
  if (!Number.isFinite(valor) || valor === 0) return { usd: 0, faltouPtax: false }
  if (ehUsd(moeda) && !ehBrl(moeda)) return { usd: valor, faltouPtax: false }
  if (!ehBrl(moeda)) return { usd: valor, faltouPtax: false }
  const ptax = await obterPtaxVenda(client, data, fetchFn)
  if (!ptax) return { usd: 0, faltouPtax: true }
  return { usd: converterBrlParaUsd(valor, ptax.ptaxVenda), faltouPtax: false }
}

/** Cache em memória por dia — o Painel converte dezenas de snapshots. */
export function criarConversorUsd(client: PrismaClient, fetchFn: FetchLike = fetch) {
  const cache = new Map<string, { ptaxVenda: number } | null>()
  let faltouPtax = false

  async function ptaxDoDia(data: Date) {
    const key = dataUtc(data).toISOString().slice(0, 10)
    if (cache.has(key)) return cache.get(key) ?? null
    const p = await obterPtaxVenda(client, data, fetchFn)
    cache.set(key, p)
    return p
  }

  return {
    get faltouPtax() {
      return faltouPtax
    },
    async converter(valor: number, moeda: string | null | undefined, data: Date): Promise<number | null> {
      if (!Number.isFinite(valor)) return 0
      if (!ehBrl(moeda)) return valor
      const p = await ptaxDoDia(data)
      if (!p) {
        faltouPtax = true
        return null
      }
      return converterBrlParaUsd(valor, p.ptaxVenda)
    },
  }
}
