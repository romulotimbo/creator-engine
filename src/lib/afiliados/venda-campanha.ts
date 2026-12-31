import type { PrismaClient } from "@prisma/client"
import { recomputeCampanhaRollups, recomputeProdutoRollups } from "@/lib/afiliados/rollups"
import { avaliarRegrasCampanha } from "@/lib/afiliados/regras"

/**
 * Atribuição de venda à campanha por subid = Campanha.id, sem tabela de lookup
 * (D5, design.md). `campanhaId` explícito (atribuição manual na UI) tem
 * precedência; senão, casa `valorIdentificador` diretamente contra Campanha.id.
 * Nunca infere por produto+conta+janela de data — sem match, fica null até
 * atribuição manual.
 *
 * O postback MediaScalers NÃO usa este caminho: o gclid vai em
 * `valorIdentificador` e a campanha casa por `googleAdsCampaignId`
 * (`postback-mediascalers.ts:resolverCampanhaPorGoogleAdsId`).
 */
export async function resolveCampanhaId(
  client: PrismaClient,
  input: { campanhaId?: string | null; valorIdentificador?: string | null },
): Promise<string | null> {
  if (input.campanhaId) return input.campanhaId
  if (input.valorIdentificador) {
    const campanha = await client.campanha.findUnique({
      where: { id: input.valorIdentificador },
      select: { id: true },
    })
    if (campanha) return campanha.id
  }
  return null
}

export type AssertCampanhaDaVendaResult = { ok: true } | { ok: false; error: string }

/** Atribuição manual: campanha do mesmo produto; sem produto, da mesma conta. */
export async function assertCampanhaDaVenda(
  client: PrismaClient,
  input: { campanhaId: string; produtoId: string | null; contaTrafegoId: string },
): Promise<AssertCampanhaDaVendaResult> {
  const campanha = await client.campanha.findUnique({
    where: { id: input.campanhaId },
    select: { id: true, produtoId: true, contaTrafegoId: true },
  })
  if (!campanha) return { ok: false, error: "Campanha não encontrada" }
  if (input.produtoId) {
    if (campanha.produtoId !== input.produtoId) {
      return { ok: false, error: "Campanha não pertence ao produto da venda" }
    }
    return { ok: true }
  }
  if (campanha.contaTrafegoId !== input.contaTrafegoId) {
    return { ok: false, error: "Campanha não pertence à conta da venda" }
  }
  return { ok: true }
}

/**
 * Reenvio de postback: se a venda ainda está sem campanha e o campaign id casou,
 * preenche `campanhaId` e recalcula rollup/regras. Não sobrescreve atribuição.
 */
export async function atribuirCampanhaSeOrfa(
  client: PrismaClient,
  venda: { id: string; campanhaId: string | null; produtoId: string | null },
  campanhaId: string | null,
): Promise<boolean> {
  if (venda.campanhaId || !campanhaId) return false
  await client.vendaAfiliado.update({
    where: { id: venda.id },
    data: { campanhaId },
  })
  await recomputeCampanhaRollups(client, campanhaId)
  if (venda.produtoId) await recomputeProdutoRollups(client, venda.produtoId)
  await avaliarRegrasCampanha(client, campanhaId)
  return true
}
