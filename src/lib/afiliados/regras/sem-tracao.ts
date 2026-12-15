import type { PrismaClient } from "@prisma/client"
import { decimalNum } from "@/lib/afiliados"
import { criarItemFilaComDedup } from "@/lib/afiliados/fila"
import { getLimiar } from "@/lib/afiliados/limiares"

/**
 * Campanha em teste sem tração (afiliados-visao-gerencial, F2) — gatilho do
 * SOP "5. Destravar campanha (sem tração)".
 *
 * Dispara quando a campanha está `TESTANDO` há pelo menos
 * `teste.semTracao.horasMinimas` e, nos últimos 2 dias de snapshot,
 * impressões = 0 ou cliques < `teste.semTracao.cliquesMin`.
 *
 * Guardas:
 * - Ingestão parada não é campanha travada: exige snapshot de pelo menos 2
 *   dos últimos 3 dias (o zero materializado pela ingestão é zero real do
 *   Ads; a ausência de linha não é).
 * - Ciclo de 24h: depois de um item resolvido ou de um ajuste registrado, só
 *   volta a disparar 24h depois (o SOP sobe CPA/orçamento 5–10% a cada 24h).
 * - Teto no breakeven: com CPA alvo já ≥ `cpaAlvoBreakeven`, o item pede
 *   para não aumentar o CPA e seguir o fim do SOP 5 (duplicar, outra conta,
 *   Maximizar Cliques ou encerrar). Não sugere troca de página.
 */

export function resumoSemTracao(avaliacao: {
  impressoes: number
  cliques: number
  noBreakeven: boolean
}): string {
  const base = `Sem tração (${avaliacao.impressoes} impressões, ${avaliacao.cliques} cliques em 2 dias)`
  if (avaliacao.noBreakeven) {
    return `${base} e CPA alvo já no breakeven — não aumentar o CPA: duplicar a campanha, testar outra conta, migrar para Maximizar Cliques ou encerrar.`
  }
  return `${base} — seguir o SOP "5. Destravar campanha (sem tração)": aumentar CPA e orçamento aos poucos, um estímulo por vez.`
}

export const REGRA_SEM_TRACAO = "teste.semTracao"

const DIA_MS = 24 * 60 * 60 * 1000

export type AvaliacaoSemTracao =
  | { disparar: false; motivo: "fora_de_teste" | "cedo_demais" | "sem_dados_recentes" | "com_tracao" | "ciclo_24h" }
  | { disparar: true; impressoes: number; cliques: number; noBreakeven: boolean }

export function avaliarSemTracao(input: {
  status: string
  inicio: Date
  agora: Date
  horasMinimas: number
  cliquesMin: number
  snapshots: Array<{ dataSnapshot: Date; impressoes: number | null; cliques: number | null }>
  ultimaAcao: Date | null
  cpaAlvoAtual: number | null
  cpaAlvoBreakeven: number | null
}): AvaliacaoSemTracao {
  if (input.status !== "TESTANDO") return { disparar: false, motivo: "fora_de_teste" }
  if (input.agora.getTime() - input.inicio.getTime() < input.horasMinimas * 60 * 60 * 1000) {
    return { disparar: false, motivo: "cedo_demais" }
  }

  const hoje = Date.UTC(input.agora.getUTCFullYear(), input.agora.getUTCMonth(), input.agora.getUTCDate())
  const recentes = input.snapshots
    .filter((s) => new Date(s.dataSnapshot).getTime() >= hoje - 2 * DIA_MS)
    .sort((a, b) => new Date(b.dataSnapshot).getTime() - new Date(a.dataSnapshot).getTime())
    .slice(0, 2)
  if (recentes.length < 2) return { disparar: false, motivo: "sem_dados_recentes" }

  const impressoes = recentes.reduce((acc, s) => acc + (s.impressoes ?? 0), 0)
  const cliques = recentes.reduce((acc, s) => acc + (s.cliques ?? 0), 0)
  if (impressoes > 0 && cliques >= input.cliquesMin) return { disparar: false, motivo: "com_tracao" }

  if (input.ultimaAcao && input.agora.getTime() - input.ultimaAcao.getTime() < DIA_MS) {
    return { disparar: false, motivo: "ciclo_24h" }
  }

  const noBreakeven =
    input.cpaAlvoAtual != null && input.cpaAlvoBreakeven != null && input.cpaAlvoAtual >= input.cpaAlvoBreakeven
  return { disparar: true, impressoes, cliques, noBreakeven }
}

export async function avaliarRegraSemTracao(
  client: PrismaClient,
  campanhaId: string,
  agora: Date = new Date(),
): Promise<void> {
  const campanha = await client.campanha.findUnique({
    where: { id: campanhaId },
    select: {
      id: true,
      status: true,
      dataInicio: true,
      createdAt: true,
      produtoId: true,
      produto: { select: { cpaAlvoBreakeven: true } },
      snapshots: {
        where: { dataSnapshot: { gte: new Date(agora.getTime() - 4 * DIA_MS) } },
        select: { dataSnapshot: true, impressoes: true, cliques: true },
      },
      ajustes: { orderBy: { data: "desc" }, take: 5, select: { tipo: true, valorNovo: true, data: true } },
    },
  })
  if (!campanha || campanha.status !== "TESTANDO") return

  const [horasMinimas, cliquesMin, ultimoItem] = await Promise.all([
    getLimiar(client, "teste.semTracao.horasMinimas", { produtoId: campanha.produtoId }),
    getLimiar(client, "teste.semTracao.cliquesMin", { produtoId: campanha.produtoId }),
    client.itemFila.findFirst({
      where: { tipoAlvo: "CAMPANHA", alvoId: campanhaId, regra: REGRA_SEM_TRACAO, resolvidoEm: { not: null } },
      orderBy: { resolvidoEm: "desc" },
      select: { resolvidoEm: true },
    }),
  ])

  const ultimoAjuste = campanha.ajustes[0]?.data ?? null
  const candidatos = [ultimoAjuste, ultimoItem?.resolvidoEm ?? null].filter((d): d is Date => !!d)
  const ultimaAcao = candidatos.length ? new Date(Math.max(...candidatos.map((d) => d.getTime()))) : null
  const cpaAjuste = campanha.ajustes.find((a) => a.tipo === "CPA_ALVO")

  const avaliacao = avaliarSemTracao({
    status: campanha.status,
    inicio: campanha.dataInicio ?? campanha.createdAt,
    agora,
    horasMinimas,
    cliquesMin,
    snapshots: campanha.snapshots,
    ultimaAcao,
    cpaAlvoAtual: cpaAjuste?.valorNovo != null ? decimalNum(cpaAjuste.valorNovo) : null,
    cpaAlvoBreakeven: campanha.produto.cpaAlvoBreakeven != null ? decimalNum(campanha.produto.cpaAlvoBreakeven) : null,
  })
  if (!avaliacao.disparar) return

  await criarItemFilaComDedup(client, {
    tipoAlvo: "CAMPANHA",
    alvoId: campanhaId,
    regra: REGRA_SEM_TRACAO,
    prioridade: avaliacao.noBreakeven ? "ALTA" : "MEDIA",
    resumo: resumoSemTracao(avaliacao),
    evidencia: {
      impressoes: avaliacao.impressoes,
      cliques: avaliacao.cliques,
      cliquesMin,
      horasMinimas,
      noBreakeven: avaliacao.noBreakeven,
    },
  })
}
