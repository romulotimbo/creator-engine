import type { PrismaClient } from "@prisma/client"
import { decimalNum } from "@/lib/afiliados"
import { getLimiar } from "./limiares"
import { despertarFilaAdiada } from "./fila"
import { faseDaOferta, faseEhAtiva, type FaseOferta } from "./oferta-fase"
import { rotinaDoSop, rotinaVencida, sopParaRegra } from "@/lib/sops/gatilho"
import { todayInSaoPaulo } from "./snapshot"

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
  comissaoProjetada: number
  vendasAprovadas: number
  vendasPendentes: number
  roiConfirmado: number | null
  roiProjetado: number | null
}

export function retornoVazio(): ResumoRetorno {
  return {
    gasto: 0,
    comissaoAprovada: 0,
    comissaoPendente: 0,
    comissaoProjetada: 0,
    vendasAprovadas: 0,
    vendasPendentes: 0,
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
    }
  }
  r.comissaoProjetada += r.comissaoAprovada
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
 * America/Sao_Paulo da última `IndiceCampanhaLinha.capturadaEm`. Empate fica
 * com o snapshot. Linha de índice conta só aqui, nunca nas regras.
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
 * Campanha no ar sem atividade (snapshot ou linha de índice — ver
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

// ── Loader ───────────────────────────────────────────────────────────────────

export const DIAS_VENDA_PENDENTE_ANTIGA = 30

export type OfertaAtivaPainel = {
  id: string // OfertaDecisao.id, ou ProdutoAfiliado.id quando o produto não veio do Radar
  nome: string
  fase: FaseOferta
  produtoId: string
  produtoStatus: string
  retorno: ResumoRetorno
  campanhas: Array<{ id: string; nome: string; status: string; gastoPeriodo: number }>
  itensFila: Array<{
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
  }>
}

export type NovaOfertaPainel = {
  id: string
  nome: string
  fase: FaseOferta
  score: number
  comissaoValor: number | null
  nextReviewAt: string | null
  revisaoVencida: boolean
}

export type PainelAfiliados = {
  periodo: PeriodoPainel
  inicio: string
  fim: string
  retorno: ReturnType<typeof agregarRetorno>
  taxas: Record<string, TaxaAprovacao>
  taxaPadrao: number
  ofertasAtivas: OfertaAtivaPainel[]
  novasOfertas: NovaOfertaPainel[]
  revisoesVencidas: number
  rotinas: Array<{ sopId: string; titulo: string; rotina: "DIARIA" | "SEMANAL" | "MENSAL"; ultimaConclusao: string | null; vencida: boolean }>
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
  }
}

const PRIORIDADE_ORDEM: Record<string, number> = { ALTA: 0, MEDIA: 1, BAIXA: 2 }

