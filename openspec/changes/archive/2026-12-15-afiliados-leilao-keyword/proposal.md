## Why

A pesquisa de CPC do Keyword Planner (3 de outubro de 2026, 45 ofertas) está num JSON em `.scratch` e não entra no Radar. `OfertaDecisao` só guarda um trio de CPC e um volume; `SerieTermo` guarda um número por dia e não cabe a faixa de leilão. Sem uma foto por palavra-chave e uma projeção explícita, a coluna CPC Ads continua “Sem Ads” ou mistura termo de marca que o operador não pode comprar.

## What Changes

- Foto append-only do leilão por `OfertaDecisao` × geo × palavra-chave: volume mensal médio, concorrência, índice, CPC de topo (mín/máx), flags de semente e de marca, previsão de 30 dias quando o Planner devolveu.
- Script idempotente que lê o JSON de referência (ou outro arquivo no mesmo formato) e grava a foto. Oferta inexistente é pulada e reportada. Reexecutar a mesma data substitui a foto daquele dia; outra data acrescenta.
- Projeção na oferta, só do conjunto elegível: `cpcMinimo`, `cpcMaximo`, `cpcMedioEsperado`, `volumeBuscaMensal`, `keywordsPrioritarias`. Score e completude recalculam no mesmo algoritmo de hoje.
- Termo de marca fica de fora dessa projeção quando `brandBiddingPermitido` é falso. A foto continua com a linha, marcada como excluída do número.
- Conjunto vazio ou CPC ausente grava `null`. Zero significaria “coletado e deu zero”.
- `brandBiddingPermitido` não é reescrito: no JSON ele é entrada do plano, não achado da API.
- Leitura somente na ficha/modal da oferta: palavras da coleta vigente, com o que entrou no número e o que ficou de fora.

Fora desta change: `Termo`/`SerieTermo`, `IndiceCampanha`, envelope `POST /api/afiliados/ingestao`, curva ascendente (um ponto de média de 12 meses não é série mensal), escrita no Google Ads.

## Capabilities

### New Capabilities

- `afiliados-leilao-keyword`: foto do leilão Keyword Planner por oferta, geo e palavra-chave; script de carga do JSON; regra de projeção na oferta, com exclusão de marca quando o bidding está proibido.

### Modified Capabilities

- `afiliados-radar-decisao`: o recálculo de score/completude também dispara quando o script projeta o leilão. A coluna CPC Ads e o volume passam a refletir essa projeção. A importação CSV continua sem apagar CPC manual.

## Impact

- **Schema:** modelos novos de coleta e de termo do leilão. SQL idempotente em `prisma/sql/`. `OfertaDecisao` não ganha coluna; os cinco campos de leilão já existem e são sobrescritos pela projeção.
- **Script:** `tsx` na raiz do repo, domínio testável em `src/lib/afiliados/`. O JSON de referência permanece em `.scratch` e é argumento do script.
- **UI:** bloco somente leitura no modal da oferta. Sem endpoint M2M.
- **Score:** presença de `cpcMedioEsperado` ou `volumeBuscaMensal` tira a penalidade de completude parcial. O valor do CPC não entra na fórmula.
- **Docs:** `CONTEXT.md` distingue leilão de keyword (Radar) de Termo e de Palavra-chave da campanha.
