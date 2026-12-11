## Why

O módulo Afiliados cresceu organizado pelas tabelas do banco: 5 abas (Contas de Tráfego, Radar, Catálogo, Fila, Não-Reconciliados), três entidades com três status independentes para a mesma oportunidade (`OfertaDecisao` → `ProdutoAfiliado` → `Campanha`) e SOPs genéricos desligados do ciclo de teste e escala. A home abre em contas de anúncio (infraestrutura) e a única tela com ação (Fila) é a 4ª aba. O operador quer uma visão gerencial direta, sem perder nenhuma informação.

Decisões tomadas em sessão de grill (dez/2026), em ordem de prioridade do operador:
1. Retorno financeiro.
2. Ações sobre as ofertas ativas.
3. Decisão de novas ofertas.

## What Changes

- **F1 — Painel** (`/afiliados`): retorno do período (gasto, comissão, ROI confirmado | projetado, teste × escala), ofertas ativas com itens da Fila e ação inline, novas ofertas (top do Garimpo/Análise e revisões vencidas), saúde dos dados (não-reconciliados, gasto em campanha pausada, snapshot atrasado, vendas pendentes antigas). ROI projetado = (APROVADA + PENDENTE × taxa de aprovação) ÷ gasto; taxa por `plataformaAfil`, 90 dias, só vendas resolvidas, fallback `afiliados.taxaAprovacaoPadrao = 0.8` em `LimiarGlobal` quando amostra < 20.
- **F2 — Ciclo de status:** produto `ATIVO` vai a `PAUSADO` automaticamente quando a última campanha `TESTANDO`/`ESCALANDO` sai do ar; `ProdutoAfiliado.pausaOrigem` (`MANUAL`/`AUTOMATICA`); reativar campanha de produto pausado automaticamente reativa o produto, de produto pausado manualmente é bloqueado (422); reativar produto não religa campanhas (já era assim). Regra nova `teste.semTracao`.
- **F3 — Ofertas como unidade:** navegação em 3 abas (Painel | Ofertas | Configuração). "Oferta" na UI = `OfertaDecisao` + seu `ProdutoAfiliado` (1:1 na prática) + campanhas. Fase derivada (Garimpo → Análise → Aprovada → Teste → Escala → Pausada → Encerrada/Descartada). Ficha da oferta com abas. Telas antigas seguem acessíveis por URL; Radar, Catálogo e Fila deixam de ser abas principais.
- **F4 — SOPs com gatilho:** `Sop.gatilho` (fase, regra da Fila ou rotina), `SopPasso.campoVinculado` (passo conclui ao preencher o campo da oferta), `ExecucaoSop` com `ofertaDecisaoId`/`campanhaId`/`versaoSop`, categoria `AFILIADOS`, `TipoBridge.POPUP_COOKIE`. SOP recomendado na ficha e na Fila — nunca bloqueante. Script SQL reorganiza os 5 SOPs existentes e cria SOPs 6/8/9 e 3 rotinas em `RASCUNHO`.

## Non-goals

- Escrever no Google Ads (o app continua só registrando).
- Mudar regras de decisão existentes ou fazê-las ler o ROI projetado (decisão automática continua pelo confirmado).
- Apagar telas, rotas de API ou dados. Rotas M2M (`/api/afiliados/ingestao`, `/conversoes-offline`) intocadas.
- SOP obrigatório/bloqueante (reavaliar após 1 mês de uso).

## Impact

- **Schema:** `ProdutoAfiliado.pausaOrigem`, `Sop.gatilho`, `SopPasso.campoVinculado`, `ExecucaoSop.{ofertaDecisaoId,produtoId,campanhaId,versaoSop,observacoes}`, model `ProdutoStatusLog`, enums `OrigemPausa`, `CategoriaSop.AFILIADOS`, `TipoBridge.POPUP_COOKIE`. SQL idempotente `prisma/sql/20-afiliados-visao-gerencial.sql` (rodar antes do deploy) e `21-sops-afiliados.sql` (dados).
- **Limiares novos:** `afiliados.taxaAprovacaoPadrao`, `afiliados.taxaAprovacaoAmostraMin`, `afiliados.comissaoMinimaUsd`, `teste.semTracao.horasMinimas`, `teste.semTracao.cliquesMin`, `teste.semTracao.incrementoPct`, `teste.cpaInicialPctComissao`.
- **Glossário:** `CONTEXT.md` ganha "Oferta (UI)", "Fase da oferta", "Origem da pausa"; muda a regra "pausar uma campanha não pausa o produto".
