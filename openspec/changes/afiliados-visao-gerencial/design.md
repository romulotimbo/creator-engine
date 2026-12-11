## Context

Decisões do grill de dez/2026 (10 perguntas). O operador decide em três tempos — retorno, ações nas ofertas ativas, novas ofertas — e o módulo estava organizado por tabela. O desenho reaproveita tudo que existe (entidades, regras, Fila, rotas de escrita) e muda a organização da leitura e a amarração entre status e SOPs.

## Goals / Non-Goals

**Goals:** visão gerencial em uma tela; "Oferta" como unidade de gestão; ciclo de status coerente entre produto e campanhas; SOPs ligados ao momento do ciclo e gravando nos campos da oferta.

**Non-Goals:** escrever no Google Ads; mudar o critério das regras existentes; SOP bloqueante; apagar telas ou rotas.

## Decisions

1. **ROI confirmado × projetado lado a lado.** Projetado = (comissão APROVADA + PENDENTE × taxa) ÷ gasto, com ROI = (receita − gasto) / gasto. Taxa por `plataformaAfil` em 90 dias, só vendas resolvidas (APROVADA ÷ APROVADA+CANCELADA+ESTORNADA); amostra < `afiliados.taxaAprovacaoAmostraMin` (20) usa `afiliados.taxaAprovacaoPadrao` (0,8). Regras da Fila continuam só no confirmado. Cálculo puro em `src/lib/afiliados/painel.ts`.
2. **Fase da oferta derivada, nunca armazenada** (`src/lib/afiliados/oferta-fase.ts`). Com produto: ESCALANDO → Escala; TESTANDO → Teste; ARQUIVADO → Encerrada; PAUSADO → Pausada; ATIVO sem campanha → Aprovada. Sem produto: segue `statusDecisao`. Alternativa rejeitada: novo enum persistido — criaria um quarto status para manter em sincronia.
3. **Status do produto continua manual, com dois automatismos.** (a) Última campanha no ar sai (PAUSADO/ENCERRADO/exclusão) → produto ATIVO vira PAUSADO com `pausaOrigem=AUTOMATICA`. (b) Pausar produto pausa campanhas (já existia). Reativar campanha: produto pausado automaticamente volta a ATIVO; pausado manualmente → 422 "reative a oferta primeiro". Reativar produto não religa campanhas. Toda transição grava `ProdutoStatusLog`. Linhas antigas PAUSADO/ARQUIVADO recebem `MANUAL` no backfill (lado seguro).
4. **`teste.semTracao`.** Campanha TESTANDO com ≥ `teste.semTracao.horasMinimas` (48h), e nos 2 snapshots mais recentes dos últimos 2 dias impressões = 0 ou cliques < `cliquesMin` (5). Exige snapshots recentes (sem eles a ingestão parou — não é falta de tração). Repete só 24h após o último ajuste ou item resolvido. No breakeven (CPA_ALVO ≥ `cpaAlvoBreakeven`) deixa de sugerir aumento e sugere trocar estratégia de página ou encerrar (prioridade ALTA).
5. **Navegação em 3 abas.** Painel | Ofertas | Configuração. Radar, Catálogo, Fila e Não-reconciliados seguem por URL e são alcançados a partir do Painel/Ofertas; a lista de contas sai de `/afiliados` para `/afiliados/configuracao` (junto com os limiares, agora editáveis).
6. **SOP com gatilho** (`src/lib/sops/gatilho.ts`): `fase:`, `regra:` (prefixo da regra da Fila — o mais específico vence), `evento:CAMPANHA_NOVA`, `rotina:DIARIA|SEMANAL|MENSAL`. Recomendação, nunca bloqueio.
7. **Passo com campo vinculado** (`src/lib/sops/campos.ts`) grava pela rota existente (PATCH do Radar ou PUT do produto) — sem caminho de escrita novo; score, completude e guard-rails de orçamento continuam valendo. Passo sem campo é checkbox manual com observação opcional; o "documento vivo" da campanha não é reaproveitado (texto livre, sem padrão). Campo booleano com default (`brandBiddingPermitido`) não é vinculado — ficaria sempre "preenchido".
8. **Critérios nos limiares, "como" no SOP.** Descrições usam `{{limiar:chave}}`, interpolado com o valor vigente (override do produto > global > default).
9. **SOPs como dados, não seed.** `21-sops-afiliados.sql` casa por título, reorganiza só SOPs sem gatilho (reexecução não sobrescreve revisões), registra `SopHistorico` e cria os novos em RASCUNHO.

## Risks / Trade-offs

- Pausa automática do produto muda comportamento conhecido → glossário atualizado e motivo visível no cabeçalho da oferta.
- Taxa de aprovação com amostra pequena distorce o projetado → fallback configurável e nota da taxa usada no Painel.
- SOP reescrito por SQL apaga passos antigos → só roda em SOP sem gatilho; versão sobe para 2.0.0 e o histórico registra a mudança; execuções antigas guardam a versão.
