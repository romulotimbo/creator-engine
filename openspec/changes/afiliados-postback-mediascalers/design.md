## Context

A Katori vende pela MediaScalers/Everflow. O clique leva `sub1=gclid` e `sub2=CTA`. O postback de parceiro já registrado aponta para `https://smartkitchenlab.shop/api/postback` e sobe a conversão ao Google Ads (ação `Compra - Katori (MediaScalers)`). A venda de 20/12/2026 19:03 BRT comprovou esse caminho: payout US$ 75, CTA `cta3`, campanha worldwide.

O Creator Engine decide ROI por `VendaAfiliado`. A ingestão n8n de Ads grava gasto e `conversoes`, não comissão. Por isso o Painel mostrou comissão aprovada `$0.00` depois da primeira venda.

Decisões fechadas na exploração: só MediaScalers; segundo postback na Everflow (não encaminhar a partir da landing); a venda de 20/12 é a cobaia; `sub1` = gclid; `sub2` = CTA; `sub3`/`sub4`/`sub5` livres; atribuição futura por `campaignid` em `sub3`.

## Goals / Non-Goals

**Goals:**
- Segundo postback Everflow → Creator Engine grava `VendaAfiliado`.
- Painel, oferta, campanha, Vendas, ROI e lucro passam a ver a comissão.
- Idempotência por `txid`; sem segundo upload ao Ads.
- Rota M2M sem Authelia, token próprio na query.

**Non-Goals:**
- Alterar o postback ou o serviço da landing.
- Checkout/Event, estorno automático, outras redes.
- Sufixo `campaignid` e mudança do `script.js` (pré-requisito operacional fora deste repo).
- Usar `metrics.conversions` do Ads como fonte de comissão.

## Decisions

### 1. Dois postbacks, não encaminhamento
A Everflow dispara cada postback ativo de forma independente. O da landing continua dono do upload ao Ads. O do Creator Engine só grava o ledger.
**Alternativa descartada:** a landing encaminhar ao CE — o ledger ficaria acoplado ao container da LP.

### 2. GET com `key` na query
A Everflow dispara GET e não manda header customizado. O contrato copia o dialeto da landing (`gclid`, `txid`, `payout`, `currency`, `key`) e acrescenta `cta`, `campaign` e, só no reenvio manual, `data`.
**Alternativa descartada:** header `X-Postback-Token` — a Everflow não o envia.

### 3. Token e Traefik próprios
`AFILIADOS_POSTBACK_TOKEN`, comparado com `timingSafeEqual`. Router Traefik `PathPrefix(/creator-engine/api/afiliados/postback)` sem Authelia, priority 100. Token errado: 403, alinhado à landing.
**Alternativa descartada:** reusar `AFILIADOS_INGEST_TOKEN` — blast radius misturado com o n8n de Ads.

### 4. Postback Specific na oferta Katori
A conta MediaScalers (`JF816B6`) também opera outras ofertas. O segundo postback SHALL ser Conversion + Specific na oferta Katori, não Global.

### 5. Conta e produto fixos neste adapter
O adapter MediaScalers desta change resolve a conta `2543050570` (Katori PinealXT) e o produto Katori vinculado a ela. Sem conta/produto, responde 503/422 e não grava.
**Alternativa descartada:** postback Global multi-oferta — exigiria mapa `{offer_id}` ainda não cadastrado.

### 6. `valorVenda = payout` até haver `sale_amount`
`{sale_amount}` depende de visibilidade na Everflow. O Painel decide por comissão. Enquanto isso, `valorVenda` replica o payout.

### 7. Atribuição por `googleAdsCampaignId`
`Campanha.id` (cuid) não viaja no clique da Katori. Quando `campaign` vier preenchido, casa com `Campanha.googleAdsCampaignId` na conta. Sem valor, a venda entra sem campanha. A venda de 20/12 não tem `sub3`; o reenvio testa o ledger, não a atribuição automática.
**Alternativa descartada:** inferir worldwide porque o Ads já creditou essa campanha — a spec proíbe inferência por data/produto.

### 8. `statusUploadAds=ENVIADA` na criação
A landing já subiu a conversão. Nascer `PENDENTE` faria o CSV offline reenviar a mesma venda.

### 9. Status `APROVADA` no recebimento
O postback de parceiro Everflow dispara na conversão. Estorno não volta por este canal; fica para change própria ou ajuste manual.

### 10. Reenvio da venda de 20/12
Criar o segundo postback não replaya conversão antiga. O teste real é reenviar aquela conversão na Everflow para a URL nova, ou um GET manual com o `txid` real, payout `75` e `data=2026-12-20T22:03:00Z` (19:03 BRT). Sem `data`, a venda cairia no dia do reenvio e o Placar de Ontem continuaria zerado. O Test tool da Everflow gera outra conversão e serve só de fumaça.

## Risks / Trade-offs

- [Authelia na frente da rota] → router Traefik próprio; smoke 403 sem key e 200 com key antes de registrar na Everflow.
- [Everflow desativa postback após falhas > 72 h] → 200 em duplicata e em payout ≤ 0; 400 só em payload ilegível.
- [Venda de 20/12 sem `sub3`] → entra no Placar; ficha da campanha só depois da atribuição manual.
- [`sub3` não ecoar na Everflow] → primeira venda após o sufixo `campaignid` confirma; até lá, atribuição manual.
- [Macro `{payout}` em vez de `{payout_amount}`] → documentar a URL; payout ilegível → 400.
- [Conta/produto Katori ausentes no banco] → 422 explícito, sem venda órfã.

## Migration Plan

1. Deploy do receptor + env `AFILIADOS_POSTBACK_TOKEN` + router Traefik.
2. Smoke: 403 sem key; 200 com payload sintético; duplicata 200.
3. Registrar o segundo postback Specific na Everflow, Inactive até o smoke; depois Active.
4. Reenviar a venda de 20/12; conferir Vendas e Painel; atribuir à worldwide se `campaign` veio vazio.
5. Fora deste deploy: sufixo `campaignid={campaignid}` nas duas campanhas, script → `sub3`, `&campaign={sub3}` na URL — já previsto no passo 3 se o operador quiser deixar o slot pronto.
6. Rollback: desativar o postback na Everflow e reverter o commit; vendas já gravadas permanecem.

## Open Questions

Nenhuma. Recorte e encanamento fechados na exploração de 21/12/2026.