export async function carregarPainel(
  client: PrismaClient,
  opts: { periodo: PeriodoPainel; agora?: Date },
): Promise<PainelAfiliados> {
  const agora = opts.agora ?? new Date()
  const { inicio, fim } = intervaloPeriodo(opts.periodo, agora)
  const fimExclusivo = new Date(fim.getTime() + DIA_MS)
  const janelaDivergencia = new Date(inicioDoDiaUtc(agora).getTime() - 14 * DIA_MS)

  const [taxaPadrao, amostraMin] = await Promise.all([
    getLimiar(client, "afiliados.taxaAprovacaoPadrao"),
    getLimiar(client, "afiliados.taxaAprovacaoAmostraMin"),
  ])

  const sopsComGatilho = await client.sop.findMany({
    where: { gatilho: { not: null }, status: { not: "DEPRECIADO" } },
    select: {
      id: true,
      titulo: true,
      gatilho: true,
      execucoes: { where: { status: "concluida" }, orderBy: { concluidaEm: "desc" }, take: 1, select: { concluidaEm: true } },
    },
  })

  await despertarFilaAdiada(client, agora)
  const [campanhas, vendasPeriodo, vendas90d, ultimosSnapshots, ultimasLinhasIndice, ofertas, produtosOrfaos, itensFila, naoReconciliados, vendasPendentesAntigas] =
    await Promise.all([
      client.campanha.findMany({
        select: {
          id: true,
          nomeCampanhaGoogleAds: true,
          status: true,
          dataInicio: true,
          createdAt: true,
          updatedAt: true,
          produtoId: true,
          snapshots: {
            where: { dataSnapshot: { gte: inicio < janelaDivergencia ? inicio : janelaDivergencia, lt: fimExclusivo } },
            select: { dataSnapshot: true, gasto: true },
          },
          statusLogs: { orderBy: { data: "desc" }, take: 1, select: { statusNovo: true, data: true } },
        },
      }),
      client.vendaAfiliado.findMany({
        where: { data: { gte: inicio, lt: fimExclusivo } },
        select: { campanhaId: true, produtoId: true, plataformaAfil: true, status: true, valorComissao: true },
      }),
      client.vendaAfiliado.findMany({
        where: { data: { gte: new Date(agora.getTime() - 90 * DIA_MS) }, status: { in: [...RESOLVIDAS] } },
        select: { plataformaAfil: true, status: true },
      }),
      client.campanhaSnapshot.groupBy({ by: ["campanhaId"], _max: { dataSnapshot: true } }),
      client.indiceCampanha.findMany({
        where: { campanha: { status: { in: ["TESTANDO", "ESCALANDO"] } }, linhas: { some: {} } },
        select: { campanhaId: true, linhas: { orderBy: { capturadaEm: "desc" }, take: 1, select: { capturadaEm: true } } },
      }),
      client.ofertaDecisao.findMany({
        select: {
          id: true,
          nome: true,
          statusDecisao: true,
          scoreCalculado: true,
          comissaoValor: true,
          nextReviewAt: true,
          produtosGerados: {
            select: { id: true, nome: true, status: true, nextReviewAt: true, campanhas: { select: { id: true, status: true } } },
          },
        },
      }),
      client.produtoAfiliado.findMany({
        where: { ofertaDecisaoId: null },
        select: { id: true, nome: true, status: true, nextReviewAt: true, campanhas: { select: { id: true, status: true } } },
      }),
      client.itemFila.findMany({
        where: { status: "ABERTO" },
        orderBy: { createdAt: "desc" },
      }),
      client.campanhaNaoReconciliada.count({ where: { resolvidoEm: null } }),
      client.vendaAfiliado.count({
        where: { status: "PENDENTE", data: { lt: new Date(agora.getTime() - DIA_MS * DIAS_VENDA_PENDENTE_ANTIGA) } },
      }),
    ])

  const taxas = taxasPorPlataforma(vendas90d, { padrao: taxaPadrao, amostraMin })

  const noPeriodo = (d: Date) => d.getTime() >= inicio.getTime() && d.getTime() < fimExclusivo.getTime()
  const gastoPeriodo = new Map(
    campanhas.map((c) => [
      c.id,
      c.snapshots.filter((s) => noPeriodo(new Date(s.dataSnapshot))).reduce((acc, s) => acc + n(s.gasto), 0),
    ]),
  )
  const campanhaPorId = new Map(campanhas.map((c) => [c.id, c]))

  const retorno = agregarRetorno(
    campanhas.map((c) => ({ id: c.id, status: c.status, gastoPeriodo: gastoPeriodo.get(c.id) ?? 0 })),
    vendasPeriodo,
    taxas,
    taxaPadrao,
  )

  // Ofertas: OfertaDecisao (+ produto gerado) e produtos órfãos (sem Radar).
  type OfertaUnidade = {
    id: string
    nome: string
    fase: FaseOferta
    produto: { id: string; nome: string; status: string; campanhas: Array<{ id: string; status: string }> } | null
  }
  const unidades: OfertaUnidade[] = [
    ...ofertas.map((o) => {
      const produto = o.produtosGerados[0] ?? null
      return { id: o.id, nome: o.nome, fase: faseDaOferta({ statusDecisao: o.statusDecisao, produto }), produto }
    }),
    ...produtosOrfaos.map((p) => ({ id: p.id, nome: p.nome, fase: faseDaOferta({ produto: p }), produto: p })),
  ]

  const itensPorCampanha = new Map<string, typeof itensFila>()
  for (const item of itensFila) {
    if (item.tipoAlvo !== "CAMPANHA") continue
    const lista = itensPorCampanha.get(item.alvoId) ?? []
    lista.push(item)
    itensPorCampanha.set(item.alvoId, lista)
  }

  const ofertasAtivas: OfertaAtivaPainel[] = unidades
    .filter((u) => u.produto && faseEhAtiva(u.fase))
    .map((u) => {
      const produto = u.produto!
      const ids = new Set(produto.campanhas.map((c) => c.id))
      const gasto = [...ids].reduce((acc, id) => acc + (gastoPeriodo.get(id) ?? 0), 0)
      const vendas = vendasPeriodo.filter((v) => v.produtoId === produto.id || (v.campanhaId && ids.has(v.campanhaId)))
      const itens = produto.campanhas
        .flatMap((c) => itensPorCampanha.get(c.id) ?? [])
        .sort((a, b) => PRIORIDADE_ORDEM[a.prioridade] - PRIORIDADE_ORDEM[b.prioridade])
      return {
        id: u.id,
        nome: u.nome,
        fase: u.fase,
        produtoId: produto.id,
        produtoStatus: produto.status,
        retorno: resumirRetorno(gasto, vendas, taxas, taxaPadrao),
        campanhas: produto.campanhas
          .filter((c) => c.status === "TESTANDO" || c.status === "ESCALANDO")
          .map((c) => ({
            id: c.id,
            nome: campanhaPorId.get(c.id)?.nomeCampanhaGoogleAds ?? c.id,
            status: c.status,
            gastoPeriodo: gastoPeriodo.get(c.id) ?? 0,
          })),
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
            return sop ? { titulo: sop.titulo, href: `/afiliados/ofertas/${u.id}?aba=sops` } : null
          })(),
        })),
      }
    })
    .sort((a, b) => {
      const pa = Math.min(...a.itensFila.map((i) => PRIORIDADE_ORDEM[i.prioridade]), 9)
      const pb = Math.min(...b.itensFila.map((i) => PRIORIDADE_ORDEM[i.prioridade]), 9)
      return pa - pb || b.retorno.gasto - a.retorno.gasto
    })

  const hoje = agora.getTime()
  const vencida = (d: Date | null | undefined) => !!d && d.getTime() <= hoje
  const novasOfertas: NovaOfertaPainel[] = ofertas
    .map((o) => ({ o, fase: faseDaOferta({ statusDecisao: o.statusDecisao, produto: o.produtosGerados[0] ?? null }) }))
    .filter(({ fase }) => fase === "GARIMPO" || fase === "ANALISE" || fase === "APROVADA")
    .map(({ o, fase }) => ({
      id: o.id,
      nome: o.nome,
      fase,
      score: o.scoreCalculado,
      comissaoValor: o.comissaoValor != null ? n(o.comissaoValor) : null,
      nextReviewAt: o.nextReviewAt?.toISOString() ?? null,
      revisaoVencida: vencida(o.nextReviewAt),
    }))
    .sort((a, b) => Number(b.revisaoVencida) - Number(a.revisaoVencida) || b.score - a.score)
    .slice(0, 8)

  const revisoesVencidas =
    ofertas.filter((o) => vencida(o.nextReviewAt)).length +
    ofertas.flatMap((o) => o.produtosGerados).filter((p) => vencida(p.nextReviewAt)).length +
    produtosOrfaos.filter((p) => vencida(p.nextReviewAt)).length

  const ultimoSnapshotPorCampanha = new Map(ultimosSnapshots.map((s) => [s.campanhaId, s._max.dataSnapshot]))

  const divergencias = campanhas
    .map((c) => {
      const log = c.statusLogs[0]
      const desde = log && log.statusNovo === c.status ? log.data : c.updatedAt
      return { c, gasto: gastoAposPausa(c, desde, c.snapshots) }
    })
    .filter(({ gasto }) => gasto > 0)
    .map(({ c, gasto }) => ({ campanhaId: c.id, nome: c.nomeCampanhaGoogleAds, status: c.status, gasto }))

  const ultimaLinhaIndicePorCampanha = new Map<string, Date>()
  for (const i of ultimasLinhasIndice) {
    const d = i.linhas[0]?.capturadaEm
    const atual = ultimaLinhaIndicePorCampanha.get(i.campanhaId)
    if (d && (!atual || d > atual)) ultimaLinhaIndicePorCampanha.set(i.campanhaId, d)
  }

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

  const rotinas = sopsComGatilho.flatMap((s) => {
    const r = rotinaDoSop(s.gatilho)
    if (!r || r.tipo !== "rotina") return []
    const ultima = s.execucoes[0]?.concluidaEm ?? null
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

  return {
    periodo: opts.periodo,
    inicio: inicio.toISOString(),
    fim: fim.toISOString(),
    retorno,
    taxas,
    taxaPadrao,
    ofertasAtivas,
    novasOfertas,
    revisoesVencidas,
    rotinas,
    saude: {
      naoReconciliados,
      divergencias,
      snapshotsAtrasados,
      vendasPendentesAntigas,
      vendasSemCampanha: retorno.vendasSemCampanha,
    },
  }
}
