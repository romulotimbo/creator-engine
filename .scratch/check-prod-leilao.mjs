import { readFileSync, writeFileSync } from "node:fs"

const ids = readFileSync(".scratch/ids-leilao.txt", "utf8")
  .trim()
  .split(/\n/)
  .map((s) => `'${s.replace(/'/g, "''")}'`)

const sql = `SET search_path TO creator_engine;
SELECT count(*) AS ofertas FROM "OfertaDecisao";
SELECT count(*) AS casam FROM "OfertaDecisao" WHERE id IN (${ids.join(",")});
SELECT id, nome, "cpcMinimo", "cpcMaximo", "cpcMedioEsperado", "volumeBuscaMensal", "brandBiddingPermitido"
FROM "OfertaDecisao" WHERE nome ILIKE '%lulutox%';
SELECT to_regclass('creator_engine."LeilaoKeywordColeta"') AS tabela;
`
writeFileSync(".scratch/check-prod-leilao.sql", sql)
console.log("sql ok", ids.length)
