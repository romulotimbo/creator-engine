import type { PrismaClient } from "@prisma/client"
import { decimalNum } from "@/lib/afiliados"
import { getLimiar } from "./limiares"
import { despertarFilaAdiada } from "./fila"
import { urlSopsOferta } from "./urls"
import { faseDaOferta, faseEhAtiva, type FaseOferta } from "./oferta-fase"
import { rotinaDoSop, rotinaVencida, sopParaRegra } from "@/lib/sops/gatilho"
import { todayInSaoPaulo } from "./snapshot"
import { criarConversorUsd, moedaDoGastoAds } from "./ptax"
import { tetoTesteUsd } from "./regras/teste"
import { reavaliarCampanhasTestando } from "./regras"
import {
  campanhaNovaAte7d,
  diasEntre,
  nomeExibido,
  revisaoVencida,
  seloUltimaEdicao,
  statusEntregaCampanha,
} from "./painel-hoje"

/**
 * Painel gerencial de Afiliados (afiliados-visao-gerencial, F1).
 *
 * Ordem de prioridade do operador: 1) retorno financeiro, 2) ações nas
 * ofertas ativas, 3) decisão de novas ofertas — mais a saúde dos dados que
 * sustenta os números.
 *
 * ROI = (comissão − gasto) ÷ gasto, mesma convenção dos rollups.
 * - Confirmado: só `VendaAfiliado.status = APROVADA`.
 * - Projetado: APROVADA + PENDENTE × taxa de aprovação da plataforma de
 *   afiliado (90 dias, vendas resolvidas), com fallback em LimiarGlobal.
 * O projetado é só leitura gerencial: NENHUMA regra da Fila o lê.
 *
 * Gasto do período = soma de `CampanhaSnapshot.gasto` com `dataSnapshot` no
 * período (grão diário da ingestão automática). Comissão entra pela data da
 * venda (`VendaAfiliado.data`), não da aprovação.
 */

export const PERIODOS_PAINEL = ["7d", "30d", "mes", "90d"] as const
export type PeriodoPainel = (typeof PERIODOS_PAINEL)[number]

export const PERIODO_PAINEL_LABELS: Record<PeriodoPainel, string> = {
  "7d": "Últimos 7 dias",
  "30d": "Últimos 30 dias",
  mes: "Mês corrente",
  "90d": "Últimos 90 dias",
}

export function parsePeriodoPainel(v: string | null | undefined): PeriodoPainel {
  return (PERIODOS_PAINEL as readonly string[]).includes(v ?? "") ? (v as PeriodoPainel) : "mes"
}

const DIA_MS = 24 * 60 * 60 * 1000

function inicioDoDiaUtc(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

/** Intervalo fechado [inicio, fim] em dias UTC (dataSnapshot é @db.Date). */
export function intervaloPeriodo(periodo: PeriodoPainel, agora: Date): { inicio: Date; fim: Date } {
  const fim = inicioDoDiaUtc(agora)
  if (periodo === "mes") {
    return { inicio: new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1)), fim }
  }
  const dias = periodo === "7d" ? 7 : periodo === "30d" ? 30 : 90
  return { inicio: new Date(fim.getTime() - (dias - 1) * DIA_MS), fim }
}

type Num = number | { toString(): string } | null | undefined
function n(v: Num): number {
  return v == null ? 0 : decimalNum(v)
}

// ── Taxa de aprovação ────────────────────────────────────────────────────────

export type TaxaAprovacao = { taxa: number; origem: "historica" | "padrao"; amostra: number }

const RESOLVIDAS = ["APROVADA", "CANCELADA", "ESTORNADA"] as const

/**
 * Aprovadas ÷ resolvidas (aprovadas + canceladas + estornadas). Estorno
 * tardio conta contra. Abaixo da amostra mínima usa o padrão configurado.
 */
export function calcularTaxaAprovacao(
  statusVendas: string[],
  opts: { padrao: number; amostraMin: number },
): TaxaAprovacao {
  const resolvidas = statusVendas.filter((s) => (RESOLVIDAS as readonly string[]).includes(s))
  if (resolvidas.length < opts.amostraMin) {
    return { taxa: opts.padrao, origem: "padrao", amostra: resolvidas.length }
  }
  const aprovadas = resolvidas.filter((s) => s === "APROVADA").length
  return { taxa: aprovadas / resolvidas.length, origem: "historica", amostra: resolvidas.length }
}

export function taxasPorPlataforma(
  vendas: Array<{ plataformaAfil: string; status: string }>,
  opts: { padrao: number; amostraMin: number },
): Record<string, TaxaAprovacao> {
  const porPlataforma = new Map<string, string[]>()
  for (const v of vendas) {
    const lista = porPlataforma.get(v.plataformaAfil) ?? []
    lista.push(v.status)
    porPlataforma.set(v.plataformaAfil, lista)
  }
  const out: Record<string, TaxaAprovacao> = {}
  for (const [plataforma, status] of porPlataforma) out[plataforma] = calcularTaxaAprovacao(status, opts)
  return out
}

// ── Retorno ──────────────────────────────────────────────────────────────────

