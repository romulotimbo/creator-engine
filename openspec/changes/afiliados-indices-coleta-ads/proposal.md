## Why

A ficha da campanha já lista palavras-chave, dispositivos, locais e públicos, mas CPC, cliques, impressões, vendas e custo da conversão só mudam quando o operador registra linha à mão. A coleta n8n do Google Ads já atualiza o snapshot diário da campanha e ainda não alimenta esses índices. O operador precisa ver na ficha a realidade atual do Ads, sem redigitar o acumulado.

## What Changes

- Estender o snapshot `POST /api/afiliados/ingestao/ads-snapshot` (`schema_version: "1.0.0"`) com os quatro eixos do experimento, em janela vitalícia até D-1 (acumulado desde o início da campanha), distinta de `daily_metrics[]`.
- O n8n (`aCeAdsCollect26` e os jobs que o chamam) passa a consultar `keyword_view`, dispositivo, `location_view`, audiências e demografias, e a declarar esses recursos em `resources_collected`.
- A ingestão espelha a campanha inteira: cria identidade que só existe no Ads, atualiza status, lance % (`bid_modifier`) e métricas com linha `origem=COLETA`, e marca vigente `EXCLUIDO` quando o critério some do Ads. Identidade e flags manuais permanecem.
- `validadoVisualmente` e `negativado` continuam só manuais. Negativa do Ads não grava `negativado`.
- Lance dos quatro eixos é o percentual derivado de `bid_modifier` (`(modificador - 1) × 100`; ausente = `0%`; `0` = `-100%`).
- Público passa a ser audiência **e** demografia (gênero, idade, renda, estado parental), em linhas separadas com rótulo de família. A API do Ads não entrega `masculino 45-54` numa linha só.
- Valores monetários do índice gravam na moeda da conta; a ficha converte BRL→USD pela PTAX de venda na leitura.
- A ficha deixa de tratar lance e status como caderno interno: a coleta prevalece. Flags da palavra-chave seguem editáveis. Adicionar/registrar/excluir identidade coletada deixa de competir com o espelho.
- Recurso ausente em `resources_collected` não zera nem exclui índices daquele eixo (`Não coletado`).
- Linha `COLETA` de índice deixa de contar como atividade do operador na Saúde dos dados.
- Fora desta change: escrever no Google Ads, taxa de avanço, postback de venda, `SegmentoCampanhaSnapshot` e regras da Fila.

## Capabilities

### New Capabilities
- `afiliados-indices-coleta-ads`: contrato do snapshot com os quatro eixos, recursos coletados, janela vitalícia, espelho da campanha (criar / atualizar / excluir vigente), degradação quando o recurso falta, e o coletor n8n.

### Modified Capabilities
- `afiliados-indices-campanha`: vigente de coleta prevalece; público com rótulo de família; lance % a partir de `bid_modifier`; flags intactas na coleta; identidade some do Ads só vira `EXCLUIDO`.
- `campanha-ficha`: listas vigentes refletem o Ads; conversão USD na leitura; copy de lance/status; ações manuais de identidade coletada; flags continuam.
- `afiliados-painel`: atividade “índice” na Saúde considera só linha `MANUAL`.

## Impact

- **Ingestão:** `src/lib/afiliados/ingestao-adloop.ts`, `ingestao-adloop-processar.ts`, fixture e testes; rota `ads-snapshot` inalterada no path e no token.
- **Índices:** persistência `IndiceCampanha` / `IndiceCampanhaLinha`; leitura da ficha e do comparativo.
- **UI:** `campanha-indices-panel.tsx` e loader da ficha (PTAX).
- **Saúde:** `painel.ts` (`atividadeMaisRecente`).
- **n8n (VPS, fora do repo):** workflow `aCeAdsCollect26`; jobs Daily, Weekly e Manual.
- **Docs:** `CLAUDE.md`, `docs/VPS-ROMULOHUB.md`, `CONTEXT.md`.
- **Schema Prisma:** sem tabela nova; valores do índice continuam na linha temporal. SQL de produção só se algum índice auxiliar for necessário.
