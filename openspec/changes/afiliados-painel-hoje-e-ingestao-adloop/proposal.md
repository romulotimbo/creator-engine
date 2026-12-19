## Why

A verificação matinal no Painel (`/afiliados`) está lenta e empurra decisões apressadas: a Saúde dos dados fica no rodapé, o Retorno duplica cards, as ofertas ativas não mostram teto/checkouts/entrega, o bloco de novas ofertas ocupa a tela mesmo com a carteira cheia, e as três rotinas aparecem abertas juntas. Ao mesmo tempo, a captura diária do Google Ads já roda na VPN via n8n + AdLoop, mas o Creator Engine ainda só aceita o envelope genérico `CAMPANHA_DIARIO` — sem `campaign_id`, compliance, termos pendentes, `change_event` nem log de sync.

Decisões fechadas em 19/12/2026: teto de teste = 100% da comissão; itens antigos de teto/faixa alta expiram no deploy; `nomeCurto` editável nesta change; taxa de avanço **fora** desta change (cada plataforma entra depois, com cálculo na base local); Placar em USD com BRL convertido pela PTAX de venda; checklist do SOP 9 só na UI; n8n diário = D-1 e backfill semanal; vendas pendentes > 30 dias no detalhe de Vendas.

## What Changes

- Reorganizar o Painel em **Painel · Hoje** com 5 seções verticais, preservando menu lateral, tema Synthwave CRT e as abas Painel | Ofertas | Configuração:
  1. **Saúde dos dados & Compliance** no topo, em chips clicáveis.
  2. **Placar** em USD com Ontem, Últimos 7 dias e Mês atual (gasto, comissão quebrada, lucro, ROI confirmado × projetado, CPA real). BRL converte pela PTAX de venda. Filtros 30d/90d ficam para análise, sem métricas secundárias no topo.
  3. **Fila de Decisão do Dia** + **Rotina Diária** em duas colunas; semanal/mensal só como badge.
  4. **Ofertas Ativas** com nome curto editável, barra gasto÷comissão (teto = 100% da comissão), checkouts, selo 7D, status real de entrega e trava de 24h. Sem taxa de avanço nesta change.
  5. **Radar de Oportunidades** retrátil: 1 linha se a carteira estiver cheia; até 3 ofertas se houver vaga.
- Corrigir o contador/coluna de revisões vencidas. Alinhar `teste.tetoComissao` a 100% de `ProdutoAfiliado.comissaoValor` (em USD). No deploy, expirar `ItemFila` `ABERTO`/`ADIADO` de `teste.tetoComissao` e `teste.alertaFaixaAlta` e reavaliar as campanhas `TESTANDO`.
- Expor ingestão AdLoop em `POST /api/afiliados/ingestao/ads-snapshot`, autenticada por `AFILIADOS_INGEST_TOKEN` (`X-Ingest-Token`), contrato `schema_version: "1.0.0"`. Job diário esperado: só D-1. Backfill semanal reenvia a janela maior. O Creator Engine continua somente leitura no Google Ads.
- Persistir `campaign_id`, moeda/fuso da conta, compliance, termos, `change_event`, log de sync e cotações PTAX. Valores Ads/venda ficam na moeda original; a conversão é na leitura. Campos de negócio do Creator Engine nunca são sobrescritos pela ingestão.
- **Não** calcular taxa de avanço, migrar Garimpo/Análise completo, histórico semanal/mensal, CPC/CTR no topo, nem automação ClickBank/MediaScalers/BuyGoods.

## Capabilities

### New Capabilities
- `afiliados-ingestao-adloop`: contrato JSON 1.0.0 (n8n → AdLoop → Creator Engine), autenticação, idempotência, log de sync, degradação quando um recurso opcional não foi coletado, janela D-1/backfill e persistência da moeda original.

### Modified Capabilities
- `afiliados-painel`: home vira Painel · Hoje em 5 seções; Saúde no topo; Placar em USD com PTAX; Radar retrátil; correção do contador/coluna de revisão; taxa de avanço fora do escopo.
- `afiliados-fila-decisao`: Painel com ações da fila do dia; checklist de UI no `teste.tetoComissao`; selo de edição 24h; expiração no deploy dos itens de teto/faixa alta da regra antiga.
- `afiliados-regras-teste-escala`: teto = 100% da comissão em USD (gasto BRL convertido pela PTAX); alerta de faixa alta = 50% desse teto sem checkout.
- `afiliados-limiares`: `afiliados.limiteOfertasEmTeste` (5), `afiliados.comissaoAltaUsd` (170), `afiliados.syncAtrasoHoras` (26).
- `afiliados-conta-trafego`: `currencyCode` e `timeZone`; BRL entra no Placar só depois da PTAX.
- `campanha-afiliado`: `googleAdsCampaignId` e estado de entrega/compliance lido do Ads.
- `afiliados-ofertas-unidade`: `nomeCurto` editável na ficha (Radar e Operação).
- `sops-gatilho`: checklist da `rotina:DIARIA`; badges de `rotina:SEMANAL` / `rotina:MENSAL`.

## Impact

- **UI:** Painel, ficha da oferta (`nomeCurto`), `FilaClient`, Configuração (moeda/fuso), `globals.css`.
- **Regras:** `src/lib/afiliados/regras/teste.ts` e testes; reteste passa a usar o teto novo.
- **Ingestão:** rota sob o PathPrefix Traefik de `/api/afiliados/ingestao`; envelope antigo permanece.
- **Câmbio:** cliente PTAX (BCB), tabela de cotação diária, conversão na leitura.
- **Schema + SQL prod:** `prisma/sql/26-afiliados-painel-hoje-adloop.sql` (schema + expiração dos itens da regra antiga).
- **Env/borda:** reusa `AFILIADOS_INGEST_TOKEN`. Sem token novo.