export type ResumoRetorno = {
  gasto: number
  comissaoAprovada: number
  comissaoPendente: number
  comissaoEstornada: number
  comissaoProjetada: number
  vendasAprovadas: number
  vendasPendentes: number
  lucro: number
  cpaReal: number | null
  roiConfirmado: number | null
  roiProjetado: number | null
}

export function retornoVazio(): ResumoRetorno {
  return {
    gasto: 0,
    comissaoAprovada: 0,
    comissaoPendente: 0,
    comissaoEstornada: 0,
    comissaoProjetada: 0,
    vendasAprovadas: 0,
    vendasPendentes: 0,
    lucro: 0,
    cpaReal: null,
    roiConfirmado: null,
    roiProjetado: null,
  }
}

export type VendaPainel = {
  campanhaId: string | null
  produtoId: string | null
  plataformaAfil: string
  status: string
  valorComissao: Num
}

/** Venda da oferta ativa: produto da oferta ou campanha dela, mesmo sem campanhaId. */
export function vendaEntraNoRetornoDaOferta(
  venda: { produtoId: string | null; campanhaId: string | null },
  produtoId: string,
  campanhaIds: Set<string>,
): boolean {
  return venda.produtoId === produtoId || (!!venda.campanhaId && campanhaIds.has(venda.campanhaId))
}

/** Soma gasto e vendas num resumo; vendas canceladas/estornadas não entram. */
export function resumirRetorno(
  gasto: number,
  vendas: VendaPainel[],
  taxas: Record<string, TaxaAprovacao>,
  taxaPadrao: number,
): ResumoRetorno {
  const r = retornoVazio()
  r.gasto = gasto
  for (const v of vendas) {
    const valor = n(v.valorComissao)
    if (v.status === "APROVADA") {
      r.comissaoAprovada += valor
      r.vendasAprovadas++
    } else if (v.status === "PENDENTE") {
      r.comissaoPendente += valor
      r.vendasPendentes++
      r.comissaoProjetada += valor * (taxas[v.plataformaAfil]?.taxa ?? taxaPadrao)
    } else if (v.status === "ESTORNADA") {
      r.comissaoEstornada += valor
    }
  }
  r.comissaoProjetada += r.comissaoAprovada
  r.lucro = r.comissaoAprovada - gasto
  r.cpaReal = r.vendasAprovadas > 0 ? gasto / r.vendasAprovadas : null
  r.roiConfirmado = gasto > 0 ? (r.comissaoAprovada - gasto) / gasto : null
  r.roiProjetado = gasto > 0 ? (r.comissaoProjetada - gasto) / gasto : null
  return r
}

export type CampanhaRetornoInput = { id: string; status: string; gastoPeriodo: number }

/**
 * Total + recortes por fase atual da campanha (teste × escala). Venda sem
 * campanha atribuída entra só no total — sinal de subid ausente.
 */
export function agregarRetorno(
  campanhas: CampanhaRetornoInput[],
  vendas: VendaPainel[],
  taxas: Record<string, TaxaAprovacao>,
  taxaPadrao: number,
): { total: ResumoRetorno; teste: ResumoRetorno; escala: ResumoRetorno; vendasSemCampanha: number } {
  const statusPorCampanha = new Map(campanhas.map((c) => [c.id, c.status]))
  const gastoPorStatus = (s: string) =>
    campanhas.filter((c) => c.status === s).reduce((acc, c) => acc + c.gastoPeriodo, 0)
  const vendasPorStatus = (s: string) => vendas.filter((v) => v.campanhaId && statusPorCampanha.get(v.campanhaId) === s)

  const gastoTotal = campanhas.reduce((acc, c) => acc + c.gastoPeriodo, 0)
  return {
    total: resumirRetorno(gastoTotal, vendas, taxas, taxaPadrao),
    teste: resumirRetorno(gastoPorStatus("TESTANDO"), vendasPorStatus("TESTANDO"), taxas, taxaPadrao),
    escala: resumirRetorno(gastoPorStatus("ESCALANDO"), vendasPorStatus("ESCALANDO"), taxas, taxaPadrao),
    vendasSemCampanha: vendas.filter((v) => !v.campanhaId).length,
  }
}

// ── Saúde dos dados ──────────────────────────────────────────────────────────

/**
 * Gasto registrado depois que a campanha foi pausada/encerrada no Creator
 * Engine — o app não escreve no Google Ads, então isso indica que a pausa
 * não foi replicada lá. `desde` = data da última transição para o status atual.
 */
export function gastoAposPausa(
  campanha: { status: string },
  desde: Date | null,
  snapshots: Array<{ dataSnapshot: Date; gasto: Num }>,
): number {
  if (campanha.status !== "PAUSADO" && campanha.status !== "ENCERRADO") return 0
  if (!desde) return 0
  // dia seguinte ao da pausa: o próprio dia pode ter gasto legítimo antes dela
  const corte = inicioDoDiaUtc(desde).getTime() + DIA_MS
  return snapshots
    .filter((s) => new Date(s.dataSnapshot).getTime() >= corte)
    .reduce((acc, s) => acc + n(s.gasto), 0)
}

export type OrigemAtividade = "snapshot" | "indice"

