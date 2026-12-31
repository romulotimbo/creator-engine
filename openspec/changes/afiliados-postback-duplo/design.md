## Context

Cada LP de afiliado na VPS tem um container `*-postback` (FastAPI) que recebe o GET da rede, grava o `txid` em SQLite e sobe a conversão ao Google Ads pela Data Manager API. O Creator Engine decide ROI só com `VendaAfiliado`. A change `afiliados-postback-mediascalers` cobriu a Katori com um segundo postback Everflow e produto/conta fixos; a landing não foi alterada. A Melara vendeu duas vezes (US$ 54 em 30 e 31/12/2026) e o ledger ficou vazio.

O parque atual de postbacks inclui pelo menos: `smartkitchenlab`, `melara`, `myoglow`, `nutracheck`, `calmindex`, `corevalin`, `duskindex`, `humehealth`, `lensindex`, `metaindex`, `orivelle`, `ryoko`. `orionsleep` e `reliefindex` ainda não têm container de postback. As imagens são cópias por LP, não um serviço único. A conta Ads `2543050570` já mistura Katori, Melara e Pineal XT; `bodytoneguide.shop` serve Melara e MyoGlow. Slug do produto é a chave estável.

Stakeholders: operação de afiliados (ledger e ROI) e o parque de LPs na VPS (fora deste repositório, em `/srv/data/lp-*`).

## Goals / Non-Goals

**Goals:**
- Postback de landing com função dupla: Ads + ledger do Creator Engine.
- Receptor genérico por `ProdutoAfiliado.slug`, sem código novo por campanha ou por oferta.
- Comissão da oferta visível mesmo quando a venda ainda não tem `campanhaId`.
- Ajustar os postbacks existentes, backfill das vendas reais, documentar o contrato para produto novo.
- Falha do CE não derruba o 200 da rede; retry recupera o ledger.

**Non-Goals:**
- Checkout/Event postback, estorno automático, `{sale_amount}`.
- Sufixo `campaignid={campaignid}` na conta Ads e mudança do `script.js` (melhoram atribuição; não bloqueiam o ledger).
- Unificar as imagens `*-postback` num único container.
- Usar conversões do Ads como comissão.
- Desligar o receptor `/mediascalers` nesta change.

## Decisions

### 1. Landing encaminha; a rede não ganha um segundo postback por oferta
A rede continua disparando só a URL da landing. A landing, depois de validar payout > 0, sobe ao Ads e chama o CE. Oferta futura copia o contrato; campanha futura não mexe em nada.
**Alternativa descartada:** segundo postback na rede por oferta — foi o recorte da Katori e não escala. **Alternativa descartada:** coletor lendo SQLite das LPs — schema já divergiu (`calmindex`) e atrasa o ledger.

### 2. Receptor genérico `GET /api/afiliados/postback`
Query: `produto`, `txid`, `payout`, `currency`, `gclid`, `idtype`, `cta`, `campaign`, `data`, `key`. Token = `AFILIADOS_POSTBACK_TOKEN` (já existe; Traefik já libera o prefixo `/postback`). `/mediascalers` permanece para a Everflow da Katori.
**Alternativa descartada:** uma rota por rede (`/smartadv`, `/clickbank`) — recria o problema de implementação por oferta/rede.

### 3. Produto pelo slug, nunca pela conta Ads nem pelo domínio
A landing conhece o produto e manda `CREATOR_ENGINE_PRODUTO_SLUG`. Conta da venda: campanha casada, senão vínculo GOOGLE ativo do produto.
**Alternativa descartada:** mapa `offer_id` da rede — exigiria cadastro extra por oferta e não cobre ClickBank/BuyGoods.

### 4. CE fora do ar não falha a rede
A landing responde à rede com o mesmo critério de hoje (Ads/validação). Encaminhamento ao CE é best-effort com persistência de pendência e retry. Duplicata no SQLite da LP ainda tenta o CE.
**Alternativa descartada:** falhar o postback da rede se o CE cair — a Everflow desativa postback após falhas prolongadas e o Ads deixaria de receber conversão.

### 5. Totais da oferta leem venda do produto
Lista e cápsula hoje somam só `Campanha.receitaConfirmadaAcumulada`. Sem `campaignid` no clique atual da Melara, a venda entraria no Placar e a ficha continuaria zerada. A oferta passa a somar vendas aprovadas do `produtoId`. Campanha e regras da Fila seguem no grão atribuído.
**Alternativa descartada:** inferir a única campanha no ar — quebra na segunda campanha e a spec atual proíbe inferência.

### 6. `statusUploadAds=ENVIADA`
A landing continua dona do upload. O CSV offline não reenvia. Vale para qualquer rede cujo postback de LP já subiu ao Ads, inclusive SmartADV/Melara.

### 7. Documentação obrigatória no lançamento
`docs/postback-duplo-landing.md` + `CLAUDE.md`: URL da rede → landing; env da landing; smoke; produto novo não ganha rota no CE. O guia é o artefato que o próximo lançamento segue.

### 8. Backfill a partir do SQLite, pulando teste
Importar conversões reais com `data=uploaded_at`. Melara: dois `txid` de US$ 54. Testes (`setup-test-1`, diagnósticos, payout 1 de smoke) ficam de fora. Katori 20/12: reconciliar o `externalId` de smoke com o `txid` real da landing, sem segunda linha de US$ 75.

## Risks / Trade-offs

- [Doze cópias de `app.py` divergem] → checklist por container; extrair o encaminhamento num bloco único copiado; não unificar imagens nesta change.
- [CE lento segura o worker da landing] → timeout curto no GET ao CE; retry assíncrono; resposta à rede não espera retry.
- [Token do CE no query string da landing] → mesmo padrão já usado; não logar a URL completa com `key`.
- [Venda sem `campaign` não alimenta regra da Fila] → totais da oferta e Placar já veem a comissão; atribuição manual ou `campaignid` futuro fecham o ROI da campanha.
- [Backfill Katori duplicar US$ 75] → reconciliar pelo fato (produto + dia + payout), não só pelo `txid`.
- [LP sem container de postback] → fora do ajuste dos existentes; o guia impede lançar produto novo sem postback duplo.

## Migration Plan

1. Deploy do receptor genérico no Creator Engine (Traefik já cobre o prefixo).
2. Smoke: 403 sem key; 422 slug inexistente; 200 payout 0; 200 venda sintética; duplicata 200.
3. Atualizar cada `*-postback` existente com env + encaminhamento + retry; rebuild/restart.
4. Backfill SQLite → ledger; conferir Placar, lista e cápsula da Melara (US$ 108 se as duas vendas entrarem).
5. Rollback: desligar o encaminhamento nas landings (env vazia = só Ads); receptor CE pode ficar; vendas já gravadas permanecem.

## Open Questions

Nenhuma bloqueante. `campaignid` no clique fica como melhoria operacional posterior, fora desta change.
