## Context

O Radar já persiste na `OfertaDecisao` um trio de CPC (`cpcMinimo`, `cpcMaximo`, `cpcMedioEsperado`), `volumeBuscaMensal` e `keywordsPrioritarias`. A coluna CPC Ads lê `cpcMedioEsperado`. O score usa esses campos só como presença: com dado de rede e com CPC ou volume, a completude vira `COMPLETO` e a penalidade de 5 pontos sai. O valor do CPC não entra na fórmula.

`Termo`/`SerieTermo` é demanda de busca: um `valor` por `(termoId, geo, fonte, data)`. A curva ascendente precisa de outro ponto ~90 e ~365 dias antes. O JSON do Planner é outra coisa: para cada oferta × geo, várias palavras com volume médio de 12 meses, concorrência e a faixa de lance de topo de página (`cpcTopoMin`/`cpcTopoMax`), mais uma previsão de 30 dias só nos termos que passaram o filtro (volume ≥ 300, marca conforme `excluirMarca`, máx. 12).

A referência é `.scratch/radar-analise-keyword-plan.resultado.json` (3 de outubro de 2026, USD, API v24): 68 chamadas `OK`, 45 ofertas, 5 com mais de um geo. 28 têm conjunto elegível; 11 ficam sem número porque o bidding de marca está proibido e só a semente de marca tem CPC (Lulutox é o caso grande); 6 não têm CPC em termo nenhum.

`brandBiddingPermitido` na oferta já existe e foi entrada do plano de chamadas. O CSV de ofertas não apaga CPC manual. `IndiceCampanha` é lance percentual de campanha no ar.

## Goals / Non-Goals

**Goals:**

- Foto append-only do pacote do Planner, ligada à `OfertaDecisao`, com geo e data da coleta.
- Script idempotente que lê um JSON nesse formato e grava a foto.
- Projeção dos cinco campos já existentes, com a regra de conjunto elegível e de geo fechada abaixo.
- Recálculo de score/completude pelo `calcularScoreOferta` atual.
- Leitura da foto vigente no modal da oferta.

**Non-Goals:**

- Gravar `SerieTermo` ou alimentar a curva ascendente.
- Criar ou editar `IndiceCampanha`.
- Estender `POST /api/afiliados/ingestao` ou criar token M2M.
- Escrever no Google Ads.
- Alterar `brandBiddingPermitido`.
- Fazer a importação CSV passar a escrever CPC.
- Tela nova, seletor de data histórica, ou edição da foto pela UI.

## Decisions

### D1 — Dois modelos, foto e não série de um número

**Decisão:** `LeilaoKeywordColeta` (uma chamada: oferta, geo, `capturadaEm`, moeda, `languageConstant`, `geoTargetConstant`, `brandBiddingPermitido` da chamada, previsão agregada) e `LeilaoKeywordTermo` (palavra, volume, concorrência, índice, `cpcTopoMin`, `cpcTopoMax`, `contemMarca`, `semente`, `selecionado`, previsão do termo). Tudo nullable onde o Planner omitiu. `selecionado` distingue o que passou o filtro do que só veio em `ideiasBrutas`.

**Alternativas:** enfiar o pacote em `SerieTermo` — a chave única é um escalar, e a média de 12 meses não é ponto mensal. Estender `IndiceCampanha` — o grão é campanha no ar, e estas ofertas ainda estão no Radar. JSON solto na oferta — a próxima coleta apaga a anterior e não dá para consultar por geo.

### D2 — Data da coleta; o mesmo dia substitui; dia anterior não rebaixa o vigente

**Decisão:** `capturadaEm` é a data `geradoEm` do arquivo (dia civil UTC). Unicidade `(ofertaDecisaoId, geo, capturadaEm)`. Reimportar esse dia apaga os termos daquela coleta e grava de novo. Uma data mais nova convive com a antiga. A projeção só roda se `capturadaEm` do arquivo for a mais recente já gravada para a oferta (empate no mesmo dia também projeta). Importar um arquivo mais velho guarda história e não mexe nos cinco campos.

### D3 — Conjunto elegível

Por coleta, nesta ordem:

1. Se `termosSelecionados` não está vazio, o conjunto é esse.
2. Senão, o conjunto são as sementes (`semente = true`) que tenham ao menos um CPC de topo ou um volume não nulo.
3. Se `brandBiddingPermitido` da oferta é falso, saem do conjunto as linhas com `contemMarca`. O flag lido é o da `OfertaDecisao` no banco, não o cópia da chamada — a chamada já foi gerada com esse flag; a oferta é a fonte na hora de projetar.

Conjunto vazio na coleta escolhida projeta os cinco campos como `null` (keywords `[]`). Não se grava zero no lugar de ausência.

### D4 — Números da projeção

Sobre o conjunto da coleta escolhida:

