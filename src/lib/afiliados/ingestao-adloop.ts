import { createHash } from "node:crypto"
import { z } from "zod"

/**
 * Contrato JSON 1.0.0 da ingestão AdLoop (n8n → Creator Engine).
 * O endpoint não chama o Google Ads nem o AdLoop.
 */

export const ADLOOP_SCHEMA_VERSION = "1.0.0"
export const ADLOOP_FONTE = "n8n_adloop"

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "data deve ser YYYY-MM-DD")

export const adloopSourceSchema = z.object({
  pipeline: z.string().min(1),
  provider: z.string().min(1),
  ads_api_version: z.string().optional().nullable(),
  trigger: z.string().optional().nullable(),
  captured_at: z.string().min(1),
  sync_duration_ms: z.coerce.number().int().nonnegative().optional().nullable(),
  status: z.enum(["success", "partial_success", "failure"]),
  resources_collected: z.array(z.string()).default([]),
})

export const adloopWindowSchema = z.object({
  requested_preset: z.string().optional().nullable(),
  start_date: dateOnly,
  end_date: dateOnly,
  reference_date: dateOnly,
})

export const adloopAccountSchema = z.object({
  customer_id: z.string().min(1),
  descriptive_name: z.string().optional().nullable(),
  currency_code: z.string().min(1),
  time_zone: z.string().min(1),
  account_status: z.string().optional().nullable(),
  sync_ok: z.boolean(),
  account_alerts: z.array(z.unknown()).optional().default([]),
  error: z.unknown().optional().nullable(),
})

export const adloopDailyMetricSchema = z.object({
  date: dateOnly,
  impressions: z.coerce.number().int().nonnegative().optional().nullable(),
  clicks: z.coerce.number().int().nonnegative().optional().nullable(),
  cost: z.coerce.number().nonnegative().optional().nullable(),
  conversions: z.coerce.number().nonnegative().optional().nullable(),
  conversions_value: z.coerce.number().optional().nullable(),
  checkout_conversions: z.union([z.number().int().nonnegative(), z.null()]),
})

const adloopIndiceMetricas = {
  status: z.string().min(1),
  bid_modifier: z.coerce.number().optional().nullable(),
  average_cpc: z.coerce.number().optional().nullable(),
  clicks: z.coerce.number().int().nonnegative().optional().nullable(),
  impressions: z.coerce.number().int().nonnegative().optional().nullable(),
  conversions_value: z.coerce.number().optional().nullable(),
  cost_per_conversion: z.coerce.number().optional().nullable(),
  cost: z.coerce.number().optional().nullable(),
  conversions: z.coerce.number().nonnegative().optional().nullable(),
}

export const adloopKeywordSchema = z.object({
  text: z.string().min(1),
  match_type: z.string().min(1),
  negative: z.boolean().optional().default(false),
  ...adloopIndiceMetricas,
})

export const adloopDeviceSchema = z.object({
  device: z.string().min(1),
  ...adloopIndiceMetricas,
})

export const adloopLocationSchema = z.object({
  name: z.string().min(1),
  ...adloopIndiceMetricas,
})

export const adloopAudienceSchema = z.object({
  family: z.enum(["AUDIENCE", "GENDER", "AGE_RANGE", "INCOME_RANGE", "PARENTAL_STATUS"]),
  name: z.string().min(1),
  ...adloopIndiceMetricas,
})

export const adloopChangeSchema = z.object({
  event_id: z.string().optional().nullable(),
  changed_at: z.string().min(1),
  resource_type: z.string().optional().nullable(),
  operation: z.string().optional().nullable(),
  changed_fields: z.array(z.string()).optional().default([]),
  old_value: z.union([z.string(), z.number()]).optional().nullable(),
  new_value: z.union([z.string(), z.number()]).optional().nullable(),
  client_type: z.string().optional().nullable(),
})

