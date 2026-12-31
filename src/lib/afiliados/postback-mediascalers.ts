import { NextResponse } from "next/server"
import type { PrismaClient } from "@prisma/client"
import { tokensIguais } from "@/lib/publicacao"
import { recomputeCampanhaRollups, recomputeProdutoRollups } from "@/lib/afiliados/rollups"
import { avaliarRegrasCampanha } from "@/lib/afiliados/regras"
import { atribuirCampanhaSeOrfa } from "@/lib/afiliados/venda-campanha"

export const POSTBACK_TOKEN_ENV = "AFILIADOS_POSTBACK_TOKEN"
export const KATORI_GOOGLE_ADS_CUSTOMER_ID = "2543050570"

const GCLID_AUSENTE = new Set(["null", "none", "undefined"])

export type PostbackMediascalersParsed = {
  gclid: string | null
  txid: string
  payout: number
  currency: string
  cta: string | null
  campaign: string | null
  data: Date | null
}

export type PostbackParseResult =
  | { ok: true; skip: true }
  | { ok: true; skip: false; value: PostbackMediascalersParsed }
  | { ok: false; status: 400; error: string }

export type PostbackProcessResult = {
  status: number
  body: string
}

function texto(params: URLSearchParams, nome: string): string | null {
  const raw = params.get(nome)
  if (raw == null) return null
  const trimmed = raw.trim()
  return trimmed.length ? trimmed : null
}

function ehPlaceholder(valor: string | null): boolean {
  if (!valor) return true
  if (valor.includes("{")) return true
  return GCLID_AUSENTE.has(valor.toLowerCase())
}

function gclidOuNulo(valor: string | null): string | null {
  if (ehPlaceholder(valor)) return null
  return valor
}

function campaignOuNulo(valor: string | null): string | null {
  if (ehPlaceholder(valor)) return null
  return valor
}

function parsePayout(raw: string | null): number | null {
  if (raw == null || raw.includes("{")) return null
  const n = Number(raw.replace(",", "."))
  return Number.isFinite(n) ? n : null
}

function parseDataIso(raw: string | null): { ok: true; data: Date | null } | { ok: false } {
  if (raw == null) return { ok: true, data: null }
  if (raw.includes("{")) return { ok: false }
  const data = new Date(raw)
  if (Number.isNaN(data.getTime())) return { ok: false }
  return { ok: true, data }
}

/** 503 se a env não existe; 403 se `key` falta ou não confere. */
export function assertPostbackKey(key: string | null): NextResponse | null {
  const expected = process.env[POSTBACK_TOKEN_ENV]
  if (!expected) {
    return NextResponse.json({ error: `${POSTBACK_TOKEN_ENV} not configured` }, { status: 503 })
  }
  if (!key || !tokensIguais(key, expected)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }
  return null
}

export function parsePostbackMediascalers(params: URLSearchParams): PostbackParseResult {
  const txid = texto(params, "txid")
  if (!txid || txid.includes("{")) {
    return { ok: false, status: 400, error: "txid inválido" }
  }

  const payout = parsePayout(texto(params, "payout"))
  if (payout == null) {
    return { ok: false, status: 400, error: "payout inválido" }
  }
  if (payout <= 0) {
    return { ok: true, skip: true }
  }

  const dataParsed = parseDataIso(texto(params, "data"))
  if (!dataParsed.ok) {
    return { ok: false, status: 400, error: "data inválida" }
  }

  return {
    ok: true,
    skip: false,
    value: {
      gclid: gclidOuNulo(texto(params, "gclid")),
      txid,
      payout,
      currency: ehPlaceholder(texto(params, "currency")) ? "USD" : (texto(params, "currency") as string),
      cta: ehPlaceholder(texto(params, "cta")) ? null : texto(params, "cta"),
      campaign: campaignOuNulo(texto(params, "campaign")),
      data: dataParsed.data,
    },
  }
}

function pareceKatori(produto: { nome: string; slug: string; nomeCurto: string | null }): boolean {
  const hay = `${produto.nome} ${produto.slug} ${produto.nomeCurto ?? ""}`.toLowerCase()
  return hay.includes("katori")
}

