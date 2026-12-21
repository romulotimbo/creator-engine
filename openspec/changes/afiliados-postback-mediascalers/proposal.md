## Why

A venda real da Katori em 20/12/2026 (comissão US$ 75, campanha worldwide, CTA `cta3`) chegou ao Google Ads pelo postback da landing `smartkitchenlab.shop`, mas o Painel, a oferta, a ficha da campanha e Vendas continuaram em zero. Comissão, ROI e lucro leem só `VendaAfiliado`, e essa tabela ainda não recebe o postback da rede. A ingestão de Ads grava `conversoes`, não a venda.

## What Changes

- Expor um receptor GET no Creator Engine para o segundo postback de parceiro da MediaScalers/Everflow, autenticado por token na query (`key`), distinto dos tokens de ingestão Ads e de conversão offline.
- Liberar essa rota no Traefik sem Authelia, no mesmo padrão M2M de `/api/afiliados/ingestao` e `/api/afiliados/conversoes-offline`.
- Gravar cada postback válido como `VendaAfiliado` (`origem=WEBHOOK`, `status=APROVADA`, `plataformaAfil=MEDIASCALERS`), idempotente por `(plataformaAfil, externalId=txid)`.
- Atribuir a campanha quando `campaign` casar com `Campanha.googleAdsCampaignId` da conta; sem casamento, a venda entra sem campanha e o operador atribui em Vendas. A regra antiga `subid = Campanha.id` permanece para o lançamento manual.
- Marcar `statusUploadAds` de modo que o Creator Engine não reenvie ao Ads uma conversão que a landing já subiu.
- Recalcular rollups e reavaliar regras da campanha depois da gravação, para o Painel refletir comissão, ROI e lucro.
- Documentar o segundo postback na Everflow (Conversion, Specific na oferta Katori) e o roteiro de reenvio da venda de 20/12 como teste. O postback atual da landing não muda.
- Fora desta change: checkout/Event, estorno automático, BuyGoods/ClickBank/Digistore, `{sale_amount}`, sufixo `campaignid` nas campanhas e alteração do `script.js` da landing (pré-requisito operacional da atribuição automática nas vendas futuras).

## Capabilities

### New Capabilities
- `afiliados-postback-mediascalers`: receptor GET do postback MediaScalers/Everflow, autenticação por `key`, idempotência, persistência em `VendaAfiliado`, atribuição por `googleAdsCampaignId` e exclusão do reenvio ao Ads.

### Modified Capabilities
- `vendas-comissoes-afiliados`: o gancho de webhook deixa de ser só campo reservado; venda MediaScalers entra por postback. A atribuição automática passa a aceitar `googleAdsCampaignId` além de `Campanha.id`.
- `afiliados-conversao-offline`: venda MediaScalers gravada pelo postback não entra no CSV de upload offline, porque a conversão já foi ao Ads pelo serviço da landing.

## Impact

- **API:** `GET /api/afiliados/postback/mediascalers`.
- **Borda:** novo router Traefik sem Authelia; env `AFILIADOS_POSTBACK_TOKEN`.
- **Ledger:** `VendaAfiliado`, rollups de campanha/produto, regras da Fila, Painel e telas de Vendas.
- **Operação:** segundo postback Specific na Everflow; reenvio da venda de 20/12; atribuição automática só depois que `sub3` passar a levar o `campaignid`.
- **Docs:** `CLAUDE.md`, `.env.example`, `DEPLOY.md` / compose de produção.
