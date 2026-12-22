import type { Prisma, PrismaClient, StatusColeta } from "@prisma/client"
import { recomputeCampanhaRollups } from "./rollups"
import { avaliarRegrasCampanha } from "./regras"
import {
  ADLOOP_FONTE,
  dateOnlyUtc,
  diasNaJanela,
  eventIdDoChange,
  recursoColetado,
  type AdloopCampaign,
  type AdloopSnapshot,
} from "./ingestao-adloop"
import { espelharIndicesCampanha } from "./indices-coleta-processar"
import { moedaCampanhaDivergente } from "./ptax"

export type AdloopProcessamentoResumo = {
  ok: true
  runId: string
  status: AdloopSnapshot["source"]["status"]
  snapshotsUpsertados: number
  materializados: number
  naoReconciliados: number
  changesNovos: number
  contas: Array<{ customerId: string; syncOk: boolean }>
}

function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}

type CampanhaCasada = {
  id: string
  googleAdsCampaignId: string | null
  nomeCampanhaGoogleAds: string
  moeda: string | null
  contaTrafegoId: string | null
}

async function contasPorCustomerId(client: PrismaClient, customerIds: string[]) {
  if (!customerIds.length) return new Map<string, { id: string; googleAdsCustomerId: string | null }>()
  const contas = await client.contaTrafego.findMany({
    where: { googleAdsCustomerId: { in: customerIds } },
    select: { id: true, googleAdsCustomerId: true },
  })
  return new Map(
    contas.filter((c) => c.googleAdsCustomerId).map((c) => [c.googleAdsCustomerId as string, c]),
  )
}

async function casarCampanha(
  client: PrismaClient,
  contaId: string,
  campaign: AdloopCampaign,
): Promise<CampanhaCasada | null> {
  const porId = await client.campanha.findFirst({
    where: { contaTrafegoId: contaId, googleAdsCampaignId: campaign.campaign_id },
    select: {
      id: true,
      googleAdsCampaignId: true,
      nomeCampanhaGoogleAds: true,
      moeda: true,
      contaTrafegoId: true,
    },
  })
  if (porId) return porId

  return client.campanha.findFirst({
    where: { contaTrafegoId: contaId, nomeCampanhaGoogleAds: campaign.campaign_name },
    select: {
      id: true,
      googleAdsCampaignId: true,
      nomeCampanhaGoogleAds: true,
      moeda: true,
      contaTrafegoId: true,
    },
  })
}

async function gravarNaoReconciliado(
  client: PrismaClient,
  campaign: AdloopCampaign,
  linha: Record<string, unknown>,
) {
  const pendente = await client.campanhaNaoReconciliada.findFirst({
    where: {
      fonte: ADLOOP_FONTE,
      tipo: "CAMPANHA_DIARIO",
      googleAdsCustomerId: campaign.customer_id,
      nomeCampanhaGoogleAds: campaign.campaign_name,
      resolvidoEm: null,
    },
    select: { id: true },
  })
  if (pendente) {
    await client.campanhaNaoReconciliada.update({
      where: { id: pendente.id },
      data: { linhaBruta: linha as Prisma.InputJsonValue },
    })
    return
  }
  await client.campanhaNaoReconciliada.create({
    data: {
      fonte: ADLOOP_FONTE,
      tipo: "CAMPANHA_DIARIO",
      googleAdsCustomerId: campaign.customer_id,
      nomeCampanhaGoogleAds: campaign.campaign_name,
      linhaBruta: linha as Prisma.InputJsonValue,
    },
  })
}

function linhaReconciliavel(campaign: AdloopCampaign, metric: AdloopCampaign["daily_metrics"][number]) {
  return {
    googleAdsCustomerId: campaign.customer_id,
    nomeCampanhaGoogleAds: campaign.campaign_name,
    dataSnapshot: metric.date,
    gasto: metric.cost ?? null,
    impressoes: metric.impressions ?? null,
    cliques: metric.clicks ?? null,
    conversoes: metric.conversions ?? null,
    checkoutsCount: metric.checkout_conversions,
    googleAdsCampaignId: campaign.campaign_id,
  }
}

async function upsertMetrica(
  client: PrismaClient,
  campanhaId: string,
  metric: AdloopCampaign["daily_metrics"][number],
) {
  const dataSnapshot = dateOnlyUtc(metric.date)
  const dados = {
    gasto: metric.cost ?? null,
    impressoes: metric.impressions ?? null,
    cliques: metric.clicks ?? null,
    conversoes: metric.conversions ?? null,
    checkoutsCount: metric.checkout_conversions,
    gastoAcumulado: null,
  }
  await client.campanhaSnapshot.upsert({
    where: { campanhaId_dataSnapshot: { campanhaId, dataSnapshot } },
    update: dados,
    create: { campanhaId, dataSnapshot, ...dados },
  })
}

