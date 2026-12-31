# Postback duplo da landing (Ads + Creator Engine)

Contrato obrigatório ao criar produto/LP nova. A rede continua disparando **só** a URL da landing. A landing sobe a conversão ao Google Ads e encaminha a mesma venda ao Creator Engine. Campanha nova na mesma oferta **não** exige código novo no Creator Engine nem rota nova.

## Função dupla

Ao receber uma conversão válida com payout positivo, o serviço `*-postback` da landing:

1. Continua dono do upload ao Google Ads (Data Manager), como já faz.
2. Encaminha a mesma venda para `GET /api/afiliados/postback` no Creator Engine.

A URL da rede **não** muda. Não cadastrar um segundo postback na rede por oferta.

Falha do Creator Engine **não** altera o HTTP que a landing devolve à rede. Falha do upload ao Ads **não** impede o encaminhamento ao ledger.

## Receptor no Creator Engine

```
GET https://romulohub.cloud/creator-engine/api/afiliados/postback
  ?produto=<slug>
  &txid=...
  &payout=...
  &currency=USD
  &gclid=...
  &idtype=gclid
  &cta=...
  &campaign=...
  &data=...
  &key=<AFILIADOS_POSTBACK_TOKEN>
```

- `produto` = `ProdutoAfiliado.slug` (nunca `googleAdsCustomerId`, nunca o domínio da LP).
- Auth: query `key` = `AFILIADOS_POSTBACK_TOKEN`. 503 se a env faltar; 403 se a key faltar ou não conferir.
- `payout` ≤ 0 → 200 sem gravar.
- Idempotência: `(plataformaAfil do produto, txid)`.
- `campaign` casa `Campanha.googleAdsCampaignId` de uma campanha **do mesmo produto**. Sem casamento, a venda entra com `produtoId` e `campanhaId` nulo. O ledger **não** exige `campaignid`.
- A venda nasce `WEBHOOK` / `APROVADA` / `ENVIADA`. O CSV offline não reenvia.

O receptor `/api/afiliados/postback/mediascalers` permanece como fallback da Katori. Se a landing e a Everflow mandarem o mesmo `txid`, a idempotência impede segunda venda.

## Env da landing

| Variável | Uso |
|---|---|
| `CREATOR_ENGINE_POSTBACK_URL` | `https://romulohub.cloud/creator-engine/api/afiliados/postback` |
| `CREATOR_ENGINE_POSTBACK_TOKEN` | mesmo valor de `AFILIADOS_POSTBACK_TOKEN` |
| `CREATOR_ENGINE_PRODUTO_SLUG` | slug do produto no Creator Engine |

Env vazia = só Ads (rollback do encaminhamento).

## Bloco de encaminhamento

Referência copiável: `docs/landing-ce-forward.py`. Copiar este comportamento em cada `*-postback` (as imagens continuam uma por LP):

- Timeout curto no GET ao CE (ordem de 3–5 s).
- Não logar a URL completa nem o query param `key`.
- Persistir pendência do `txid` no SQLite da LP e retentar.
- Duplicata no Ads (txid já no SQLite) **ainda tenta** o ledger, para recuperar falha anterior do CE.
- Encaminhar `campaign` quando a landing já o receber. Não exigir `campaignid` para gravar a comissão.
- Responder à rede com o mesmo critério de hoje; o encaminhamento é best-effort.

## Smoke antes de ativar o postback na rede

1. GET no CE sem `key` → 403.
2. Encaminhamento com `payout=0` → 200 e nenhuma `VendaAfiliado`.
3. Venda sintética de teste → 200 e uma linha no ledger (depois apagar ou marcar como teste; **não** entra no backfill).
4. Reenvio do mesmo `txid` → 200 sem segunda venda.
5. Simular CE fora do ar → a landing ainda responde 200 à rede e guarda pendência.

## Inventário das LPs atuais (VPS)

| Pasta | Container | Slug CE |
|---|---|---|
| `lp-smartkitchenlab` | `smartkitchenlab-postback` | `katori-pure-titanium-cutting-board-ctc-59-00-accepts-paypal-including-checkout-event-tracking` |
| `lp-melara` | `melara-postback` | `melara-air-pillow` |
| `lp-myoglow` | `myoglow-postback` | `myoglow` |
| `lp-nutracheck` | `nutracheck-postback` | `advanced-amino-formula-60-revshare-high-aov-and-epcs` |
| `lp-calmindex` | `calmindex-postback` | `pulsetto-lite` (SQLite usa `receipt`, não `txid`) |
| `lp-corevalin` | `corevalin-postback` | `corevalin` |
| `lp-duskindex` | `duskindex-postback` | `pineal-xt` |
| `lp-humehealth` | `humehealth-postback` | `band_*` → `hume-health-wrist-band`; `pod_*` ainda sem produto no CE |
| `lp-lensindex` | `lensindex-postback` | `retinaclear` |
| `lp-metaindex` | `metaindex-postback` | `new-hume-care-glp-1-loose-weight-keep-muscle` |
| `lp-orivelle` | `orivelle-postback` | `orivelle-fungus-pen` |
| `lp-ryoko` | `ryoko-postback` | `ryoko-pro-wifi-router-adv` |

`lp-orionsleep` não tem postback. `lp-reliefindex` tem pasta `postback`, mas o container não estava no ar.

## Checklist de lançamento

- [ ] Produto criado no Creator Engine com `slug` estável.
- [ ] Landing e container `*-postback` no ar; URL da rede aponta só para a landing.
- [ ] Env `CREATOR_ENGINE_POSTBACK_URL`, `CREATOR_ENGINE_POSTBACK_TOKEN`, `CREATOR_ENGINE_PRODUTO_SLUG` preenchidas.
- [ ] Encaminhamento + retry no `app.py` da LP.
- [ ] Smoke acima.
- [ ] Só então ativar o postback na rede.

Produto novo **não** ganha rota nova no Creator Engine.

## Atribuição automática (melhoria posterior)

O ledger grava a comissão sem `campaignid`. Para a venda nascer já atribuída à campanha:

1. Sufixo `campaignid={campaignid}` nas campanhas Google Ads.
2. O `script.js` da LP grava o id no clique.
3. A landing ecoa esse valor em `campaign` no encaminhamento ao CE.

Até lá a atribuição é manual na aba Vendas (selo “sem campanha”).
