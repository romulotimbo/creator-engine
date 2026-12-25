## Context

O loader do Painel (`carregarPainel` em `src/lib/afiliados/painel.ts`) monta `saude.politicas` varrendo **todas** as campanhas. Entra quem tem `adsPrimaryStatus` `LIMITED`/`NOT_ELIGIBLE` ou `adsAdCompliance.approved_limited_count`/`disapproved_count` > 0. O status operacional (`TESTANDO`/`ESCALANDO`/`PAUSADO`/`ENCERRADO`) não entra no filtro.

Caso de produção (25/12/2026): `Hume Care GLP1-MediaScalers-US-122026` está `PAUSADO` no Creator Engine e `PAUSED` no Ads. O detalhe do chip mostra `· PAUSED` porque a UI imprime `adsPrimaryStatus`. O chip acende por `approved_limited_count = 1` (anúncio `APPROVED_LIMITED`, tópico `PRESCRIPTION_DRUG_SALE`). O Daily D-1 com `segments.date` deixa de reler campanha sem métrica no dia, então o compliance fica congelado no último sync em que ela teve gasto — isso explica a persistência do dado, não o recorte do alerta.

“Sem métrica há 2+ dias” e Ofertas ativas já restringem a `TESTANDO`/`ESCALANDO`. Políticas Ads é o único chip de campanha da Saúde que ainda olha a carteira inteira.

## Goals / Non-Goals

**Goals:**
- Fazer o chip Políticas/Reprovações Ads listar só campanha `TESTANDO` ou `ESCALANDO`.
- Manter o critério de limitação/reprovação já usado para campanha no ar.
- Deixar a ingestão e o dado persistido intactos, para a ficha e para a reativação.

**Non-Goals:**
- Recoletar no n8n campanha pausada sem métrica no D-1.
- Usar `adsCampaignStatus` (`ENABLED`/`PAUSED`) como recorte do chip.
- Alertar política de campanha `PAUSADO` no CE que ainda está `ENABLED` no Ads.
- Mudar o status de entrega `ANÚNCIO LIMITADO/REPROVADO` das Ofertas ativas (já só lista campanha no ar).
- Apagar ou zerar `adsAdCompliance` ao pausar.

## Decisions

### 1. Recorte pelo status operacional do Creator Engine
O filtro exige `status === "TESTANDO" || status === "ESCALANDO"`, o mesmo predicado de `snapshotAtrasado` e das Ofertas ativas.
**Por quê:** o operador pausa a campanha no Creator Engine; a Saúde já trata “no ar” assim. `adsPrimaryStatus = PAUSED` é leitura do Ads e pode atrasar ou divergir.
**Alternativa descartada:** filtrar por `adsCampaignStatus !== "PAUSED"`. Deixaria no chip campanha já pausada no CE cujo Ads ainda não foi relido, e tiraria campanha `TESTANDO` pausada só no Ads — o caso em que o operador ainda precisa ver a política.

### 2. Predicado puro reutilizável
Extrair `campanhaEntraPoliticasAds({ status, adsPrimaryStatus, adsAdCompliance })` e usá-la no loader. Testes Vitest cobrem os cenários da spec sem montar o Painel inteiro.
**Alternativa descartada:** só um `.filter` inline no loader — o recorte de status ficaria sem teste direto, como hoje.

### 3. Ingestão e persistência não mudam
Pausar não apaga compliance. Quando a campanha volta a `TESTANDO`/`ESCALANDO`, o último `adsAdCompliance` volta a contar. Se o anúncio continuar limitado, o chip acende de novo.
**Alternativa descartada:** zerar compliance na pausa — perde o aviso na reativação e mistura escrita de negócio com leitura Ads.

### 4. Divergência CE × Ads fica com o chip de gasto
Campanha `PAUSADO` no CE e `ENABLED` no Ads (hoje: Hume Health, RetinaClear) sai de Políticas Ads. Se continuar gastando, Divergência de gasto já aponta a pausa não replicada.
**Alternativa descartada:** unir os dois chips — mistura política com falha de pausa.

## Risks / Trade-offs

- [Campanha pausada no CE ainda serve no Ads com anúncio limitado] → Políticas Ads fica quieto; Divergência de gasto cobre o gasto após a pausa. Sem gasto, o operador vê o estado na ficha/Ads, não na Saúde.
- [Compliance congelado após a pausa] → irrelevante para o chip enquanto a campanha estiver fora de `TESTANDO`/`ESCALANDO`. Na reativação o Daily/Weekly seguinte atualiza se a campanha voltar a ter métrica na janela.
- [Duas changes ativas mexem em `afiliados-painel`] → `afiliados-gasto-moeda-conta-ads` altera ROI/moeda, não o requisito Saúde dos dados. Sem conflito de texto no mesmo parágrafo.

## Migration Plan

Sem schema nem SQL. Deploy normal pela `main`. Rollback = reverter o commit; o chip volta a listar campanha pausada com compliance limitado.

## Open Questions

- Nenhuma. O recorte `TESTANDO`/`ESCALANDO` foi fechado em 25/12/2026.