/**
 * Atividade mais recente da campanha para a Saúde dos dados: o maior entre o
 * último `CampanhaSnapshot.dataSnapshot` (já é dia) e o dia civil em
 * America/Sao_Paulo da última `IndiceCampanhaLinha.capturadaEm` com
 * `origem = MANUAL`. Empate fica com o snapshot. Linha `COLETA` não conta.
 * Linha de índice conta só aqui, nunca nas regras.
 */
export function atividadeMaisRecente(
  ultimoSnapshot: Date | null,
  ultimaLinhaIndice: Date | null,
): { data: Date; origem: OrigemAtividade } | null {
  const snap = ultimoSnapshot ? inicioDoDiaUtc(new Date(ultimoSnapshot)) : null
  const indice = ultimaLinhaIndice ? todayInSaoPaulo(new Date(ultimaLinhaIndice)) : null
  if (snap && (!indice || snap.getTime() >= indice.getTime())) return { data: snap, origem: "snapshot" }
  if (indice) return { data: indice, origem: "indice" }
  return null
}

/**
 * Campanha no ar sem atividade (snapshot ou linha de índice MANUAL — ver
 * `atividadeMaisRecente`) dos últimos `dias` dias: ingestão parada/atrasada e
 * ninguém registrou nada.
 */
export function snapshotAtrasado(
  campanha: { status: string; dataInicio: Date | null; createdAt: Date },
  ultimoSnapshot: Date | null,
  agora: Date,
  dias = 2,
): boolean {
  if (campanha.status !== "TESTANDO" && campanha.status !== "ESCALANDO") return false
  const limite = inicioDoDiaUtc(agora).getTime() - dias * DIA_MS
  if (ultimoSnapshot) return new Date(ultimoSnapshot).getTime() < limite
  const inicio = campanha.dataInicio ?? campanha.createdAt
  return new Date(inicio).getTime() < limite
}

/**
 * Chip Políticas/Reprovações Ads: só campanha no ar (`TESTANDO`/`ESCALANDO`)
 * com primary LIMITED/NOT_ELIGIBLE ou anúncio limitado/reprovado.
 * Recorte pelo status operacional do Creator Engine, não pelo Ads.
 */
export function campanhaEntraPoliticasAds(campanha: {
  status: string
  adsPrimaryStatus: string | null
  adsAdCompliance: unknown
}): boolean {
  if (campanha.status !== "TESTANDO" && campanha.status !== "ESCALANDO") return false
  const p = (campanha.adsPrimaryStatus ?? "").toUpperCase()
  const comp = campanha.adsAdCompliance as { approved_limited_count?: number; disapproved_count?: number } | null
  return p === "LIMITED" || p === "NOT_ELIGIBLE" || (comp?.approved_limited_count ?? 0) > 0 || (comp?.disapproved_count ?? 0) > 0
}

// ── Loader ───────────────────────────────────────────────────────────────────

export const DIAS_VENDA_PENDENTE_ANTIGA = 30

export type JanelaPlacar = "ontem" | "7d" | "mes"

export type ItemFilaPainel = {
  id: string
  tipoAlvo: string
  alvoId: string
  alvoLabel: string
  regra: string
  prioridade: string
  resumo: string
  status: string
  evidencia: Record<string, unknown> | null
  createdAt: string
  sop: { titulo: string; href: string } | null
  seloEdicao: string | null
}

export type CampanhaAtivaPainel = {
  id: string
  nome: string
  status: string
  gastoPeriodo: number
  gastoAcumuladoUsd: number | null
  tetoUsd: number | null
  comissaoUsd: number | null
  checkoutsCount: number | null
  selo7d: boolean
  statusEntrega: string
  seloEdicao: string | null
}

export type OfertaAtivaPainel = {
  id: string
  nome: string
  nomeBruto: string
  fase: FaseOferta
  produtoId: string
  produtoStatus: string
  comissaoUsd: number | null
  comissaoAlta: boolean
  retorno: ResumoRetorno
  campanhas: CampanhaAtivaPainel[]
  itensFila: ItemFilaPainel[]
}

export type NovaOfertaPainel = {
  id: string
  nome: string
  nomeBruto: string
  fase: FaseOferta
  score: number
  comissaoValor: number | null
  brandBiddingPermitido: boolean | null
  nextReviewAt: string | null
  revisaoVencida: boolean
}

export type PlacarJanela = {
  janela: JanelaPlacar
  inicio: string
  fim: string
  retorno: ReturnType<typeof agregarRetorno>
  mostrarEscala: boolean
}

