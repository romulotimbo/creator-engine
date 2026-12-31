## ADDED Requirements

### Requirement: Postback de landing com função dupla
Todo serviço de postback de landing de produto afiliado SHALL, ao receber uma conversão válida com payout positivo: (1) continuar responsável pelo upload da conversão ao Google Ads, como já faz; (2) encaminhar a mesma venda ao Creator Engine. A falha do encaminhamento ao Creator Engine NÃO SHALL alterar a resposta HTTP que a landing devolve à rede. A falha do upload ao Ads NÃO SHALL impedir o encaminhamento ao ledger, porque a comissão já foi confirmada pela rede. Produto novo SHALL nascer com esse postback duplo; NÃO SHALL exigir rota nova no Creator Engine nem adapter por campanha.

#### Scenario: Venda real sobe ao Ads e ao ledger
- **WHEN** a rede dispara o postback da landing Melara com `txid` novo e `payout=54`
- **THEN** a landing sobe a conversão ao Google Ads e o Creator Engine passa a ter uma `VendaAfiliado` aprovada de comissão 54

#### Scenario: Creator Engine fora do ar
- **WHEN** o upload ao Ads conclui e o Creator Engine não responde
- **THEN** a landing ainda responde 200 à rede e registra a falha do encaminhamento para retry

#### Scenario: Campanha nova na mesma oferta
- **WHEN** o produto já tem postback duplo e o operador cria outra campanha Ads para o mesmo produto
- **THEN** a próxima venda dessa landing entra no ledger sem mudança de código no Creator Engine

### Requirement: Receptor genérico por slug do produto
O Creator Engine SHALL expor `GET /api/afiliados/postback` aceitando `produto` (slug de `ProdutoAfiliado`), `txid`, `payout`, `currency`, `gclid`, `idtype`, `cta`, `campaign`, `data` e `key`. A autenticação SHALL usar `AFILIADOS_POSTBACK_TOKEN` na query `key`, com 503 se a env faltar e 403 se a key faltar ou não conferir. `produto` ausente ou slug inexistente SHALL responder 422 sem gravar venda. A conta da venda SHALL ser uma `ContaTrafego` vinculada ativamente a esse produto; se houver mais de uma, SHALL preferir a conta da campanha casada por `campaign`, senão a conta GOOGLE vinculada. O sistema NÃO SHALL resolver o produto por `googleAdsCustomerId` nem por domínio da landing.

#### Scenario: Slug da Melara
- **WHEN** a landing encaminha `produto=melara-air-pillow`, `txid` novo e `payout=54` com key válida
- **THEN** nasce `VendaAfiliado` com `produtoId` da Melara e `plataformaAfil=SMARTADV`

#### Scenario: Slug desconhecido
- **WHEN** o encaminhamento traz `produto=nao-existe`
- **THEN** o sistema responde 422 e não grava venda

#### Scenario: Conta Ads compartilhada
- **WHEN** a conta `2543050570` tem Katori, Melara e Pineal XT e o encaminhamento traz `produto=melara-air-pillow`
- **THEN** a venda fica no produto Melara, não na Katori

### Requirement: Validação e idempotência do encaminhamento
`txid` ausente, vazio ou contendo `{` SHALL responder 400. `payout` ilegível SHALL responder 400. `payout` menor ou igual a zero SHALL responder 200 sem gravar. Placeholder de click id (`null`, `none`, `undefined` ou valor com `{`) SHALL ser tratado como ausente. `currency` ausente SHALL ser tratado como `USD`. Reenvio do mesmo `(plataformaAfil do produto, txid)` SHALL responder 200 sem criar segunda venda. `data` ISO-8601 opcional SHALL prevalecer sobre o instante do recebimento.

#### Scenario: Duplicata
- **WHEN** a landing reencaminha um `txid` já gravado para o mesmo produto/rede
- **THEN** continua existindo uma única venda e a resposta é 200

#### Scenario: Payout zero
- **WHEN** o encaminhamento chega com `payout=0` e `txid` válido
- **THEN** o sistema responde 200 e não grava venda

