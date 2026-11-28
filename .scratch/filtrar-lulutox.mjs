import { readFileSync, writeFileSync } from "node:fs"

const src = JSON.parse(readFileSync(".scratch/radar-analise-keyword-plan.resultado.json", "utf8"))
const LULU = "cms9cc6wg004zn201ya6tgijl"
const antes = src.resultados.length
src.resultados = src.resultados.filter((r) => r.ofertaDecisaoId !== LULU)
writeFileSync(".scratch/radar-analise-keyword-plan.sem-lulutox.json", JSON.stringify(src))
console.log(JSON.stringify({ antes, depois: src.resultados.length, ofertas: new Set(src.resultados.map((r) => r.ofertaDecisaoId)).size }))