export type PainelAfiliados = {
  periodo: PeriodoPainel
  inicio: string
  fim: string
  retorno: ReturnType<typeof agregarRetorno>
  placar: PlacarJanela[]
  analise: { periodo: PeriodoPainel; retorno: ReturnType<typeof agregarRetorno> } | null
  taxas: Record<string, TaxaAprovacao>
  taxaPadrao: number
  faltouPtax: boolean
  ofertasAtivas: OfertaAtivaPainel[]
  filaDoDia: ItemFilaPainel[]
  novasOfertas: NovaOfertaPainel[]
  revisoesVencidas: number
  ofertasEmTeste: number
  limiteOfertasEmTeste: number
  carteiraCheia: boolean
  rotinas: Array<{ sopId: string; titulo: string; rotina: "DIARIA" | "SEMANAL" | "MENSAL"; ultimaConclusao: string | null; vencida: boolean }>
  rotinaDiaria: {
    sopId: string
    titulo: string
    passos: Array<{ id: string; titulo: string; ordem: number }>
    execucaoId: string | null
    passosConcluidos: string[]
    vencida: boolean
  } | null
  saude: {
    naoReconciliados: number
    divergencias: Array<{ campanhaId: string; nome: string; status: string; gasto: number }>
    snapshotsAtrasados: Array<{
      campanhaId: string
      nome: string
      ultimaAtividade: string | null
      origemAtividade: OrigemAtividade | null
    }>
    vendasPendentesAntigas: number
    vendasSemCampanha: number
    sync: {
      status: string | null
      capturedAt: string | null
      atrasado: boolean
      resourcesCollected: string[]
      complianceColetado: boolean
      changeColetado: boolean
      termosColetados: boolean
    }
    politicas: Array<{ campanhaId: string; nome: string; primaryStatus: string | null }>
    politicasNaoColetado: boolean
  }
}

const PRIORIDADE_ORDEM: Record<string, number> = { ALTA: 0, MEDIA: 1, BAIXA: 2 }

function janelaOntem(agora: Date): { inicio: Date; fim: Date } {
  const hoje = todayInSaoPaulo(agora)
  const ontem = new Date(hoje.getTime() - DIA_MS)
  return { inicio: ontem, fim: ontem }
}