- `cpcMinimo` = menor `cpcTopoMin` presente. Sem nenhum, `null`.
- `cpcMaximo` = maior `cpcTopoMax` presente. Sem nenhum, `null`.
- `cpcMedioEsperado` = `previsaoAgregada.cpcMedio` quando o conjunto veio de `termosSelecionados` e a previsão existe. No fallback de semente, ponto médio da faixa ponderado pelo volume: lado único usa esse lado; peso é `volumeMensal` se `> 0`; se a soma dos pesos é 0, média simples. Duas casas, meio para longe de zero.
- `volumeBuscaMensal` = maior `volumeMensal` do conjunto (o termo cabeça). Somar palavras conta a mesma busca duas vezes. Todos nulos → `null`. Zero confirmado permanece 0.
- `keywordsPrioritarias` = os textos do conjunto, volume decrescente, desempate pelo texto.

`brandBiddingPermitido` não entra no `update`.

### D5 — Qual geo vira o número único

A oferta tem um trio; a foto tem N geos. Para a data vigente:

1. Se `geoPrioritario` casa com um geo da coleta (case-insensitive) e esse geo tem conjunto elegível não vazio, projeta esse geo.
2. Senão, se exatamente um geo tem conjunto não vazio, projeta esse geo.
3. Senão, se todo geo tem conjunto vazio, projeta `null` nos cinco campos (a coleta aconteceu; não há leilão comprável).
4. Senão (dois ou mais geos com conjunto, e o prioritário não desempatou), não altera os cinco campos. A foto de cada geo fica gravada.

`GLOBAL` é o geo da chamada sem `geoTargetConstant`. Não se converte para o prioritário.

### D6 — Oferta que não existe

O script não cria `OfertaDecisao`. Id desconhecido entra no relatório e a chamada é ignorada. Nome do JSON não faz match: o vínculo é `ofertaDecisaoId`.

### D7 — Domínio puro + script fino

**Decisão:** `src/lib/afiliados/leilao-keyword.ts` faz parse do JSON, conjunto elegível, escolha de geo e projeção. O script `scripts/afiliados/import-leilao-keyword.ts` (`npx tsx`, caminho do arquivo como argumento, default o JSON de referência) abre o Prisma, grava e imprime contagens: coletas, projetadas, anuladas, ambíguas, ausentes. Testes Vitest cobrem a função pura com recortes do JSON (Lulutox, semente com marca permitida, seleção com previsão, dois geos).

**Alternativas:** script Python direto no banco — foge do Prisma e do score em TypeScript. Endpoint autenticado de upload — o operador pediu script de carga desta referência, não uma segunda ingestão.

### D8 — Score na mesma transação da projeção

Quando D5 escreve os cinco campos, o script relê EPC, refund, tendências e comissão e grava `scoreCalculado`, `completudeDados` e `scoreBreakdown` via `calcularScoreOferta`. Quando D5 não escreve (geo ambíguo ou arquivo mais velho), o score não muda.

### D9 — Leitura no modal

`GET` do detalhe da oferta devolve as coletas vigentes (última `capturadaEm` de cada geo) e o geo usado na projeção (`null` se ambíguo ou se a oferta nunca foi projetada por este fluxo). O modal lista palavra, volume, faixa de CPC, marca, semente, selecionado. Copy: leilão do Planner, distinto do CPC realizado da campanha; termo de marca com bidding proibido não entra no número da oferta. Os inputs de CPC continuam editáveis; a próxima carga com data vigente sobrescreve.

## Risks / Trade-offs

- [Projeção apaga CPC digitado à mão] → É o efeito pedido para a data vigente. Arquivo mais velho não rebaixa. CSV continua sem tocar esses campos.
- [11 ofertas, inclusive Lulutox, ficam com CPC nulo] → A foto guarda o leilão de marca. O número do Radar não oferece um CPC que não se pode comprar.
- [MemFrame e similares com semente em vários geos e sem prioritário útil não ganham número] → Não se inventa média entre países. A foto por geo fica para a leitura.
- [Completude sobe e o score ganha 5 pontos sem o CPC pesar na fórmula] → Comportamento já especificado do score. O script só passa a preencher a presença.
- [Badge da UI e campos da oferta divergem se a regra mudar sem reimportar] → A UI recomputa o conjunto com a mesma função. Reimportar a data vigente realinha. Aceito.
- [`geoPrioritario` não casa com `GLOBAL`] → D5 passo 2 usa o único geo elegível. Vários `GLOBAL` não ocorrem; `GLOBAL` mais um país cai no passo 1 ou 4.

## Migration Plan

1. Prisma + `prisma/sql/19-leilao-keyword.sql` (tabelas, unique, FKs). Sem `ALTER` em `OfertaDecisao`.
2. Lib, testes, script.
3. Estender o GET da oferta e o modal.
4. Rodar o script no JSON de referência.
5. Rollback: dropar as tabelas novas. Os cinco campos da oferta ficam com o último valor projetado; restaurá-los exige backup anterior se a carga já tiver rodado.

## Open Questions

Nenhuma bloqueante. A regra de marca, o geo e o que não entra em `SerieTermo` foram fechados na exploração.
