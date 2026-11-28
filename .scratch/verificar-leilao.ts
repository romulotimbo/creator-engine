import { readFileSync } from "node:fs"
import { PrismaClient } from "@prisma/client"
import { decidirProjecao, parseArquivoLeilao } from "../src/lib/afiliados/leilao-keyword.ts"

const LULU = "cms9cc6wg004zn201ya6tgijl"
const arquivo = parseArquivoLeilao(
  JSON.parse(readFileSync(".scratch/radar-analise-keyword-plan.sem-lulutox.json", "utf8")),
)
const db = new PrismaClient()

function n(v) {
  if (v == null) return null
  const x = Number(v)
  return Number.isFinite(x) ? x : null
}

function quase(a: number | null, b: number | null) {
  if (a == null && b == null) return true
  if (a == null || b == null) return false
  return Math.abs(a - b) < 0.011
}

const porOferta = new Map<string, typeof arquivo.coletas>()
for (const c of arquivo.coletas) {
  const lista = porOferta.get(c.ofertaDecisaoId) ?? []
  lista.push(c)
  porOferta.set(c.ofertaDecisaoId, lista)
}

async function main() {
const [coletas, termos, ofertas, luluColetas] = await Promise.all([
  db.leilaoKeywordColeta.count(),
  db.leilaoKeywordTermo.count(),
  db.ofertaDecisao.count(),
  db.leilaoKeywordColeta.count({ where: { ofertaDecisaoId: LULU } }),
])

const lulu = await db.ofertaDecisao.findUnique({
  where: { id: LULU },
  select: {
    nome: true,
    cpcMinimo: true,
    cpcMaximo: true,
    cpcMedioEsperado: true,
    volumeBuscaMensal: true,
    keywordsPrioritarias: true,
    scoreCalculado: true,
    completudeDados: true,
    brandBiddingPermitido: true,
  },
})

const linhas = []
const divergencias = []
for (const [id, coletasOferta] of porOferta) {
  const oferta = await db.ofertaDecisao.findUnique({
    where: { id },
    select: {
      nome: true,
      brandBiddingPermitido: true,
      geoPrioritario: true,
      cpcMinimo: true,
      cpcMaximo: true,
      cpcMedioEsperado: true,
      volumeBuscaMensal: true,
      keywordsPrioritarias: true,
    },
  })
  const fotos = await db.leilaoKeywordColeta.findMany({
    where: { ofertaDecisaoId: id },
    include: { termos: { select: { keyword: true } } },
  })
  const decisao = decidirProjecao(
    coletasOferta.map((c) => ({
      geo: c.geo,
      termos: c.termos,
      previsaoCpcMedio: c.previsaoAgregada?.cpcMedio ?? null,
    })),
    oferta!.brandBiddingPermitido,
    oferta!.geoPrioritario,
  )
  const termosArquivo = coletasOferta.reduce((s, c) => s + c.termos.length, 0)
  const termosBanco = fotos.reduce((s, f) => s + f.termos.length, 0)
  if (fotos.length !== coletasOferta.length || termosBanco !== termosArquivo) {
    divergencias.push({ nome: oferta!.nome, fotos: fotos.length, esperadoFotos: coletasOferta.length, termosBanco, termosArquivo })
  }
  if (decisao.acao === "ambiguo") {
    const intacto =
      n(oferta!.cpcMedioEsperado) == null &&
      n(oferta!.cpcMinimo) == null &&
      oferta!.volumeBuscaMensal == null &&
      oferta!.keywordsPrioritarias.length === 0
    linhas.push({ nome: oferta!.nome, acao: "ambiguo", intacto, geos: coletasOferta.map((c) => c.geo).join(",") })
    if (!intacto) divergencias.push({ nome: oferta!.nome, problema: "ambiguo alterou campos" })
    continue
  }
  const campos = decisao.campos
  const ok =
    quase(n(oferta!.cpcMinimo), campos.cpcMinimo) &&
    quase(n(oferta!.cpcMaximo), campos.cpcMaximo) &&
    quase(n(oferta!.cpcMedioEsperado), campos.cpcMedioEsperado) &&
    oferta!.volumeBuscaMensal === campos.volumeBuscaMensal &&
    JSON.stringify(oferta!.keywordsPrioritarias) === JSON.stringify(campos.keywordsPrioritarias)
  if (!ok) {
    divergencias.push({
      nome: oferta!.nome,
      banco: {
        cpcMinimo: n(oferta!.cpcMinimo),
        cpcMaximo: n(oferta!.cpcMaximo),
        cpcMedioEsperado: n(oferta!.cpcMedioEsperado),
        volume: oferta!.volumeBuscaMensal,
        keywords: oferta!.keywordsPrioritarias,
      },
      esperado: campos,
    })
  }
  linhas.push({
    nome: oferta!.nome,
    acao: decisao.acao,
    geo: decisao.acao === "projetar" ? decisao.geo : null,
    cpcMin: campos.cpcMinimo,
    cpcMax: campos.cpcMaximo,
    cpcMedio: campos.cpcMedioEsperado,
    volume: campos.volumeBuscaMensal,
    keywords: campos.keywordsPrioritarias.length,
    ok,
  })
}

console.log(JSON.stringify({
  ofertas,
  coletas,
  termos,
  luluColetas,
  lulu: lulu && {
    nome: lulu.nome,
    cpcMinimo: n(lulu.cpcMinimo),
    cpcMaximo: n(lulu.cpcMaximo),
    cpcMedioEsperado: n(lulu.cpcMedioEsperado),
    volumeBuscaMensal: lulu.volumeBuscaMensal,
    keywords: lulu.keywordsPrioritarias,
    score: n(lulu.scoreCalculado),
    completude: lulu.completudeDados,
    brand: lulu.brandBiddingPermitido,
  },
  divergencias,
  linhas: linhas.sort((a, b) => a.nome.localeCompare(b.nome)),
}, null, 2))

await db.$disconnect()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
