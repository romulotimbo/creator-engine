/**
 * Carga da foto de leilão Keyword Planner e projeção na OfertaDecisao.
 *
 *   npx tsx scripts/afiliados/import-leilao-keyword.ts [caminho.json]
 *
 * Default: .scratch/radar-analise-keyword-plan.resultado.json
 * Não altera brandBiddingPermitido, SerieTermo nem IndiceCampanha.
 */
import { readFileSync } from "node:fs"
import { Prisma, PrismaClient } from "@prisma/client"
import { calcularScoreOferta } from "../../src/lib/afiliados/scoring"
import {
  dataPermiteProjecao,
  decidirProjecao,
  parseArquivoLeilao,
  type ColetaLeilao,
  type PrevisaoLeilao,
  type ProjecaoCampos,
} from "../../src/lib/afiliados/leilao-keyword"

const CAMINHO_DEFAULT = ".scratch/radar-analise-keyword-plan.resultado.json"

function numOrNull(v: { toString(): string } | number | null | undefined): number | null {
  if (v == null) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function diaUtc(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function dataDoDia(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`)
}

function camposPrevisao(p: PrevisaoLeilao | null) {
  const vazio = {
    previsaoDias: null,
    previsaoCpcMaxUsado: null,
    previsaoCliques: null,
    previsaoCusto: null,
    previsaoCpcMedio: null,
    previsaoConversoes: null,
    previsaoCpaMedio: null,
  }
  if (!p) return vazio
  return {
    previsaoDias: p.dias,
    previsaoCpcMaxUsado: p.cpcMaxUsado,
    previsaoCliques: p.cliques,
    previsaoCusto: p.custo,
    previsaoCpcMedio: p.cpcMedio,
    previsaoConversoes: p.conversoes,
    previsaoCpaMedio: p.cpaMedio,
  }
}

async function gravarColeta(
  tx: Prisma.TransactionClient,
  coleta: ColetaLeilao,
  capturadaEm: string,
  moeda: string | null,
) {
  const data = dataDoDia(capturadaEm)
  const where = {
    ofertaDecisaoId_geo_capturadaEm: {
      ofertaDecisaoId: coleta.ofertaDecisaoId,
      geo: coleta.geo,
      capturadaEm: data,
    },
  }
  const campos = {
    moeda,
    languageConstant: coleta.languageConstant,
    geoTargetConstant: coleta.geoTargetConstant,
    brandBiddingPermitido: coleta.brandBiddingPermitido,
    ...camposPrevisao(coleta.previsaoAgregada),
  }
  const existente = await tx.leilaoKeywordColeta.findUnique({ where })
  const coletaId = existente
    ? existente.id
    : (await tx.leilaoKeywordColeta.create({
        data: {
          ofertaDecisaoId: coleta.ofertaDecisaoId,
          geo: coleta.geo,
          capturadaEm: data,
          ...campos,
        },
      })).id

  if (existente) {
    await tx.leilaoKeywordTermo.deleteMany({ where: { coletaId } })
    await tx.leilaoKeywordColeta.update({ where: { id: coletaId }, data: campos })
  }

  if (coleta.termos.length > 0) {
    await tx.leilaoKeywordTermo.createMany({
      data: coleta.termos.map((t) => ({
        coletaId,
        keyword: t.keyword,
        volumeMensal: t.volumeMensal,
        concorrencia: t.concorrencia,
        indiceConcorrencia: t.indiceConcorrencia,
        cpcTopoMin: t.cpcTopoMin,
        cpcTopoMax: t.cpcTopoMax,
        contemMarca: t.contemMarca,
        semente: t.semente,
        selecionado: t.selecionado,
        ...camposPrevisao(t.previsao),
      })),
    })
  }
}

function camposEscrevemAlgo(campos: ProjecaoCampos): boolean {
  return campos.cpcMedioEsperado != null
    || campos.cpcMinimo != null
    || campos.cpcMaximo != null
    || campos.volumeBuscaMensal != null
    || campos.keywordsPrioritarias.length > 0
}

async function main() {
  const caminho = process.argv[2] ?? CAMINHO_DEFAULT
  const arquivo = parseArquivoLeilao(JSON.parse(readFileSync(caminho, "utf8")))
  const db = new PrismaClient()

  const porOferta = new Map<string, ColetaLeilao[]>()
  for (const coleta of arquivo.coletas) {
    const lista = porOferta.get(coleta.ofertaDecisaoId) ?? []
    lista.push(coleta)
    porOferta.set(coleta.ofertaDecisaoId, lista)
  }

  const relatorio = {
    coletas: 0,
    projetadas: 0,
    anuladas: 0,
    ambiguas: 0,
    historico: 0,
    ausentes: [] as string[],
  }

  try {
    for (const [ofertaDecisaoId, coletas] of porOferta) {
      const oferta = await db.ofertaDecisao.findUnique({
        where: { id: ofertaDecisaoId },
        select: {
          id: true,
          brandBiddingPermitido: true,
          geoPrioritario: true,
          epcRede: true,
          refundPct: true,
          tendenciaTrafego30d: true,
          tendenciaTrafego60d: true,
          tendenciaTrafego90d: true,
          comissaoValor: true,
        },
      })
      if (!oferta) {
        relatorio.ausentes.push(ofertaDecisaoId)
        continue
      }

      const vigente = await db.leilaoKeywordColeta.findFirst({
        where: { ofertaDecisaoId },
        orderBy: { capturadaEm: "desc" },
        select: { capturadaEm: true },
      })
      const permite = dataPermiteProjecao(
        arquivo.capturadaEm,
        vigente ? diaUtc(vigente.capturadaEm) : null,
      )

      await db.$transaction(async (tx) => {
        for (const coleta of coletas) {
          await gravarColeta(tx, coleta, arquivo.capturadaEm, arquivo.moeda)
          relatorio.coletas += 1
        }
        if (!permite) {
          relatorio.historico += 1
          return
        }

        const decisao = decidirProjecao(
          coletas.map((c) => ({
            geo: c.geo,
            termos: c.termos,
            previsaoCpcMedio: c.previsaoAgregada?.cpcMedio ?? null,
          })),
          oferta.brandBiddingPermitido,
          oferta.geoPrioritario,
        )
        if (decisao.acao === "ambiguo") {
          relatorio.ambiguas += 1
          return
        }

        const campos = decisao.campos
        const score = calcularScoreOferta({
          epcRede: numOrNull(oferta.epcRede),
          refundPct: numOrNull(oferta.refundPct),
          tendenciaTrafego30d: numOrNull(oferta.tendenciaTrafego30d),
          tendenciaTrafego60d: numOrNull(oferta.tendenciaTrafego60d),
          tendenciaTrafego90d: numOrNull(oferta.tendenciaTrafego90d),
          comissaoValor: numOrNull(oferta.comissaoValor),
          cpcMedioEsperado: campos.cpcMedioEsperado,
          volumeBuscaMensal: campos.volumeBuscaMensal,
        })
        await tx.ofertaDecisao.update({
          where: { id: ofertaDecisaoId },
          data: {
            cpcMinimo: campos.cpcMinimo,
            cpcMaximo: campos.cpcMaximo,
            cpcMedioEsperado: campos.cpcMedioEsperado,
            volumeBuscaMensal: campos.volumeBuscaMensal,
            keywordsPrioritarias: campos.keywordsPrioritarias,
            scoreCalculado: score.scoreCalculado,
            completudeDados: score.completudeDados,
            scoreBreakdown: score.scoreBreakdown as unknown as Prisma.InputJsonValue,
          },
        })
        if (decisao.acao === "anular" || !camposEscrevemAlgo(campos)) relatorio.anuladas += 1
        else relatorio.projetadas += 1
      })
    }
  } finally {
    await db.$disconnect()
  }

  console.log(JSON.stringify({
    arquivo: caminho,
    capturadaEm: arquivo.capturadaEm,
    moeda: arquivo.moeda,
    ...relatorio,
  }, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
