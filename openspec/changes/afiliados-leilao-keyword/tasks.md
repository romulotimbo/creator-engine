## 1. Schema

- [x] 1.1 Modelos `LeilaoKeywordColeta` e `LeilaoKeywordTermo` no Prisma, unique `(ofertaDecisaoId, geo, capturadaEm)`, campos nullable onde o Planner omite
- [x] 1.2 SQL idempotente `prisma/sql/19-leilao-keyword.sql` sem alterar colunas de `OfertaDecisao`

## 2. Domínio

- [x] 2.1 `src/lib/afiliados/leilao-keyword.ts`: parse do JSON, conjunto elegível, escolha de geo, projeção (previsão vs ponto médio ponderado, volume do termo cabeça, marca fora quando o bidding é proibido)
- [x] 2.2 Testes: seleção com previsão, semente `1.12–3.94` → médio `2.53` e volume `260`, Lulutox-equivalente anula os cinco campos e mantém a foto, dois geos sem prioritário não projetam, arquivo mais antigo não rebaixa, ausência permanece `null`

## 3. Script de carga

- [x] 3.1 `scripts/afiliados/import-leilao-keyword.ts` (`npx tsx`, caminho do JSON; default `.scratch/radar-analise-keyword-plan.resultado.json`)
- [x] 3.2 Gravar foto, substituir o mesmo dia, pular oferta inexistente, projetar só a data vigente e recalcular score com `calcularScoreOferta` na mesma escrita
- [x] 3.3 Relatório: coletas, projetadas, anuladas, ambíguas, ausentes. Não tocar em `brandBiddingPermitido`, `SerieTermo` nem `IndiceCampanha`

## 4. Leitura

- [x] 4.1 Detalhe autenticado da oferta devolve as coletas vigentes e o geo projetado (`null` se não houve projeção); 401 sem sessão
- [x] 4.2 Modal da oferta lista as palavras (volume, faixa de CPC, marca, semente, selecionado) com a copy de leilão do Planner e de marca excluída do número

## 5. Linguagem e carga da referência

- [x] 5.1 `CONTEXT.md`: leilão de keyword do Radar, distinto de Termo e de Palavra-chave da campanha
- [ ] 5.2 Rodar o script no JSON de referência e conferir uma oferta projetada, uma anulada por marca (Lulutox) e uma ambígua sem sobrescrever