function statusColeta(status: AdloopSnapshot["source"]["status"]): StatusColeta {
  if (status === "success") return "SUCESSO"
  if (status === "partial_success") return "PARCIAL"
  return "FALHA"
}

/**
 * Processa o snapshot AdLoop: casa campanhas, grava métricas na moeda original,
 * materializa zero só com sync_ok, dedup de change_event e log da execução.
 * Nunca altera campos de negócio (comissão, fase, Fila, status da campanha).
 */
export async function processarAdloopSnapshot(
  client: PrismaClient,
  payload: AdloopSnapshot,
): Promise<AdloopProcessamentoResumo> {
  const resources = payload.source.resources_collected
  const campaignColetado = recursoColetado(resources, "campaign")
  const complianceColetado = recursoColetado(resources, "ad_group_ad")
  const termosColetados = recursoColetado(resources, "search_term_view")
  const changesColetados = recursoColetado(resources, "change_event")

  const customerIds = [
    ...new Set([
      ...payload.accounts.map((a) => a.customer_id),
      ...payload.campaigns.map((c) => c.customer_id),
    ]),
  ]
  const contas = await contasPorCustomerId(client, customerIds)
  const contaPorCustomer = new Map(payload.accounts.map((a) => [a.customer_id, a]))

  for (const account of payload.accounts) {
    const conta = contas.get(account.customer_id)
    if (!conta) continue
    await client.contaTrafego.update({
      where: { id: conta.id },
      data: { currencyCode: account.currency_code, timeZone: account.time_zone },
    })
  }

  let snapshotsUpsertados = 0
  let materializados = 0
  let naoReconciliados = 0
  let changesNovos = 0
  const campanhasTocadas = new Set<string>()
  const janela = diasNaJanela(payload.window.start_date, payload.window.end_date)

  for (const campaign of payload.campaigns) {
    const account = contaPorCustomer.get(campaign.customer_id)
    const syncOk = account?.sync_ok ?? true
    const conta = contas.get(campaign.customer_id)

    if (!conta) {
      const linhas = campaign.daily_metrics.length
        ? campaign.daily_metrics.map((m) => linhaReconciliavel(campaign, m))
        : [linhaReconciliavel(campaign, { date: payload.window.end_date, checkout_conversions: null })]
      for (const linha of linhas) {
        await gravarNaoReconciliado(client, campaign, linha)
        naoReconciliados++
      }
      continue
    }

    const casada = await casarCampanha(client, conta.id, campaign)
    if (!casada) {
      const linhas = campaign.daily_metrics.length
        ? campaign.daily_metrics.map((m) => linhaReconciliavel(campaign, m))
        : [linhaReconciliavel(campaign, { date: payload.window.end_date, checkout_conversions: null })]
      for (const linha of linhas) {
        await gravarNaoReconciliado(client, campaign, linha)
        naoReconciliados++
      }
      continue
    }

    const identidade: Prisma.CampanhaUpdateInput = {}
    if (!casada.googleAdsCampaignId) identidade.googleAdsCampaignId = campaign.campaign_id
    const adsMoeda = campaign.currency_code || account?.currency_code
    if (adsMoeda && moedaCampanhaDivergente(casada.moeda, adsMoeda)) {
      identidade.moeda = adsMoeda
    }
    if (campaignColetado) {
      if (campaign.campaign_status != null) identidade.adsCampaignStatus = campaign.campaign_status
      if (campaign.primary_status != null) identidade.adsPrimaryStatus = campaign.primary_status
      if (campaign.primary_status_reasons) identidade.adsPrimaryStatusReasons = campaign.primary_status_reasons
      if (campaign.daily_budget_amount != null) identidade.adsBudgetObservado = campaign.daily_budget_amount
      if (campaign.target_cpa_amount != null) identidade.adsTargetCpaObservado = campaign.target_cpa_amount
    }
    if (complianceColetado && campaign.ad_compliance != null) {
      identidade.adsAdCompliance = campaign.ad_compliance as Prisma.InputJsonValue
    }
    if (termosColetados && campaign.search_terms_audit != null) {
      identidade.adsSearchTermsAudit = campaign.search_terms_audit as Prisma.InputJsonValue
    }
    if (Object.keys(identidade).length) {
      await client.campanha.update({ where: { id: casada.id }, data: identidade })
    }

    if (syncOk) {
      for (const metric of campaign.daily_metrics) {
        await upsertMetrica(client, casada.id, metric)
        snapshotsUpsertados++
        campanhasTocadas.add(casada.id)
      }

      if (campaignColetado && janela.length) {
        const existentes = await client.campanhaSnapshot.findMany({
          where: {
            campanhaId: casada.id,
            dataSnapshot: { gte: janela[0], lte: janela[janela.length - 1] },
          },
          select: { dataSnapshot: true },
        })
        const keys = new Set(existentes.map((s) => dateKey(s.dataSnapshot)))
        const faltantes = janela.filter((d) => !keys.has(dateKey(d)))
        if (faltantes.length) {
          await client.campanhaSnapshot.createMany({
            data: faltantes.map((dataSnapshot) => ({
              campanhaId: casada.id,
              dataSnapshot,
              gasto: 0,
              impressoes: 0,
              cliques: 0,
              conversoes: 0,
              checkoutsCount: null,
              gastoAcumulado: null,
            })),
            skipDuplicates: true,
          })
          materializados += faltantes.length
          campanhasTocadas.add(casada.id)
        }
      }

      await espelharIndicesCampanha(
        client,
        casada.id,
        campaign,
        resources,
        new Date(payload.source.captured_at),
      )
    }

    if (changesColetados) {
      for (const change of campaign.recent_changes ?? []) {
        const eventId = eventIdDoChange(campaign.customer_id, campaign.campaign_id, change)
        const existente = await client.adsChangeEvent.findUnique({ where: { eventId } })
        if (existente) continue
        await client.adsChangeEvent.create({
          data: {
            eventId,
            campanhaId: casada.id,
            customerId: campaign.customer_id,
            googleAdsCampaignId: campaign.campaign_id,
            changedAt: new Date(change.changed_at),
            resourceType: change.resource_type ?? null,
            operation: change.operation ?? null,
            changedFields: change.changed_fields ?? [],
            oldValue: change.old_value == null ? null : String(change.old_value),
            newValue: change.new_value == null ? null : String(change.new_value),
            clientType: change.client_type ?? null,
          },
        })
        changesNovos++
      }
    }
  }

  for (const campanhaId of campanhasTocadas) {
    await recomputeCampanhaRollups(client, campanhaId)
    await avaliarRegrasCampanha(client, campanhaId)
  }

  const contasResumo = payload.accounts.map((a) => ({ customerId: a.customer_id, syncOk: a.sync_ok }))
  const contasOk = payload.accounts.filter((a) => a.sync_ok).length
  const contasFalha = payload.accounts.filter((a) => !a.sync_ok).length

  await client.adsSyncRun.upsert({
    where: { runId: payload.run_id },
    update: {
      capturedAt: new Date(payload.source.captured_at),
      status: payload.source.status,
      resourcesCollected: resources,
      syncDurationMs: payload.source.sync_duration_ms ?? null,
      contasOk,
      contasFalha,
      snapshotsUpsertados,
      materializados,
      naoReconciliados,
      changesNovos,
      contas: contasResumo as unknown as Prisma.InputJsonValue,
      errors: payload.errors as unknown as Prisma.InputJsonValue,
    },
    create: {
      runId: payload.run_id,
      capturedAt: new Date(payload.source.captured_at),
      status: payload.source.status,
      resourcesCollected: resources,
      syncDurationMs: payload.source.sync_duration_ms ?? null,
      contasOk,
      contasFalha,
      snapshotsUpsertados,
      materializados,
      naoReconciliados,
      changesNovos,
      contas: contasResumo as unknown as Prisma.InputJsonValue,
      errors: payload.errors as unknown as Prisma.InputJsonValue,
    },
  })

  const coletaStatus = statusColeta(payload.source.status)
  const erroColeta =
    payload.source.status === "success"
      ? null
      : payload.errors[0]?.message ?? payload.source.status
  await client.registroColeta.upsert({
    where: { fonte_tipo: { fonte: ADLOOP_FONTE, tipo: "CAMPANHA_DIARIO" } },
    update: {
      ultimaExecucaoEm: new Date(payload.source.captured_at),
      ultimoPeriodoCoberto: {
        inicio: payload.window.start_date,
        fim: payload.window.end_date,
        reference: payload.window.reference_date,
      },
      ultimoStatus: coletaStatus,
      ultimoErro: erroColeta,
    },
    create: {
      fonte: ADLOOP_FONTE,
      tipo: "CAMPANHA_DIARIO",
      ultimaExecucaoEm: new Date(payload.source.captured_at),
      ultimoPeriodoCoberto: {
        inicio: payload.window.start_date,
        fim: payload.window.end_date,
        reference: payload.window.reference_date,
      },
      ultimoStatus: coletaStatus,
      ultimoErro: erroColeta,
    },
  })

  return {
    ok: true,
    runId: payload.run_id,
    status: payload.source.status,
    snapshotsUpsertados,
    materializados,
    naoReconciliados,
    changesNovos,
    contas: contasResumo,
  }
}
