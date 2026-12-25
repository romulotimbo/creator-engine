## Why

O chip **Políticas Ads** da Saúde dos dados continua âmbar para `Hume Care GLP1-MediaScalers-US-122026` depois que a campanha foi pausada. O detalhe mostra `· PAUSED`, mas o filtro ainda entra porque o último `adsAdCompliance` tem `approved_limited_count = 1` (`PRESCRIPTION_DRUG_SALE`). O Painel varre todas as campanhas; pausar no Creator Engine não tira a pendência. A Saúde já restringe “sem métrica há 2+ dias” a `TESTANDO`/`ESCALANDO`; Políticas Ads ainda não.

## What Changes

- O chip Políticas/Reprovações Ads passa a considerar só campanha com `Campanha.status` `TESTANDO` ou `ESCALANDO`.
- Campanha `PAUSADO` ou `ENCERRADO` com anúncio limitado/reprovado no último compliance **não** entra no chip nem no detalhe.
- Campanha no ar (`TESTANDO`/`ESCALANDO`) com `primary_status` `LIMITED`/`NOT_ELIGIBLE` ou `approved_limited_count`/`disapproved_count` > 0 continua acendendo o chip.
- A ingestão segue gravando `adsPrimaryStatus`, motivos e `adsAdCompliance` em qualquer campanha que o sync veja. Sem mudança de schema, n8n ou SQL de produção.
- Fora de escopo: reler no Daily campanha pausada sem métrica no dia; alertar política em campanha `PAUSADO` no CE e ainda `ENABLED` no Ads (esse furo continua coberto por Divergência de gasto quando há gasto após a pausa).

## Capabilities

### New Capabilities

- (nenhuma)

### Modified Capabilities

- `afiliados-painel`: o chip Políticas/Reprovações Ads só lista campanha `TESTANDO` ou `ESCALANDO`.
- `campanha-afiliado`: o cenário de anúncio limitado no chip de políticas vale para campanha no ar.

## Impact

- `src/lib/afiliados/painel.ts` — filtro de `saude.politicas`.
- Testes Vitest do recorte de políticas (campanha pausada com `approved_limited_count > 0` fica de fora; campanha `TESTANDO` limitada entra).
- Spec `openspec/specs/afiliados-painel` e o cenário correspondente em `campanha-afiliado`.
- Sem API nova, sem UI além do chip/detalhe já existentes, sem deploy de coletor.
- Produção em 25/12/2026: a Hume Care é a única campanha no chip; com o recorte o chip fica 0. As três `TESTANDO` atuais têm limited/disapproved = 0.