### Requirement: Persistência da venda encaminhada
Cada encaminhamento válido SHALL criar `VendaAfiliado` com `origem=WEBHOOK`, `status=APROVADA`, `plataformaAfil` igual à do produto, `externalId=txid`, `orderId=txid`, `valorComissao=payout`, `valorVenda=payout`, `statusUploadAds=ENVIADA`, `tipoIdentificador` igual ao `idtype` (default `GCLID`) e `valorIdentificador` quando o click id existir. `observacoes` SHALL registrar o CTA quando informado. O Creator Engine NÃO SHALL chamar a Google Ads API neste fluxo.

#### Scenario: Venda SmartADV da Melara
- **WHEN** o encaminhamento válido da Melara é processado
- **THEN** a venda nasce `WEBHOOK`/`APROVADA`/`SMARTADV`/`ENVIADA` com comissão igual ao payout

### Requirement: Atribuição opcional por googleAdsCampaignId
Quando `campaign` estiver preenchido e casar com `Campanha.googleAdsCampaignId` de uma campanha do mesmo produto, o sistema SHALL preencher `campanhaId`. Sem casamento, `campanhaId` SHALL ficar nulo. O sistema NÃO SHALL inferir a campanha por produto, data, gclid ou por existir uma única campanha no ar.

#### Scenario: campaignid casa
- **WHEN** o encaminhamento traz `campaign` igual ao `googleAdsCampaignId` da campanha `Melara-smartadv-jp-dec-2026-LP1`
- **THEN** a venda fica atribuída a essa campanha e o rollup dela é recalculado

#### Scenario: Sem campaignid
- **WHEN** o encaminhamento da Melara chega sem `campaign`
- **THEN** a venda entra com `produtoId` da Melara e `campanhaId` nulo

### Requirement: Retry do encaminhamento
Se o Creator Engine falhar, a landing SHALL persistir o `txid` pendente de ledger e SHALL retentar o encaminhamento. Duplicata no Ads (txid já processado no SQLite da landing) SHALL mesmo assim tentar o ledger, para recuperar falha anterior do Creator Engine.

#### Scenario: Retry depois do CE voltar
- **WHEN** o Ads aceitou a conversão, o primeiro encaminhamento falhou e o Creator Engine volta
- **THEN** o retry grava a venda uma única vez

### Requirement: Backfill das vendas já existentes nas landings
A implantação SHALL importar para `VendaAfiliado` as conversões reais já gravadas no SQLite de cada landing, usando o `txid` e o `uploaded_at` da LP, o slug do produto e o payout. Linhas de teste (`setup-test-*`, `txid` de diagnóstico, payout de smoke) NÃO SHALL entrar. Venda já existente com o mesmo `(plataformaAfil, externalId)` NÃO SHALL ser duplicada. A venda Katori de 20/12/2026 cujo ledger usa `externalId` de smoke SHALL ser reconciliada com o `txid` real da landing, sem somar a comissão duas vezes.

#### Scenario: Backfill Melara
- **WHEN** o backfill roda depois do receptor no ar
- **THEN** as duas vendas reais de US$ 54 da Melara aparecem no ledger e os testes de setup ficam de fora

#### Scenario: Katori 20/12 não duplica
- **WHEN** o ledger já tem a comissão de 20/12 com `externalId` de smoke e a landing tem o `txid` real
- **THEN** o backfill não cria uma segunda venda de US$ 75 para o mesmo fato

### Requirement: Contrato documentado para produto novo
O repositório SHALL documentar o postback duplo como passo obrigatório ao criar produto/LP nova: URL da rede continua apontando só para a landing; a landing sobe ao Ads e encaminha ao `GET /api/afiliados/postback` com `produto=<slug>`, token do CE e, quando disponível, `campaign`. A documentação SHALL listar as env da landing (`CREATOR_ENGINE_POSTBACK_URL`, `CREATOR_ENGINE_POSTBACK_TOKEN`, `CREATOR_ENGINE_PRODUTO_SLUG`) e o checklist de smoke (403 sem key, payout 0, venda sintética, duplicata).

#### Scenario: Lançar oferta nova
- **WHEN** um produto novo ganha landing e postback
- **THEN** o guia manda configurar o envio duplo antes de ativar o postback na rede, sem criar rota nova no Creator Engine
