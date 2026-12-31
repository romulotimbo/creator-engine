## Context

O postback duplo já grava `VendaAfiliado` pelo slug do produto. A atribuição automática só ocorre quando o GET traz `campaign` = `Campanha.googleAdsCampaignId`. Nas duas vendas da Melara isso não aconteceu: o `script.js` já copia `gad_campaignid` para `sub3` no clique, mas a URL de postback da SmartAdv devolve só `sub1`/`sub2`/`sub4`; o `app.py` da landing não declara `campaign`/`sub3`; o SQLite `uploaded` guarda `txid`, `gclid`, `payout`, `currency`, `uploaded_at`. O backfill leu esse SQLite e gravou `campanhaId` nulo.

O mesmo recorte vale para as outras LPs: o encaminhamento ao CE já aceita `campaign`, porém as chamadas `_ce_forward(...)` passam só o click id. A Katori está atribuída porque o postback Specific da Everflow já manda `campaign={sub3}`.

A tela `/afiliados/{slug}/vendas` já vincula venda órfã via `PUT /api/vendas-afiliados/[id]` com `{ campanhaId }`. A Melara está na conta `katori-pinealxt`, então esse vínculo não aparece na cápsula. A aba `?aba=vendas` só renderiza o selo.

Stakeholders: operação de afiliados e o parque `/srv/data/lp-*` na VPS.

## Goals / Non-Goals

**Goals:**
- Venda nova nasce atribuída quando o campaign id sobrevive ao clique → rede → landing → CE.
- Reenvio com `campaign` atribui venda ainda órfã, sem duplicar.
- Operador vincula linha sem campanha na aba Vendas da oferta.
- Contrato documentado para LP nova; LPs atuais ajustadas.

**Non-Goals:**
- Inferir a única campanha no ar.
- Unificar imagens `*-postback`.
- Tornar obrigatório o sufixo `campaignid={campaignid}` (o Google já envia `gad_campaignid`).
- Reescrever o SQLite histórico para recuperar campaign id que nunca foi gravado.
- Sobrescrever `campanhaId` já preenchido.

## Decisions

### 1. Fechar o cano no `sub3`, não inventar outra chave
Google Ads já acrescenta `gad_campaignid` na URL final. Onde o `script.js` já lê esse parâmetro, falta o eco `{sub3}` no postback da rede e a leitura no `*-postback`. O CE continua casando só `googleAdsCampaignId`.
**Alternativa descartada:** mandar `Campanha.id` interno no clique — a rede e o Ads não conhecem esse id. **Alternativa descartada:** inferir a única campanha TESTANDO — quebra na segunda campanha e a spec proíbe.

### 2. Landing persiste campaign id no SQLite
Incluir coluna `campaign` (ou equivalente) em `uploaded` e no payload de `ce_pending`. Retry e duplicata Ads reenviam o mesmo `campaign`. Sem persistência, um retry depois do CE voltar perderia a atribuição.
**Alternativa descartada:** só encaminhar na hora — o retry atual relê `ce_pending`, que hoje não guarda campaign.

### 3. Idempotência com atribuição tardia, sem overwrite
Se a venda existe e `campanhaId` é nulo, casar `campaign` e atualizar. Se já há campanha, 200 sem mudar. Vale no receptor genérico e no `/mediascalers`.
**Alternativa descartada:** 200 seco na duplicata — o retry da landing nunca corrigiria a Melara se o primeiro encaminhamento tivesse gravado sem `campaign`.

### 4. Vínculo manual na aba Vendas da oferta
Reusar o `PUT` existente. A aba lista só campanhas do produto da oferta. Depois do vínculo, `router.refresh()` para selo, faixa da oferta e números da campanha. A tela da conta permanece.
**Alternativa descartada:** obrigar o operador a achar a conta `katori-pinealxt` para vincular venda da Melara.

### 5. PUT valida produto da campanha
Hoje `resolveCampanhaId` aceita qualquer `campanhaId` explícito. Esta change SHALL recusar campanha de outro produto (422) para o seletor da oferta e a tela da conta não cruzarem Katori/Melara/Pineal na conta compartilhada.

### 6. Vendas Melara atuais ficam manuais
O SQLite histórico não tem campaign id. Depois da UI no ar, o operador (ou a apply) vincula as duas linhas de US$ 54 na aba Vendas. Não há backfill automático de atribuição.

### 7. Parque de LPs, não só Melara
Inventariar `script.js`, URL de postback na rede e `app.py` de cada `*-postback` no ar. Ajuste por LP: script se ainda não grava `sub3`; rede para ecoar `{sub3}`; landing para ler, persistir e encaminhar. `humehealth` `pod_*` continua sem produto no CE.

## Risks / Trade-offs

- [Rede não permite editar o postback na hora] → ledger continua gravando a comissão; a aba Vendas cobre o vínculo até o eco existir.
- [LP sem `gad_campaignid` no clique por redirect que perde query] → conferir se a landing preserva a query; se perder, corrigir o redirect.
- [Doze `app.py` divergem] → o mesmo bloco: ler `campaign`/`sub3`, persistir, passar a `_ce_forward`.
- [PUT antigo aceita campanha de outro produto] → 422 nesta change.
- [Atribuir a venda Melara muda ROI da campanha de −100% para positivo e pode abrir item na Fila] → esperado; as regras passam a ver a comissão real.

## Migration Plan

1. Deploy do CE: atribuição tardia + validação do PUT + seletor na aba Vendas.
2. smoke: duplicata sem `campaign` continua 200; duplicata com `campaign` atribui órfã; PUT com campanha de outro produto → 422.
3. Ajustar cada LP (script, `app.py`, SQLite) e a URL de postback na rede.
4. Smoke por LP: clique sintético com `gad_campaignid` → encaminhamento leva `campaign`; payout 0 continua sem gravar.
5. Vincular as duas vendas Melara na aba Vendas e conferir ROI da campanha.
6. Rollback do CE: receptor volta a ignorar duplicata; UI some o seletor; vendas já atribuídas permanecem. Rollback da LP: tirar `campaign` do encaminhamento; ledger segue gravando sem campanha.

## Open Questions

Nenhuma bloqueante. O cadastro do postback em cada rede é passo operacional da apply, rede a rede.
