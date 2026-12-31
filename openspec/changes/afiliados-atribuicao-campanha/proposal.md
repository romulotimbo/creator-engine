## Why

As duas vendas da Melara (US$ 54 em 30 e 31/12/2026) já entram no ledger e nos totais da oferta, mas nascem com `campanhaId` nulo. O receptor só atribui quando o encaminhamento traz `campaign` igual ao `googleAdsCampaignId`; a SmartAdv não devolve o `sub3`, o `*-postback` da landing não lê esse campo e o SQLite da LP não o guarda. Sem campanha, a ficha da campanha fica com comissão US$ 0 e ROI −100%, e as regras da Fila decidem nesse grão. A aba Vendas da oferta mostra o selo “sem campanha” e não permite vincular.

## What Changes

- Fechar o caminho do campaign id: o `script.js` da LP grava `sub3` a partir de `gad_campaignid` (e de `campaignid` se vier); a URL de postback da rede ecoa `{sub3}`; o `*-postback` lê, persiste e encaminha `campaign` ao Creator Engine.
- Ajustar os postbacks e scripts das LPs já no ar, e documentar o contrato para produto novo. Campanha nova na mesma oferta continua sem código novo no Creator Engine.
- No receptor genérico e no fallback `/mediascalers`, reenvio do mesmo `txid` continua sem criar segunda venda; se a venda existente ainda estiver sem `campanhaId` e o reenvio trouxer `campaign` que case, o sistema SHALL atribuir e recalcular rollup/regras.
- Na aba Vendas de `/afiliados/ofertas/[id]?aba=vendas`, cada linha sem campanha ganha o seletor de vínculo já usado na tela de vendas da conta, limitado às campanhas daquela oferta. Atribuir recalcula o rollup da campanha e atualiza os números da cápsula.
- As duas vendas atuais da Melara permanecem para atribuição manual nessa aba (o SQLite histórico não tem campaign id). O sistema NÃO infere a campanha por existir uma única campanha no ar.
- Fora desta change: unificar as imagens `*-postback`; sufixo obrigatório `campaignid={campaignid}` na conta Ads (o Google já envia `gad_campaignid`); checkout/Event; estorno automático.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `afiliados-postback-duplo`: a landing passa a encaminhar `campaign` quando o clique e a rede o devolverem; duplicata com `campaign` atribui venda ainda sem campanha.
- `vendas-comissoes-afiliados`: atribuição automática por `googleAdsCampaignId` também no reenvio; atribuição manual continua disponível e passa a existir na ficha da oferta.
- `afiliados-ofertas-unidade`: a aba Vendas da cápsula permite vincular linha sem campanha a uma campanha da mesma oferta.
- `afiliados-postback-mediascalers`: reenvio com `campaign` atribui venda MediaScalers ainda sem `campanhaId`, sem duplicar a linha.

## Impact

- **API:** `GET /api/afiliados/postback` e `GET /api/afiliados/postback/mediascalers` (idempotência com atribuição tardia); `PUT /api/vendas-afiliados/[id]` já aceita `campanhaId`.
- **UI:** aba Vendas da cápsula da oferta; números da campanha e da Fila depois do vínculo.
- **VPS / LPs:** `script.js`, URL de postback na rede, `app.py`/`ce_forward.py` e SQLite de cada `*-postback` em `/srv/data/lp-*`.
- **Docs:** `docs/postback-duplo-landing.md`, `CLAUDE.md`.
- **Operação:** atualizar postbacks nas redes (SmartAdv, ClickBank, BuyGoods, MediaScalers etc.) para ecoar `{sub3}`; vincular as duas vendas Melara na aba Vendas.
