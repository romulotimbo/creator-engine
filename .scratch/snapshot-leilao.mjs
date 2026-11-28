import { readFileSync, writeFileSync } from "node:fs"

const ids = readFileSync(".scratch/ids-leilao.txt", "utf8")
  .trim()
  .split(/\n/)
  .map((s) => `'${s.replace(/'/g, "''")}'`)

const sql = `SET search_path TO creator_engine;
COPY (
  SELECT id, nome,
    "cpcMinimo", "cpcMaximo", "cpcMedioEsperado", "volumeBuscaMensal",
    "keywordsPrioritarias", "scoreCalculado", "completudeDados", "brandBiddingPermitido"
  FROM "OfertaDecisao"
  WHERE id IN (${ids.join(",")})
  ORDER BY nome
) TO STDOUT WITH (FORMAT csv, HEADER true);
`
writeFileSync(".scratch/snapshot-leilao.sql", sql)
console.log("snapshot sql", ids.length)