export async function carregarPainel(
  client: PrismaClient,
  opts: { periodo: PeriodoPainel; agora?: Date },
): Promise<PainelAfiliados> {
  const agora = opts.agora ?? new Date()
  const analisePedida = opts.periodo === "30d" || opts.periodo === "90d"
  const { inicio, fim } = intervaloPeriodo(analisePedida ? opts.periodo : "mes", agora)

  const [taxaPadrao, amostraMin, limiteTeste, comissaoAltaUsd, syncAtrasoHoras] = await Promise.all([
    getLimiar(client, "afiliados.taxaAprovacaoPadrao"),
    getLimiar(client, "afiliados.taxaAprovacaoAmostraMin"),
    getLimiar(client, "afiliados.limiteOfertasEmTeste"),
    getLimiar(client, "afiliados.comissaoAltaUsd"),
    getLimiar(client, "afiliados.syncAtrasoHoras"),
  ])

  const sopsComGatilho = await client.sop.findMany({
    where: { gatilho: { not: null }, status: { not: "DEPRECIADO" } },
    select: {
      id: true,
      titulo: true,
      gatilho: true,
      passos: { orderBy: { ordem: "asc" }, select: { id: true, titulo: true, ordem: true } },
      execucoes: {
        orderBy: { iniciadaEm: "desc" },
        take: 8,
        select: { id: true, status: true, concluidaEm: true, iniciadaEm: true, passosConcluidos: true },
      },
    },
  })

  await despertarFilaAdiada(client, agora)
  await reavaliarCampanhasTestando(client)

  const conv = criarConversorUsd(client)

  const [
    campanhas,
    vendas90dFull,
    vendas90d,
    ultimosSnapshots,
    ultimasLinhasIndice,
    ofertas,
    produtosOrfaos,
    itensFila,
    naoReconciliados,
    vendasPendentesAntigas,
    ultimoSync,
  ] = await Promise.all([
    client.campanha.findMany({
      select: {
        id: true,
        nomeCampanhaGoogleAds: true,
        status: true,
        dataInicio: true,
        createdAt: true,
        updatedAt: true,
        produtoId: true,
        moeda: true,
        adsPrimaryStatus: true,
        adsAdCompliance: true,
        gastoTotalAcumulado: true,
        contaTrafego: { select: { currencyCode: true } },
        snapshots: {
          select: { dataSnapshot: true, gasto: true, impressoes: true, checkoutsCount: true },
        },
        statusLogs: { orderBy: { data: "desc" }, take: 1, select: { statusNovo: true, data: true } },
        changeEvents: { orderBy: { changedAt: "desc" }, take: 1, select: { changedAt: true } },
      },
    }),
    client.vendaAfiliado.findMany({
      where: { data: { gte: new Date(agora.getTime() - 90 * DIA_MS) } },
      select: { campanhaId: true, produtoId: true, plataformaAfil: true, status: true, valorComissao: true, data: true },
    }),
    client.vendaAfiliado.findMany({
      where: { data: { gte: new Date(agora.getTime() - 90 * DIA_MS) }, status: { in: [...RESOLVIDAS] } },
      select: { plataformaAfil: true, status: true },
    }),
    client.campanhaSnapshot.groupBy({ by: ["campanhaId"], _max: { dataSnapshot: true } }),
    client.indiceCampanha.findMany({
      where: { campanha: { status: { in: ["TESTANDO", "ESCALANDO"] } }, linhas: { some: {} } },
      select: {
        campanhaId: true,
        linhas: {
          where: { origem: "MANUAL" },
          orderBy: { capturadaEm: "desc" },
          take: 1,
          select: { capturadaEm: true },
        },
      },
    }),
    client.ofertaDecisao.findMany({
      select: {
        id: true,
        nome: true,
        nomeCurto: true,
        statusDecisao: true,
        scoreCalculado: true,
        comissaoValor: true,
        brandBiddingPermitido: true,
        nextReviewAt: true,
        produtosGerados: {
          select: {
            id: true,
            nome: true,
            nomeCurto: true,
            status: true,
            nextReviewAt: true,
            comissaoValor: true,
            moeda: true,
            campanhas: { select: { id: true, status: true } },
          },
        },
      },
    }),
    client.produtoAfiliado.findMany({
      where: { ofertaDecisaoId: null },
      select: {
        id: true,
        nome: true,
        nomeCurto: true,
        status: true,
        nextReviewAt: true,
        comissaoValor: true,
        moeda: true,
        campanhas: { select: { id: true, status: true } },
      },
    }),
    client.itemFila.findMany({
      where: { status: "ABERTO" },
      orderBy: { createdAt: "desc" },
    }),
    client.campanhaNaoReconciliada.count({ where: { resolvidoEm: null } }),
    client.vendaAfiliado.count({
      where: { status: "PENDENTE", data: { lt: new Date(agora.getTime() - DIA_MS * DIAS_VENDA_PENDENTE_ANTIGA) } },
    }),
    client.adsSyncRun.findFirst({ orderBy: { capturedAt: "desc" } }),
  ])

  const taxas = taxasPorPlataforma(vendas90d, { padrao: taxaPadrao, amostraMin })
  const produtoMoeda = new Map<string, string | null>()
  for (const o of ofertas) {
    for (const p of o.produtosGerados) produtoMoeda.set(p.id, p.moeda)
  }
  for (const p of produtosOrfaos) produtoMoeda.set(p.id, p.moeda)

  const campanhaPorId = new Map(campanhas.map((c) => [c.id, c]))
  const ofertaPorProduto = new Map<string, string>()
  for (const o of ofertas) {
    for (const p of o.produtosGerados) ofertaPorProduto.set(p.id, o.id)
  }
  for (const p of produtosOrfaos) ofertaPorProduto.set(p.id, p.id)

  function hrefSopDoItem(item: { tipoAlvo: string; alvoId: string; regra: string }): string | null {
    const sop = sopParaRegra(sopsComGatilho, item.regra)
    if (!sop) return null
    if (item.tipoAlvo === "OFERTA") return urlSopsOferta(item.alvoId)
    const campanha = campanhaPorId.get(item.alvoId)
    const ofertaId = campanha ? ofertaPorProduto.get(campanha.produtoId) : null
    return ofertaId ? urlSopsOferta(ofertaId, item.alvoId) : urlSopsOferta(item.alvoId)
  }

  async function gastoUsdNoIntervalo(campanhaId: string, ini: Date, fimInc: Date): Promise<number> {
    const c = campanhaPorId.get(campanhaId)
    if (!c) return 0
    const moeda = moedaDoGastoAds(c.contaTrafego?.currencyCode, c.moeda)
    const fimEx = new Date(fimInc.getTime() + DIA_MS)
    let total = 0
    for (const s of c.snapshots) {
      const d = new Date(s.dataSnapshot)
      if (d.getTime() < ini.getTime() || d.getTime() >= fimEx.getTime()) continue
      const usd = await conv.converter(n(s.gasto), moeda, d)
      if (usd != null) total += usd
    }
    return total
  }

  async function vendasUsdNoIntervalo(ini: Date, fimInc: Date) {
    const fimEx = new Date(fimInc.getTime() + DIA_MS)
    const out: Array<VendaPainel & { data: Date }> = []
    for (const v of vendas90dFull) {
      const d = new Date(v.data)
      if (d.getTime() < ini.getTime() || d.getTime() >= fimEx.getTime()) continue
      const moeda = (v.produtoId && produtoMoeda.get(v.produtoId)) || null
      const usd = await conv.converter(n(v.valorComissao), moeda, d)
      if (usd == null) continue
      out.push({ ...v, valorComissao: usd, data: d })
    }
    return out
  }

  async function retornoDaJanela(ini: Date, fimInc: Date) {
    const vendas = await vendasUsdNoIntervalo(ini, fimInc)
    const camps = []
    for (const c of campanhas) {
      camps.push({ id: c.id, status: c.status, gastoPeriodo: await gastoUsdNoIntervalo(c.id, ini, fimInc) })
    }
    return agregarRetorno(camps, vendas, taxas, taxaPadrao)
  }

  const ontem = janelaOntem(agora)
  const j7 = intervaloPeriodo("7d", agora)
  const jMes = intervaloPeriodo("mes", agora)
  const placar: PlacarJanela[] = []
  for (const [janela, iv] of [
    ["ontem", ontem],
    ["7d", j7],
    ["mes", jMes],
  ] as const) {
    const retornoJ = await retornoDaJanela(iv.inicio, iv.fim)
    placar.push({
      janela,
      inicio: iv.inicio.toISOString(),
      fim: iv.fim.toISOString(),
      retorno: retornoJ,
      mostrarEscala: retornoJ.escala.gasto > 0 || retornoJ.escala.comissaoAprovada > 0 || retornoJ.escala.comissaoPendente > 0,
    })
  }

  const retorno = placar.find((p) => p.janela === "mes")!.retorno
  const analise = analisePedida
    ? { periodo: opts.periodo, retorno: await retornoDaJanela(inicio, fim) }
    : null

  const resources = ultimoSync?.resourcesCollected ?? []
  const complianceColetado = resources.includes("ad_group_ad")
  const changeColetado = resources.includes("change_event")
  const termosColetados = resources.includes("search_term_view")
  const syncCaptured = ultimoSync?.capturedAt ?? null
  const horasSync = syncCaptured ? (agora.getTime() - syncCaptured.getTime()) / 3_600_000 : Infinity
  const syncAtrasado = !ultimoSync || horasSync > syncAtrasoHoras

  type ProdutoUnidade = {
    id: string
    nome: string
    nomeCurto: string | null
    status: string
    nextReviewAt: Date | null
    comissaoValor: { toString(): string } | number | null
    moeda: string | null
    campanhas: Array<{ id: string; status: string }>
  }
  type OfertaUnidade = {
    id: string
    nome: string
    nomeCurto: string | null
    fase: FaseOferta
    score: number
    comissaoValor: number | null
    brandBiddingPermitido: boolean | null
    nextReviewAt: Date | null
    produto: ProdutoUnidade | null
  }
  const unidades: OfertaUnidade[] = [
    ...ofertas.map((o) => {
      const produto = (o.produtosGerados[0] ?? null) as ProdutoUnidade | null
      return {
        id: o.id,
        nome: o.nome,
        nomeCurto: o.nomeCurto,
        fase: faseDaOferta({ statusDecisao: o.statusDecisao, produto }),
        score: o.scoreCalculado,
        comissaoValor: o.comissaoValor != null ? n(o.comissaoValor) : produto?.comissaoValor != null ? n(produto.comissaoValor) : null,
        brandBiddingPermitido: o.brandBiddingPermitido,
        nextReviewAt: o.nextReviewAt,
        produto,
      }
    }),
    ...produtosOrfaos.map((p) => ({
      id: p.id,
      nome: p.nome,
      nomeCurto: p.nomeCurto,
      fase: faseDaOferta({ produto: p }),
      score: 0,
      comissaoValor: p.comissaoValor != null ? n(p.comissaoValor) : null,
      brandBiddingPermitido: null,
      nextReviewAt: p.nextReviewAt,
      produto: p as ProdutoUnidade,
    })),
  ]

  const itensPorCampanha = new Map<string, typeof itensFila>()
  for (const item of itensFila) {
    if (item.tipoAlvo !== "CAMPANHA") continue
    const lista = itensPorCampanha.get(item.alvoId) ?? []
    lista.push(item)
    itensPorCampanha.set(item.alvoId, lista)
  }

  const ultimoSnapshotPorCampanha = new Map(ultimosSnapshots.map((s) => [s.campanhaId, s._max.dataSnapshot]))
  const ultimaLinhaIndicePorCampanha = new Map<string, Date>()
  for (const i of ultimasLinhasIndice) {
    const d = i.linhas[0]?.capturadaEm
    const atual = ultimaLinhaIndicePorCampanha.get(i.campanhaId)
    if (d && (!atual || d > atual)) ultimaLinhaIndicePorCampanha.set(i.campanhaId, d)
  }

  function seloDaCampanha(campanhaId: string): string | null {
    const c = campanhaPorId.get(campanhaId)
    return seloUltimaEdicao({
      changeColetado,
      ultimoChangeAt: c?.changeEvents[0]?.changedAt ?? null,
      agora,
    })
  }

  const mesIni = jMes.inicio
  const ofertasAtivas: OfertaAtivaPainel[] = []
  for (const u of unidades.filter((x) => x.produto && faseEhAtiva(x.fase))) {
    const produto = u.produto!
    const ids = new Set(produto.campanhas.map((c) => c.id))
    let gasto = 0
    for (const id of ids) gasto += await gastoUsdNoIntervalo(id, mesIni, jMes.fim)
    const vendas = (await vendasUsdNoIntervalo(mesIni, jMes.fim)).filter((v) =>
      vendaEntraNoRetornoDaOferta(v, produto.id, ids),
    )
    const comissaoBruta = produto.comissaoValor != null ? n(produto.comissaoValor) : u.comissaoValor
    const comissaoUsd =
      comissaoBruta == null ? null : await conv.converter(comissaoBruta, produto.moeda, agora)
    const itens = produto.campanhas
      .flatMap((c) => itensPorCampanha.get(c.id) ?? [])
      .sort((a, b) => PRIORIDADE_ORDEM[a.prioridade] - PRIORIDADE_ORDEM[b.prioridade])

    const campanhasUi: CampanhaAtivaPainel[] = []
    for (const c of produto.campanhas.filter((x) => x.status === "TESTANDO" || x.status === "ESCALANDO")) {
      const full = campanhaPorId.get(c.id)
      const snaps = full?.snapshots ?? []
      const ultimo = [...snaps].sort((a, b) => new Date(b.dataSnapshot).getTime() - new Date(a.dataSnapshot).getTime())[0]
      const atividade = atividadeMaisRecente(
        ultimoSnapshotPorCampanha.get(c.id) ?? null,
        ultimaLinhaIndicePorCampanha.get(c.id) ?? null,
      )
      const atrasada = full ? snapshotAtrasado(full, atividade?.data ?? null, agora) : false
      let gastoAcum = 0
      let gastoOk = true
      const moedaGasto = moedaDoGastoAds(full?.contaTrafego?.currencyCode, full?.moeda)
      for (const s of snaps) {
        const usd = await conv.converter(n(s.gasto), moedaGasto, new Date(s.dataSnapshot))
        if (usd == null) {
          gastoOk = false
          break
        }
        gastoAcum += usd
      }
      campanhasUi.push({
        id: c.id,
        nome: full?.nomeCampanhaGoogleAds ?? c.id,
        status: c.status,
        gastoPeriodo: await gastoUsdNoIntervalo(c.id, mesIni, jMes.fim),
        gastoAcumuladoUsd: gastoOk ? gastoAcum : null,
        tetoUsd: comissaoUsd != null ? tetoTesteUsd(comissaoUsd) : null,
        comissaoUsd,
        checkoutsCount: ultimo ? ultimo.checkoutsCount : null,
        selo7d: full ? campanhaNovaAte7d(full.dataInicio, full.createdAt, agora) : false,
        statusEntrega: full
          ? statusEntregaCampanha({
              adsPrimaryStatus: full.adsPrimaryStatus,
              adsAdCompliance: full.adsAdCompliance,
              complianceColetado,
              snapshots: snaps.map((s) => ({ dataSnapshot: new Date(s.dataSnapshot), impressoes: s.impressoes })),
              dataInicio: full.dataInicio,
              createdAt: full.createdAt,
              agora,
              atividadeAtrasada: atrasada,
              diasSemMetrica: atividade ? diasEntre(atividade.data, todayInSaoPaulo(agora)) : 2,
            })
          : "Não coletado",
        seloEdicao: seloDaCampanha(c.id),
      })
    }

    ofertasAtivas.push({
      id: u.id,
      nome: nomeExibido(u.nomeCurto ?? produto.nomeCurto, u.nome),
      nomeBruto: u.nome,
      fase: u.fase,
      produtoId: produto.id,
      produtoStatus: produto.status,
      comissaoUsd,
      comissaoAlta: comissaoUsd != null && comissaoUsd >= comissaoAltaUsd,
      retorno: resumirRetorno(gasto, vendas, taxas, taxaPadrao),
      campanhas: campanhasUi,
      itensFila: itens.map((i) => ({
        id: i.id,
        tipoAlvo: i.tipoAlvo,
        alvoId: i.alvoId,
        alvoLabel: campanhaPorId.get(i.alvoId)?.nomeCampanhaGoogleAds ?? i.alvoId,
        regra: i.regra,
        prioridade: i.prioridade,
        resumo: i.resumo,
        status: i.status,
        evidencia: i.evidencia as Record<string, unknown> | null,
        createdAt: i.createdAt.toISOString(),
        sop: (() => {
          const sop = sopParaRegra(sopsComGatilho, i.regra)
          const href = hrefSopDoItem(i)
          return sop && href ? { titulo: sop.titulo, href } : null
        })(),
        seloEdicao: i.tipoAlvo === "CAMPANHA" ? seloDaCampanha(i.alvoId) : null,
      })),
    })
  }
  ofertasAtivas.sort((a, b) => {
    const pa = Math.min(...a.itensFila.map((i) => PRIORIDADE_ORDEM[i.prioridade]), 9)
    const pb = Math.min(...b.itensFila.map((i) => PRIORIDADE_ORDEM[i.prioridade]), 9)
    return pa - pb || b.retorno.gasto - a.retorno.gasto
  })

  const filaDoDia: ItemFilaPainel[] = itensFila
    .slice()
    .sort((a, b) => PRIORIDADE_ORDEM[a.prioridade] - PRIORIDADE_ORDEM[b.prioridade])
    .map((i) => ({
      id: i.id,
      tipoAlvo: i.tipoAlvo,
      alvoId: i.alvoId,
      alvoLabel: campanhaPorId.get(i.alvoId)?.nomeCampanhaGoogleAds ?? i.alvoId,
      regra: i.regra,
      prioridade: i.prioridade,
      resumo: i.resumo,
      status: i.status,
      evidencia: i.evidencia as Record<string, unknown> | null,
      createdAt: i.createdAt.toISOString(),
      sop: (() => {
        const sop = sopParaRegra(sopsComGatilho, i.regra)
        const href = hrefSopDoItem(i)
        return sop && href ? { titulo: sop.titulo, href } : null
      })(),
      seloEdicao: i.tipoAlvo === "CAMPANHA" ? seloDaCampanha(i.alvoId) : changeColetado ? null : "Não coletado",
    }))

  const radarUnidades = unidades.filter((u) => u.fase === "GARIMPO" || u.fase === "ANALISE" || u.fase === "APROVADA")
  const novasTodas: NovaOfertaPainel[] = radarUnidades
    .map((u) => ({
      id: u.id,
      nome: nomeExibido(u.nomeCurto ?? u.produto?.nomeCurto, u.nome),
      nomeBruto: u.nome,
      fase: u.fase,
      score: u.score,
      comissaoValor: u.comissaoValor,
      brandBiddingPermitido: u.brandBiddingPermitido,
      nextReviewAt: u.nextReviewAt?.toISOString() ?? null,
      revisaoVencida: revisaoVencida(u.nextReviewAt, agora),
    }))
    .sort((a, b) => {
      if (a.revisaoVencida !== b.revisaoVencida) return Number(b.revisaoVencida) - Number(a.revisaoVencida)
      if (b.score !== a.score) return b.score - a.score
      const ba = a.brandBiddingPermitido == null ? 0 : 1
      const bb = b.brandBiddingPermitido == null ? 0 : 1
      if (bb !== ba) return bb - ba
      return Number((b.comissaoValor ?? 0) >= comissaoAltaUsd) - Number((a.comissaoValor ?? 0) >= comissaoAltaUsd)
    })

  const revisoesVencidas = novasTodas.filter((o) => o.revisaoVencida).length
  const ofertasEmTeste = unidades.filter((u) => u.fase === "TESTE").length
  const carteiraCheia = ofertasEmTeste >= limiteTeste
  const novasOfertas = carteiraCheia ? [] : novasTodas.slice(0, 3)

  const divergencias = campanhas
    .map((c) => {
      const log = c.statusLogs[0]
      const desde = log && log.statusNovo === c.status ? log.data : c.updatedAt
      return { c, gasto: gastoAposPausa(c, desde, c.snapshots) }
    })
    .filter(({ gasto }) => gasto > 0)
    .map(({ c, gasto }) => ({ campanhaId: c.id, nome: c.nomeCampanhaGoogleAds, status: c.status, gasto }))

  const snapshotsAtrasados = campanhas
    .map((c) => ({
      c,
      atividade: atividadeMaisRecente(
        ultimoSnapshotPorCampanha.get(c.id) ?? null,
        ultimaLinhaIndicePorCampanha.get(c.id) ?? null,
      ),
    }))
    .filter(({ c, atividade }) => snapshotAtrasado(c, atividade?.data ?? null, agora))
    .map(({ c, atividade }) => ({
      campanhaId: c.id,
      nome: c.nomeCampanhaGoogleAds,
      ultimaAtividade: atividade?.data.toISOString() ?? null,
      origemAtividade: atividade?.origem ?? null,
    }))

  const politicas = campanhas
    .filter((c) => campanhaEntraPoliticasAds(c))
    .map((c) => ({ campanhaId: c.id, nome: c.nomeCampanhaGoogleAds, primaryStatus: c.adsPrimaryStatus }))

  const rotinas = sopsComGatilho.flatMap((s) => {
    const r = rotinaDoSop(s.gatilho)
    if (!r || r.tipo !== "rotina") return []
    const ultima = s.execucoes.find((e) => e.status === "concluida")?.concluidaEm ?? null
    return [
      {
        sopId: s.id,
        titulo: s.titulo,
        rotina: r.valor,
        ultimaConclusao: ultima?.toISOString() ?? null,
        vencida: rotinaVencida(r.valor, ultima, agora),
      },
    ]
  })

  const sopDiaria = sopsComGatilho.find((s) => rotinaDoSop(s.gatilho)?.valor === "DIARIA")
  const inicioHojeUtc = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate())
  const execHoje = sopDiaria?.execucoes.find((e) => e.iniciadaEm.getTime() >= inicioHojeUtc) ?? null
  const rotinaDiaria = sopDiaria
    ? {
        sopId: sopDiaria.id,
        titulo: sopDiaria.titulo,
        passos: sopDiaria.passos,
        execucaoId: execHoje?.id ?? null,
        passosConcluidos: Array.isArray(execHoje?.passosConcluidos) ? (execHoje!.passosConcluidos as string[]) : [],
        vencida: rotinaVencida("DIARIA", sopDiaria.execucoes.find((e) => e.status === "concluida")?.concluidaEm ?? null, agora),
      }
    : null

  return {
    periodo: opts.periodo,
    inicio: inicio.toISOString(),
    fim: fim.toISOString(),
    retorno,
    placar,
    analise,
    taxas,
    taxaPadrao,
    faltouPtax: conv.faltouPtax,
    ofertasAtivas,
    filaDoDia,
    novasOfertas,
    revisoesVencidas,
    ofertasEmTeste,
    limiteOfertasEmTeste: limiteTeste,
    carteiraCheia,
    rotinas,
    rotinaDiaria,
    saude: {
      naoReconciliados,
      divergencias,
      snapshotsAtrasados,
      vendasPendentesAntigas,
      vendasSemCampanha: retorno.vendasSemCampanha,
      sync: {
        status: ultimoSync?.status ?? null,
        capturedAt: syncCaptured?.toISOString() ?? null,
        atrasado: syncAtrasado,
        resourcesCollected: resources,
        complianceColetado,
        changeColetado,
        termosColetados,
      },
      politicas,
      politicasNaoColetado: !complianceColetado,
    },
  }
}