export const adloopCampaignSchema = z.object({
  customer_id: z.string().min(1),
  campaign_id: z.string().min(1),
  campaign_name: z.string().min(1),
  campaign_status: z.string().optional().nullable(),
  primary_status: z.string().optional().nullable(),
  primary_status_reasons: z.array(z.string()).optional().default([]),
  bidding_strategy_type: z.string().optional().nullable(),
  target_cpa_amount: z.coerce.number().optional().nullable(),
  daily_budget_amount: z.coerce.number().optional().nullable(),
  currency_code: z.string().optional().nullable(),
  account_time_zone: z.string().optional().nullable(),
  has_recent_metrics: z.boolean().optional().nullable(),
  last_metric_date: dateOnly.optional().nullable(),
  ad_compliance: z.unknown().optional().nullable(),
  search_terms_audit: z.unknown().optional().nullable(),
  daily_metrics: z.array(adloopDailyMetricSchema).default([]),
  recent_changes: z.array(adloopChangeSchema).optional().default([]),
  keywords: z.array(adloopKeywordSchema).optional(),
  devices: z.array(adloopDeviceSchema).optional(),
  locations: z.array(adloopLocationSchema).optional(),
  audiences: z.array(adloopAudienceSchema).optional(),
})

export const adloopErrorSchema = z.object({
  scope: z.string().optional().nullable(),
  customer_id: z.string().optional().nullable(),
  campaign_id: z.string().optional().nullable(),
  resource: z.string().optional().nullable(),
  code: z.string().optional().nullable(),
  message: z.string().optional().nullable(),
  occurred_at: z.string().optional().nullable(),
  retryable: z.boolean().optional().nullable(),
})

export const adloopSnapshotSchema = z.object({
  schema_version: z.literal(ADLOOP_SCHEMA_VERSION),
  run_id: z.string().min(1),
  source: adloopSourceSchema,
  window: adloopWindowSchema,
  accounts: z.array(adloopAccountSchema),
  campaigns: z.array(adloopCampaignSchema),
  errors: z.array(adloopErrorSchema).default([]),
})

export type AdloopSnapshot = z.infer<typeof adloopSnapshotSchema>
export type AdloopCampaign = z.infer<typeof adloopCampaignSchema>
export type AdloopDailyMetric = z.infer<typeof adloopDailyMetricSchema>
export type AdloopChange = z.infer<typeof adloopChangeSchema>
export type AdloopAccount = z.infer<typeof adloopAccountSchema>
export type AdloopKeyword = z.infer<typeof adloopKeywordSchema>
export type AdloopDevice = z.infer<typeof adloopDeviceSchema>
export type AdloopLocation = z.infer<typeof adloopLocationSchema>
export type AdloopAudience = z.infer<typeof adloopAudienceSchema>

export type ParseAdloopResult =
  | { ok: true; payload: AdloopSnapshot }
  | { ok: false; error: string }

export function parseAdloopSnapshot(body: unknown): ParseAdloopResult {
  if (typeof body !== "object" || body === null) {
    return { ok: false, error: "Corpo inválido" }
  }
  const record = body as Record<string, unknown>
  if (record.schema_version !== ADLOOP_SCHEMA_VERSION) {
    return { ok: false, error: `schema_version deve ser ${ADLOOP_SCHEMA_VERSION}` }
  }
  const parsed = adloopSnapshotSchema.safeParse(body)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Contrato AdLoop inválido" }
  }
  return { ok: true, payload: parsed.data }
}

export function recursoColetado(resources: string[], nome: string): boolean {
  return resources.includes(nome)
}

/** event_id informado, ou hash determinístico dos campos do change_event. */
export function eventIdDoChange(
  customerId: string,
  campaignId: string,
  change: AdloopChange,
): string {
  if (change.event_id && change.event_id.trim()) return change.event_id.trim()
  const raw = [
    customerId,
    campaignId,
    change.changed_at,
    change.resource_type ?? "",
    change.operation ?? "",
    (change.changed_fields ?? []).join(","),
    change.old_value == null ? "" : String(change.old_value),
    change.new_value == null ? "" : String(change.new_value),
  ].join("|")
  return `hash_${createHash("sha256").update(raw).digest("hex").slice(0, 32)}`
}

export function dateOnlyUtc(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function diasNaJanela(start: string, end: string): Date[] {
  const dias: Date[] = []
  const cursor = dateOnlyUtc(start)
  const fim = dateOnlyUtc(end)
  while (cursor.getTime() <= fim.getTime()) {
    dias.push(new Date(cursor))
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return dias
}
