import type { PrismaClient } from "@prisma/client"
import { sincronizarItemRegraCampanha } from "@/lib/afiliados/fila-ciclo"
import { decimalNum } from "@/lib/afiliados"
import { criarConversorUsd, ehBrl, moedaDoGastoAds } from "@/lib/afiliados/ptax"

/**
 * Regras de teste inicial (ticket 07 — .scratch/afiliados-ciclo-oportunidade-escala).
 *
 * Teto de gasto: 100% da comissão do produto, em USD. Valor em BRL converte
 * pela PTAX de venda antes da comparação. Sem cotação, a regra não dispara
 * tratando real como dólar.
 *
 * Gate de checkout: cresce por faixa e nunca reseta (herança cumulativa):
 * ≤US$40 → 0 · US$40–60 → ≥1 · US$60–80 → ≥2 · US$80–100 → ≥2 (herdado).
 * Ausência de checkout suficiente NÃO cria um segundo teto — é anexada como
 * evidência ao ItemFila do teto (nunca bloqueia o gasto até lá).
 * `checkoutsCount` null continua 0 na regra.
 */

export function tetoTesteUsd(comissaoValorUsd: number): number {
  return comissaoValorUsd
}

export function checkoutsMinimosParaFaixa(comissaoValorUsd: number): number {
  if (comissaoValorUsd <= 40) return 0
  if (comissaoValorUsd <= 60) return 1
  return 2 // 60–80, 80–100 (herdado) e >100 mantêm o mínimo de 2
}

export type AvaliacaoRegraTeste = {
  tetoUsd: number
  tetoAtingido: boolean
  checkoutsMinimos: number
  checkoutsSuficientes: boolean
  /**
   * Alerta de faixa alta: comissão em USD > 100, gasto ≥ 50% do teto
   * (100% da comissão) e ainda sem checkout, sem o teto ter sido atingido.
   */
  alertaFaixaAlta: boolean
}

export function avaliarRegraTeste(input: {
  comissaoValorUsd: number
  gastoAcumuladoUsd: number
  checkoutsCount: number
}): AvaliacaoRegraTeste {
  const tetoUsd = tetoTesteUsd(input.comissaoValorUsd)
  const checkoutsMinimos = checkoutsMinimosParaFaixa(input.comissaoValorUsd)
  const tetoAtingido = input.gastoAcumuladoUsd >= tetoUsd
  const checkoutsSuficientes = input.checkoutsCount >= checkoutsMinimos

  let alertaFaixaAlta = false
  if (input.comissaoValorUsd > 100 && input.checkoutsCount === 0 && tetoUsd > 0) {
    const pct = input.gastoAcumuladoUsd / tetoUsd
    alertaFaixaAlta = pct >= 0.5 && !tetoAtingido
  }

  return { tetoUsd, tetoAtingido, checkoutsMinimos, checkoutsSuficientes, alertaFaixaAlta }
}

/**
 * Avalia a regra de teste para uma Campanha `TESTANDO` e gera `ItemFila`
 * quando aplicável (job/trigger — chamado a cada novo CampanhaSnapshot ou
 * VendaAfiliado relevante). Não-op para campanhas fora de `TESTANDO`.
 */
export async function valoresTesteEmUsd(
  client: PrismaClient,
  input: {
    comissao: number
    moedaComissao: string | null | undefined
    snapshots: Array<{ gasto: number | { toString(): string } | null; dataSnapshot: Date }>
    moedaGasto: string | null | undefined
    agora?: Date
  },
): Promise<{ comissaoUsd: number; gastoUsd: number } | null> {
  const conv = criarConversorUsd(client)
  const agora = input.agora ?? new Date()
  const comissaoUsd = await conv.converter(input.comissao, input.moedaComissao, agora)
  if (comissaoUsd == null) return null
  let gastoUsd = 0
  for (const s of input.snapshots) {
    const gasto = s.gasto != null ? decimalNum(s.gasto) : 0
    const usd = await conv.converter(gasto, input.moedaGasto, s.dataSnapshot)
    if (usd == null) return null
    gastoUsd += usd
  }
  if (ehBrl(input.moedaGasto) && input.snapshots.length === 0) {
    const usd = await conv.converter(0, input.moedaGasto, agora)
    if (usd == null) return null
  }
  return { comissaoUsd, gastoUsd }
}

export async function avaliarRegraTesteCampanha(client: PrismaClient, campanhaId: string): Promise<void> {
  const campanha = await client.campanha.findUnique({
    where: { id: campanhaId },
    select: {
      id: true,
      status: true,
      moeda: true,
      gastoTotalAcumulado: true,
      produto: { select: { comissaoValor: true, moeda: true } },
      contaTrafego: { select: { currencyCode: true } },
      snapshots: { orderBy: { dataSnapshot: "desc" }, select: { checkoutsCount: true, gasto: true, dataSnapshot: true } },
    },
  })
  if (!campanha || campanha.status !== "TESTANDO") return
  if (!campanha.produto || campanha.produto.comissaoValor == null) return // sem comissão cadastrada, regra não tem base pra rodar

  const moedaGasto = moedaDoGastoAds(campanha.contaTrafego?.currencyCode, campanha.moeda)
  const convertidos = await valoresTesteEmUsd(client, {
    comissao: decimalNum(campanha.produto.comissaoValor),
    moedaComissao: campanha.produto.moeda,
    snapshots: campanha.snapshots,
    moedaGasto,
  })
  if (!convertidos) return

  const avaliacao = avaliarRegraTeste({
    comissaoValorUsd: convertidos.comissaoUsd,
    gastoAcumuladoUsd: convertidos.gastoUsd,
    checkoutsCount: campanha.snapshots[0]?.checkoutsCount ?? 0,
  })

  const vendasNaCampanha = await client.vendaAfiliado.count({
    where: { campanhaId, status: { in: ["APROVADA", "PENDENTE"] } },
  })
  const tetoSemVenda = avaliacao.tetoAtingido && vendasNaCampanha === 0

  await sincronizarItemRegraCampanha(client, {
    campanhaId,
    regra: "teste.tetoComissao",
    condicao: tetoSemVenda,
    prioridade: "ALTA",
    resumo: avaliacao.checkoutsSuficientes
      ? `Teto de teste (US$${avaliacao.tetoUsd.toFixed(2)}) atingido sem venda, com checkout suficiente — avaliar keep/kill.`
      : `Teto de teste (US$${avaliacao.tetoUsd.toFixed(2)}) atingido sem venda e SEM checkout suficiente (mínimo ${avaliacao.checkoutsMinimos}) — sinal de baixo desempenho.`,
    evidencia: {
      tetoUsd: avaliacao.tetoUsd,
      checkoutsMinimos: avaliacao.checkoutsMinimos,
      checkoutsSuficientes: avaliacao.checkoutsSuficientes,
      vendasNaCampanha,
    },
  })

  await sincronizarItemRegraCampanha(client, {
    campanhaId,
    regra: "teste.alertaFaixaAlta",
    condicao: avaliacao.alertaFaixaAlta,
    prioridade: "MEDIA",
    resumo: `Comissão high-ticket (>US$100): gasto já passou de 50% do teto (US$${avaliacao.tetoUsd.toFixed(2)}) sem nenhum checkout.`,
  })
}
