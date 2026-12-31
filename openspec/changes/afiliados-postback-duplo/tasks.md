## 1. Receptor genérico no Creator Engine

- [x] 1.1 Módulo `src/lib/afiliados/postback-generico.ts`: parse de `produto`, `txid`, `payout`, `currency`, `gclid`, `idtype`, `cta`, `campaign`, `data`, `key`; placeholders tratados como ausentes; `currency` default `USD`
- [x] 1.2 Auth por query `key` com `AFILIADOS_POSTBACK_TOKEN` (reusar o comparador já usado em `/mediascalers`); 503 sem env; 403 sem/errada key
- [x] 1.3 Validação: `txid` vazio ou com `{` → 400; `payout` ilegível → 400; `payout` ≤ 0 → 200 sem gravar; `data` ISO inválida → 400; `produto` ausente ou slug inexistente → 422
- [x] 1.4 Resolver produto pelo slug; `plataformaAfil` da venda = a do produto; conta = campanha casada por `campaign`, senão vínculo GOOGLE ativo; nunca resolver produto por `googleAdsCustomerId` nem domínio
- [x] 1.5 Criar `VendaAfiliado` `WEBHOOK`/`APROVADA`/`ENVIADA` com `externalId`/`orderId`=`txid`, comissão=payout, click id quando houver; idempotência `(plataformaAfil, externalId)` → 200
- [x] 1.6 Atribuir `campanhaId` só quando `campaign` casar `googleAdsCampaignId` de campanha do mesmo produto; sem inferência; com campanha, recalcular rollups e reavaliar regras
- [x] 1.7 Rota `GET /api/afiliados/postback` sem sessão NextAuth; manter `/mediascalers` intacto

## 2. Totais da oferta

- [x] 2.1 Lista `/afiliados/ofertas` e cápsula: comissão aprovada e ROI da oferta somam vendas `APROVADA` do `produtoId`, inclusive sem `campanhaId`; gasto continua nos rollups de campanha
- [x] 2.2 Números da campanha aberta continuam só com vendas atribuídas a ela
- [x] 2.3 Painel: ofertas ativas e Placar passam a incluir a venda encaminhada (já leem `VendaAfiliado`; cobrir com teste)

## 3. Testes do Creator Engine

- [x] 3.1 Receptor: 403/503/400/422; payout 0; slug Melara grava `SMARTADV`; conta compartilhada não cai na Katori; duplicata 200
- [x] 3.2 Atribuição: `campaign` casa campanha do produto; sem `campaign` fica nulo e a oferta mesmo assim soma a comissão
- [x] 3.3 CSV offline ignora venda nascida `ENVIADA` pelo receptor genérico
- [x] 3.4 `/mediascalers` continua gravando; mesmo `txid` da landing não duplica
- [x] 3.5 `npm test` e `npx tsc --noEmit`

## 4. Contrato da landing (referência)

- [x] 4.1 Documentar o bloco de encaminhamento: env `CREATOR_ENGINE_POSTBACK_URL`, `CREATOR_ENGINE_POSTBACK_TOKEN`, `CREATOR_ENGINE_PRODUTO_SLUG`; timeout curto; não logar `key`; pendência + retry; duplicata Ads ainda tenta o CE; falha do CE não muda o HTTP da rede
- [x] 4.2 Encaminhar `campaign` quando a landing já o receber; não exigir `campaignid` para gravar o ledger

## 5. Ajustar postbacks existentes na VPS

- [x] 5.1 Inventariar `/srv/data/lp-*` com container `*-postback` (smartkitchenlab, melara, myoglow, nutracheck, calmindex, corevalin, duskindex, humehealth, lensindex, metaindex, orivelle, ryoko) e o slug CE de cada um
- [x] 5.2 Aplicar o envio duplo em cada postback existente (código + env + rebuild/restart); `calmindex` adaptar ao schema SQLite próprio
- [x] 5.3 Smoke por LP já no ar: payout 0 não grava; venda sintética de teste não entra no backfill; falha simulada do CE não muda 200 da landing

## 6. Backfill e conferência

- [x] 6.1 Importar conversões reais do SQLite de cada LP com `data=uploaded_at`; pular setup/diagnóstico/smoke
- [ ] 6.2 Melara: as duas vendas de US$ 54 entram no ledger; Placar do mês, lista e cápsula mostram a comissão
- [x] 6.3 Katori 20/12: reconciliar `externalId` de smoke com o `txid` real da landing sem segunda linha de US$ 75
- [ ] 6.4 Venda sem `campanhaId` aparece na aba Vendas da oferta com selo sem campanha

## 7. Documentação para produto novo

- [x] 7.1 Escrever `docs/postback-duplo-landing.md`: função dupla, URL da rede só na landing, env, smoke, slug do produto, checklist de lançamento
- [x] 7.2 Atualizar `CLAUDE.md`, `DEPLOY.md` e `docs/VPS-ROMULOHUB.md` com o receptor genérico, o fallback `/mediascalers` e a regra de que produto novo nasce com postback duplo
- [x] 7.3 Anotar o pré-requisito operacional futuro de atribuição automática: sufixo `campaignid={campaignid}` e eco em `campaign` no encaminhamento
