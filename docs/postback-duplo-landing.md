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
- Idempotência: `(plataformaAfil do produto, txid)`. Reenvio do mesmo `txid` responde 200 sem segunda venda. Se a venda existente ainda estiver sem `campanhaId` e o reenvio trouxer `campaign` casável, o receptor atribui, recalcula rollup e reavalia regras. Atribuição já gravada **não** é sobrescrita.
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
- Persistir `campaign` no SQLite da LP (`uploaded` e `ce_pending`) e reenviá-lo no retry.
- Responder à rede com o mesmo critério de hoje; o encaminhamento é best-effort.

## Campaign id (clique → rede → landing → CE)

O Google Ads já acrescenta `gad_campaignid` na URL final. O cano fecha assim:

1. O `script.js` da LP grava o id no clique (`gad_campaignid` e, se vier, `campaignid`) e envia à rede no parâmetro `sub3` da URL da oferta.
2. A URL de postback cadastrada **na rede** ecoa esse valor (`{sub3}` ou macro equivalente). A URL da landing **não** muda.
3. O `*-postback` lê `campaign` ou `sub3`, trata placeholder / vazio / valor com `{` como ausente, persiste junto do `txid` e encaminha ao CE no query param `campaign`.
4. Ausência de campaign id **não** impede o upload ao Ads nem a gravação da comissão. A venda fica com selo “sem campanha” até atribuição manual na aba Vendas da oferta.

Campanha nova na mesma oferta continua sem código novo no Creator Engine.

## Smoke antes de ativar o postback na rede

1. GET no CE sem `key` → 403.
2. Encaminhamento com `payout=0` → 200 e nenhuma `VendaAfiliado`.
3. Venda sintética de teste → 200 e uma linha no ledger (depois apagar ou marcar como teste; **não** entra no backfill).
4. Reenvio do mesmo `txid` → 200 sem segunda venda.
5. Encaminhamento com `campaign` igual ao `googleAdsCampaignId` da campanha → a venda nasce (ou, no reenvio, passa a ficar) atribuída.
6. Simular CE fora do ar → a landing ainda responde 200 à rede e guarda pendência, inclusive o `campaign`.

## Inventário das LPs atuais (VPS)

| Pasta | Container | Slug CE | Clique grava campaign | Slot na rede | Postback lê campaign |
|---|---|---|---|---|---|
| `lp-smartkitchenlab` | `smartkitchenlab-postback` | `katori-pure-titanium-cutting-board-ctc-59-00-accepts-paypal-including-checkout-event-tracking` | `sub3` | Everflow `{sub3}` | `campaign`/`sub3` |
| `lp-melara` | `melara-postback` | `melara-air-pillow` | `sub3` | SmartAdv `{sub3}` | `campaign`/`sub3` |
| `lp-myoglow` | `myoglow-postback` | `myoglow` | `sub3` | `{sub3}` | `campaign`/`sub3` |
| `lp-nutracheck` | `nutracheck-postback` | `advanced-amino-formula-60-revshare-high-aov-and-epcs` | ClickBank `campaign` | `{campaign}` | `campaign` |
| `lp-calmindex` | `calmindex-postback` | `pulsetto-lite` (SQLite usa `receipt`, não `txid`) | token `/api/click` | ClickBank não ecoa campaign; lookup pelo `tid` | SQLite `clicks.campaign` |
| `lp-corevalin` | `corevalin-postback` | `corevalin` | `sub4` (sub3 = click id) | `{sub4}` | `campaign`/`sub4` |
| `lp-duskindex` | `duskindex-postback` | `pineal-xt` | BuyGoods `subid3` | `{SUBID3}` | `campaign`/`subid3` |
| `lp-humehealth` | `humehealth-postback` | `band_*` → `hume-health-wrist-band`; `pod_*` ainda sem produto no CE | `sub3` | `{sub3}` | `campaign`/`sub3` |
| `lp-lensindex` | `lensindex-postback` | `retinaclear` | BuyGoods `subid3` | `{SUBID3}` | `campaign`/`subid3` |
| `lp-metaindex` | `metaindex-postback` | `new-hume-care-glp-1-loose-weight-keep-muscle` | `sub3` | `{sub3}` | `campaign`/`sub3` |
| `lp-orivelle` | `orivelle-postback` | `orivelle-fungus-pen` | `sub4` (sub3 = click id) | `{sub4}` | `campaign`/`sub4` |
| `lp-ryoko` | `ryoko-postback` | `ryoko-pro-wifi-router-adv` | `sub3` | `{sub3}` | `campaign`/`sub3` |

`lp-orionsleep` não tem postback. `lp-reliefindex` tem pasta `postback`, mas o container não estava no ar.

## Checklist de lançamento

- [ ] Produto criado no Creator Engine com `slug` estável.
- [ ] Landing e container `*-postback` no ar; URL da rede aponta só para a landing.
- [ ] Env `CREATOR_ENGINE_POSTBACK_URL`, `CREATOR_ENGINE_POSTBACK_TOKEN`, `CREATOR_ENGINE_PRODUTO_SLUG` preenchidas.
- [ ] `script.js` grava `sub3` a partir de `gad_campaignid` / `campaignid`.
- [ ] URL de postback da rede ecoa `{sub3}` (ou macro equivalente).
- [ ] `*-postback` lê, persiste e encaminha `campaign`; retry reenvia o mesmo valor.
- [ ] Encaminhamento + retry no `app.py` da LP.
- [ ] Smoke acima.
- [ ] Só então ativar o postback na rede.

Produto novo **não** ganha rota nova no Creator Engine.

Venda histórica sem campaign id no SQLite continua para vínculo manual na aba Vendas da oferta. O sistema **não** infere a campanha por existir uma única campanha no ar.
