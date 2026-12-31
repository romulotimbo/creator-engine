import type { PlataformaAfiliado, PrismaClient } from "@prisma/client"
import { recomputeCampanhaRollups, recomputeProdutoRollups } from "@/lib/afiliados/rollups"
import { avaliarRegrasCampanha } from "@/lib/afiliados/regras"
import { atribuirCampanhaSeOrfa } from "@/lib/afiliados/venda-campanha"
import { assertPostbackKey, POSTBACK_TOKEN_ENV } from "@/lib/afiliados/postback-mediascalers"

export { assertPostbackKey, POSTBACK_TOKEN_ENV }

const PLACEHOLDER_AUSENTE = new Set(["null", "none", "undefined"])

export type PostbackGenericoParsed = {
  produto: string
  gclid: string | null
  idtype: string
  txid: string
  payout: number
  currency: string
  cta: string | null
  campaign: string | null
  data: Date | null
}

export type PostbackGenericoParseResult =
  | { ok: true; skip: true }
  | { ok: true; skip: false; value: PostbackGenericoParsed }
  | { ok: false; status: 400 | 422; error: string }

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
  return PLACEHOLDER_AUSENTE.has(valor.toLowerCase())
}

function valorOuNulo(valor: string | null): string | null {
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

function tipoIdentificador(idtype: string | null, gclid: string | null): string | null {
  if (!gclid) return null
  const raw = (idtype ?? "gclid").trim().toUpperCase()
  return raw || "GCLID"
}

export function parsePostbackGenerico(params: URLSearchParams): PostbackGenericoParseResult {
  const produto = texto(params, "produto")
  if (!produto || produto.includes("{")) {
    return { ok: false, status: 422, error: "produto inválido" }
  }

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

  const gclid = valorOuNulo(texto(params, "gclid"))
  const idtypeRaw = valorOuNulo(texto(params, "idtype"))

  return {
    ok: true,
    skip: false,
    value: {
      produto,
      gclid,
      idtype: (idtypeRaw ?? "gclid").toLowerCase(),
      txid,
      payout,
      currency: ehPlaceholder(texto(params, "currency")) ? "USD" : (texto(params, "currency") as string),
      cta: valorOuNulo(texto(params, "cta")),
      campaign: valorOuNulo(texto(params, "campaign")),
      data: dataParsed.data,
    },
  }
}

export async function resolverProdutoPorSlug(
  client: PrismaClient,
  slug: string,
): Promise<{ id: string; slug: string; plataformaAfil: PlataformaAfiliado } | null> {
  return client.produtoAfiliado.findUnique({
    where: { slug },
    select: { id: true, slug: true, plataformaAfil: true },
  })
}

export async function resolverCampanhaDoProduto(
  client: PrismaClient,
  produtoId: string,
  googleAdsCampaignId: string | null,
): Promise<{ id: string; contaTrafegoId: string | null } | null> {
  if (!googleAdsCampaignId) return null
  return client.campanha.findFirst({
    where: { produtoId, googleAdsCampaignId },
    select: { id: true, contaTrafegoId: true },
  })
}

export async function resolverContaDoProduto(
  client: PrismaClient,
  produtoId: string,
  contaDaCampanha: string | null,
): Promise<string | null> {
  if (contaDaCampanha) return contaDaCampanha

  const vinculos = await client.contaTrafegoProduto.findMany({
    where: { produtoId, ativo: true },
    select: {
      contaTrafegoId: true,
      contaTrafego: { select: { plataforma: true } },
    },
  })
  const google = vinculos.find((v) => v.contaTrafego.plataforma === "GOOGLE")
  return google?.contaTrafegoId ?? vinculos[0]?.contaTrafegoId ?? null
}

export async function processarPostbackGenerico(
  client: PrismaClient,
  parsed: PostbackGenericoParsed,
  agora: Date = new Date(),
): Promise<PostbackProcessResult> {
  const produto = await resolverProdutoPorSlug(client, parsed.produto)
  if (!produto) return { status: 422, body: "produto não encontrado" }

  const existente = await client.vendaAfiliado.findUnique({
    where: {
      plataformaAfil_externalId: { plataformaAfil: produto.plataformaAfil, externalId: parsed.txid },
    },
    select: { id: true, campanhaId: true, produtoId: true },
  })
  const campanha = await resolverCampanhaDoProduto(client, produto.id, parsed.campaign)
  if (existente) {
    await atribuirCampanhaSeOrfa(client, existente, campanha?.id ?? null)
    return { status: 200, body: "OK" }
  }

  const contaTrafegoId = await resolverContaDoProduto(client, produto.id, campanha?.contaTrafegoId ?? null)
  if (!contaTrafegoId) return { status: 422, body: "conta de tráfego do produto não encontrada" }

  const campanhaId = campanha?.id ?? null
  const observacoes = parsed.cta ? `cta=${parsed.cta}` : null

  try {
    await client.vendaAfiliado.create({
      data: {
        contaTrafegoId,
        produtoId: produto.id,
        campanhaId,
        data: parsed.data ?? agora,
        valorVenda: parsed.payout,
        valorComissao: parsed.payout,
        plataformaAfil: produto.plataformaAfil,
        status: "APROVADA",
        origem: "WEBHOOK",
        externalId: parsed.txid,
        orderId: parsed.txid,
        tipoIdentificador: tipoIdentificador(parsed.idtype, parsed.gclid),
        valorIdentificador: parsed.gclid,
        statusUploadAds: "ENVIADA",
        observacoes,
      },
    })
  } catch (e: unknown) {
    const code = (e as { code?: string }).code
    if (code === "P2002") {
      const raced = await client.vendaAfiliado.findUnique({
        where: {
          plataformaAfil_externalId: { plataformaAfil: produto.plataformaAfil, externalId: parsed.txid },
        },
        select: { id: true, campanhaId: true, produtoId: true },
      })
      if (raced) await atribuirCampanhaSeOrfa(client, raced, campanhaId)
      return { status: 200, body: "OK" }
    }
    throw e
  }

  if (campanhaId) {
    await recomputeCampanhaRollups(client, campanhaId)
    await recomputeProdutoRollups(client, produto.id)
    await avaliarRegrasCampanha(client, campanhaId)
  }

  return { status: 200, body: "OK" }
}
