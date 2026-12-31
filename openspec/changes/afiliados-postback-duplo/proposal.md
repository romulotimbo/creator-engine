## Why

As comissões da Melara Air Pillow (duas vendas reais de US$ 54 em 30 e 31/12/2026) chegaram ao Google Ads pelo postback da landing e não aparecem no Placar nem nos números da oferta. Comissão, ROI e lucro leem só `VendaAfiliado`; o container `*-postback` de cada LP sobe a conversão ao Ads e não avisa o Creator Engine. O único ledger automático hoje é o segundo postback MediaScalers, hardcoded na Katori — cada oferta nova repetiria o mesmo furo.

## What Changes

- Cada postback de landing passa a ter função dupla: continuar dono do upload ao Google Ads e, em seguida, encaminhar a mesma venda ao Creator Engine.
- Expor um receptor GET genérico no Creator Engine para esse encaminhamento, autenticado pelo mesmo `AFILIADOS_POSTBACK_TOKEN` na query, resolvendo o produto pelo `slug` — sem conta Ads fixa e sem adapter por campanha.
- Gravar a venda como `VendaAfiliado` (`origem=WEBHOOK`, `status=APROVADA`, `plataformaAfil` do produto, `statusUploadAds=ENVIADA`), idempotente por `(plataformaAfil, externalId=txid)`.
- Atribuir a campanha quando o encaminhamento trouxer `campaign` igual a `Campanha.googleAdsCampaignId`; sem casamento, a venda entra no produto e o operador atribui depois. Campanha nova na mesma oferta não exige código novo.
- Totais de comissão da oferta (lista, cápsula, ROI) passam a somar vendas `APROVADA` do produto, inclusive as ainda sem `campanhaId`. Rollup e regras da campanha continuam no grão da campanha atribuída.
- Ajustar os postbacks de landing já em produção para o envio duplo e fazer o backfill das vendas reais que só existem no SQLite da LP (Melara; reconciliar a Katori de 20/12 se o `txid` divergir).
- Documentar o contrato do postback duplo em `CLAUDE.md` e num guia de lançamento de produto, para toda LP nova nascer com as duas pontas.
- O receptor `/api/afiliados/postback/mediascalers` permanece como fallback da Katori; a idempotência impede venda duplicada quando a landing e a Everflow mandam o mesmo `txid`.
- Fora desta change: checkout/Event, estorno automático, sufixo `campaignid={campaignid}` no nível da conta Ads, mudança do `script.js` das LPs, e usar `metrics.conversions` do Ads como comissão.

## Capabilities

### New Capabilities
- `afiliados-postback-duplo`: função dupla do postback de landing (Ads + Creator Engine), receptor genérico por `slug` do produto, idempotência, falha do CE sem derrubar o 200 da rede, backfill e contrato obrigatório para produto novo.

### Modified Capabilities
- `vendas-comissoes-afiliados`: venda de qualquer rede com postback de landing entra por webhook genérico; atribuição por `googleAdsCampaignId` deixa de ser exclusiva da conta Katori.
- `afiliados-postback-mediascalers`: o receptor Specific da Katori continua válido; a landing da Katori também passa a gravar o ledger, com a mesma chave de idempotência.
- `afiliados-conversao-offline`: venda gravada pelo postback duplo nasce `ENVIADA` e não entra no CSV, porque a landing já subiu a conversão ao Ads.
- `afiliados-ofertas-unidade`: comissão aprovada e ROI da oferta somam `VendaAfiliado` do produto, não só o rollup das campanhas atribuídas.
- `afiliados-painel`: o ROI das ofertas ativas já lê `VendaAfiliado` por produto; a spec passa a exigir que venda encaminhada pela landing entre nesse retorno no dia da venda.

## Impact

- **API:** `GET /api/afiliados/postback` (genérico); `/mediascalers` permanece.
- **Borda:** o router Traefik `PathPrefix(/creator-engine/api/afiliados/postback)` já existe; env `AFILIADOS_POSTBACK_TOKEN` reutilizado.
- **Ledger:** `VendaAfiliado`, rollups, regras da Fila, Placar, lista/cápsula de ofertas, aba Vendas.
- **VPS / LPs:** cada `/srv/data/lp-*/ *-postback` (hoje ~12 cópias de `app.py`) ganha o encaminhamento e as env `CREATOR_ENGINE_POSTBACK_URL`, `CREATOR_ENGINE_POSTBACK_TOKEN`, `CREATOR_ENGINE_PRODUTO_SLUG`.
- **Docs:** `CLAUDE.md`, `DEPLOY.md`, `docs/VPS-ROMULOHUB.md`, guia de postback duplo para produto novo.
- **Operação:** backfill Melara; smoke por LP; produto futuro só configura slug + token no postback da landing, sem rota nova no CE.