export async function resolverContaProdutoKatori(
  client: PrismaClient,
): Promise<{ contaTrafegoId: string; produtoId: string } | { error: string }> {
  const conta = await client.contaTrafego.findFirst({
    where: { googleAdsCustomerId: KATORI_GOOGLE_ADS_CUSTOMER_ID },
    select: { id: true },
  })
  if (!conta) return { error: "Conta Katori (googleAdsCustomerId 2543050570) não encontrada" }

  const vinculos = await client.contaTrafegoProduto.findMany({
    where: { contaTrafegoId: conta.id, ativo: true },
    select: {
      produtoId: true,
      produto: { select: { nome: true, slug: true, nomeCurto: true, plataformaAfil: true } },
    },
  })
  const katori = vinculos.filter((v) => pareceKatori(v.produto) || v.produto.plataformaAfil === "MEDIASCALERS")
  const escolhido = katori.length === 1 ? katori[0] : vinculos.length === 1 ? vinculos[0] : null
  if (!escolhido) return { error: "Produto Katori vinculado à conta 2543050570 não encontrado" }

  return { contaTrafegoId: conta.id, produtoId: escolhido.produtoId }
}

export async function resolverCampanhaPorGoogleAdsId(
  client: PrismaClient,
  contaTrafegoId: string,
  googleAdsCampaignId: string | null,
): Promise<string | null> {
  if (!googleAdsCampaignId) return null
  const campanha = await client.campanha.findFirst({
    where: { contaTrafegoId, googleAdsCampaignId },
    select: { id: true },
  })
  return campanha?.id ?? null
}

export async function processarPostbackMediascalers(
  client: PrismaClient,
  parsed: PostbackMediascalersParsed,
  agora: Date = new Date(),
): Promise<PostbackProcessResult> {
  const existente = await client.vendaAfiliado.findUnique({
    where: { plataformaAfil_externalId: { plataformaAfil: "MEDIASCALERS", externalId: parsed.txid } },
    select: { id: true, campanhaId: true, produtoId: true, contaTrafegoId: true },
  })
  if (existente) {
    const campanhaId = await resolverCampanhaPorGoogleAdsId(
      client,
      existente.contaTrafegoId,
      parsed.campaign,
    )
    await atribuirCampanhaSeOrfa(client, existente, campanhaId)
    return { status: 200, body: "OK" }
  }

  const alvo = await resolverContaProdutoKatori(client)
  if ("error" in alvo) return { status: 422, body: alvo.error }

  const campanhaId = await resolverCampanhaPorGoogleAdsId(client, alvo.contaTrafegoId, parsed.campaign)
  const observacoes = parsed.cta ? `cta=${parsed.cta}` : null

  try {
    await client.vendaAfiliado.create({
      data: {
        contaTrafegoId: alvo.contaTrafegoId,
        produtoId: alvo.produtoId,
        campanhaId,
        data: parsed.data ?? agora,
        valorVenda: parsed.payout,
        valorComissao: parsed.payout,
        plataformaAfil: "MEDIASCALERS",
        status: "APROVADA",
        origem: "WEBHOOK",
        externalId: parsed.txid,
        orderId: parsed.txid,
        tipoIdentificador: parsed.gclid ? "GCLID" : null,
        valorIdentificador: parsed.gclid,
        statusUploadAds: "ENVIADA",
        observacoes,
      },
    })
  } catch (e: unknown) {
    const code = (e as { code?: string }).code
    if (code === "P2002") {
      const raced = await client.vendaAfiliado.findUnique({
        where: { plataformaAfil_externalId: { plataformaAfil: "MEDIASCALERS", externalId: parsed.txid } },
        select: { id: true, campanhaId: true, produtoId: true, contaTrafegoId: true },
      })
      if (raced) {
        const tardia = await resolverCampanhaPorGoogleAdsId(client, raced.contaTrafegoId, parsed.campaign)
        await atribuirCampanhaSeOrfa(client, raced, tardia)
      }
      return { status: 200, body: "OK" }
    }
    throw e
  }

  if (campanhaId) {
    await recomputeCampanhaRollups(client, campanhaId)
    await recomputeProdutoRollups(client, alvo.produtoId)
    await avaliarRegrasCampanha(client, campanhaId)
  }

  return { status: 200, body: "OK" }
}
