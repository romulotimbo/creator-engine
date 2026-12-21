## 1. Token, borda e ambiente

- [x] 1.1 Adicionar `AFILIADOS_POSTBACK_TOKEN` em `.env.example`, `docker-compose.prod.yml` e no `.env` de dev, distinto de `AFILIADOS_INGEST_TOKEN` e `AFILIADOS_OFFLINE_TOKEN`
- [x] 1.2 Helper de auth por query `key`: 503 se a env não estiver definida; 403 se ausente ou diferente (`timingSafeEqual`); reusar o comparador de `src/lib/publicacao.ts` sem aceitar header
- [x] 1.3 Router Traefik `creator-engine-afiliados-postback`: `PathPrefix(/creator-engine/api/afiliados/postback)`, sem Authelia, `priority=100`, no mesmo bloco dos routers de ingestão e offline

## 2. Receptor e persistência

- [x] 2.1 Módulo `src/lib/afiliados/postback-mediascalers.ts`: parse dos query params `gclid`, `txid`, `payout`, `currency`, `cta`, `campaign`, `data`, `key`; placeholder com `{` ou gclid `null`/`none`/`undefined` tratado como ausente; `currency` default `USD`
- [x] 2.2 Validação: `txid` vazio ou com `{` → 400; `payout` ilegível → 400; `payout` ≤ 0 → 200 sem gravar; `data` ISO-8601 inválida → 400
- [x] 2.3 Resolver conta `ContaTrafego.googleAdsCustomerId=2543050570` e o produto Katori vinculado a ela; conta ou produto ausente → 422 sem venda órfã
- [x] 2.4 Criar `VendaAfiliado` com `origem=WEBHOOK`, `status=APROVADA`, `plataformaAfil=MEDIASCALERS`, `externalId`/`orderId`=`txid`, `valorComissao`=`valorVenda`=`payout`, `tipoIdentificador=GCLID` quando houver gclid, `statusUploadAds=ENVIADA`, `observacoes` com `cta`, `data` = param `data` ou instante do recebimento
- [x] 2.5 Idempotência: unique `(plataformaAfil, externalId)` já existe; reenvio do mesmo `txid` responde 200 e não cria segunda venda
- [x] 2.6 Rota `GET /api/afiliados/postback/mediascalers` chamando o módulo; sem sessão NextAuth; corpo de resposta curto para a Everflow

## 3. Atribuição, rollup e CSV offline

- [x] 3.1 Estender a atribuição do postback: `campaign` preenchido casa `Campanha.googleAdsCampaignId` na conta Katori; vazio, placeholder ou sem casamento deixa `campanhaId` nulo; não inferir por produto, data ou gclid
- [x] 3.2 Manter `resolveCampanhaId` por `Campanha.id` no lançamento manual; o postback não usa gclid como subid
- [x] 3.3 Depois de gravar com `campanhaId`, chamar `recomputeCampanhaRollups`, `recomputeProdutoRollups` e `avaliarRegrasCampanha`; venda sem campanha ainda entra no Painel pela `VendaAfiliado`
- [x] 3.4 Confirmar que o CSV de conversões offline ignora a venda nascida `ENVIADA`; não chamar a Google Ads API neste fluxo

## 4. Testes

- [x] 4.1 Testes do receptor: 403 sem/errada `key`; 503 sem env; 400 com `txid={transaction_id}`; 200 com `payout=0` sem gravar; 200 no postback válido
- [x] 4.2 Testes de persistência: campos WEBHOOK/APROVADA/MEDIASCALERS/ENVIADA; duplicata 200; `data` opcional prevalece; placeholder de gclid não rejeita
- [x] 4.3 Testes de atribuição: `campaign` = `googleAdsCampaignId` da worldwide preenche `campanhaId` e dispara rollup; sem `campaign` fica nulo; lançamento manual continua casando `Campanha.id`
- [x] 4.4 Teste do CSV offline: venda MediaScalers do postback não aparece
- [x] 4.5 `npm test` e `npx tsc --noEmit`

## 5. Documentação e operação

- [x] 5.1 Atualizar `CLAUDE.md`, `DEPLOY.md` e `docs/VPS-ROMULOHUB.md`: rota GET, token na query, router Traefik, URL do segundo postback com `{payout_amount}` (não `{payout}`), Specific na oferta Katori
- [x] 5.2 Smoke local: 403 sem key; 200 com payload sintético; duplicata 200
- [ ] 5.3 Depois do deploy: registrar o segundo postback Conversion + Specific na Everflow, Inactive até o smoke público; depois Active. O postback da landing não muda
- [ ] 5.4 Reenviar a venda de 20/12/2026 (`txid` real, payout `75`, `data=2026-12-20T22:03:00Z`) ou GET manual equivalente; conferir Vendas e Placar; atribuir à worldwide se `campaign` veio vazio
- [x] 5.5 Fora deste deploy, deixar anotado o pré-requisito de atribuição automática: sufixo `campaignid={campaignid}`, script → `sub3`, `&campaign={sub3}` na URL do postback
