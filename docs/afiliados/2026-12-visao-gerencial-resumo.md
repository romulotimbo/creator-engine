# Afiliados — Visão gerencial e SOPs com gatilho (dez/2026)

Resumo das alterações no módulo Afiliados e nos SOPs do papel de afiliado.
Em produção desde 11/12/2026 (correção da tabela de Ofertas em 12/12/2026).

## Por que

O módulo tinha crescido organizado pelas tabelas do banco: 5 abas (Contas, Radar,
Catálogo, Fila, Não-Reconciliados), três status independentes para a mesma
oportunidade (oferta no Radar → produto → campanha) e SOPs genéricos, sem ligação
com o ciclo de teste e escala. A home abria em contas de anúncio e a única tela
com ação (Fila) era a 4ª aba.

Objetivo: uma visão gerencial direta, sem perder nenhuma informação, seguindo a
ordem de prioridade definida:

1. Retorno financeiro.
2. Ações sobre as ofertas ativas.
3. Decisão de novas ofertas.

## O que mudou

### 1. Painel (`/afiliados`)

O módulo agora abre no Painel, com cinco blocos:

- **Retorno do período** (7d, 30d, mês corrente ou 90d): gasto, comissão aprovada,
  comissão pendente, ROI confirmado e ROI projetado — no total e separado entre
  campanhas em teste e em escala.
  - ROI projetado = (comissão aprovada + pendente × taxa de aprovação) ÷ gasto.
  - Taxa de aprovação por rede (plataforma), últimos 90 dias, só vendas já
    resolvidas. Com menos de 20 vendas resolvidas usa a taxa padrão de 80%.
  - As regras da Fila continuam decidindo só pelo ROI confirmado.
- **Ofertas ativas**: cada oferta em teste ou escala com suas campanhas e as
  decisões pendentes da Fila, com ação direta (confirmar, adiar, dispensar) e o
  SOP recomendado para cada decisão.
- **Novas ofertas**: as melhores do Garimpo/Análise, com revisões vencidas primeiro.
- **Rotinas**: rotinas diária, semanal e mensal que estão vencidas.
- **Saúde dos dados**: linhas não reconciliadas, campanha pausada que continua
  gastando (divergência de gasto), campanha no ar sem dados há 2 dias, vendas
  pendentes há mais de 30 dias e vendas sem campanha.
- Botão **+ Venda** para lançar venda direto do Painel.

### 2. Navegação em 3 abas

| Aba | Conteúdo |
|---|---|
| **Painel** | Home gerencial (acima). Fila completa e Não-reconciliados como "ver tudo". |
| **Ofertas** | Lista única de ofertas e ficha da oferta. Radar e Catálogo acessíveis daqui. |
| **Configuração** | Contas de tráfego e limiares de decisão (agora editáveis na tela). |

Todas as telas antigas (Radar, Catálogo, Fila, Não-reconciliados, ficha de campanha)
continuam funcionando pelas mesmas URLs. Só a lista de contas mudou de endereço:
saiu de `/afiliados` e foi para `/afiliados/configuracao`.

### 3. Oferta como unidade de gestão

"Oferta" passa a ser a unidade das telas: a oferta do Radar + o produto afiliado +
as campanhas. Produto cadastrado sem oferta no Radar também aparece como oferta.

- **Fase da oferta** calculada automaticamente, nunca gravada: Garimpo → Análise →
  Aprovada → Teste → Escala → Pausada → Encerrada (ou Descartada). Com produto, vem
  das campanhas (alguma escalando = Escala; testando = Teste) e do status do produto.
- **Lista de Ofertas** (`/afiliados/ofertas`) em grupos: Teste & Escala, Garimpo &
  Análise, Pausadas & Encerradas e Todas. A tabela tem busca (nome, rede, vertical,
  geo), ordenação por qualquer coluna e seletor com 21 colunas (campos do Radar e da
  operação). A escolha de colunas fica salva no navegador, por grupo.
- **Ficha da oferta** (`/afiliados/ofertas/[id]`) com 6 abas: Resumo, Campanhas,
  Vendas, Decisões, SOPs e Histórico. O Histórico junta numa linha do tempo as
  decisões do Radar, mudanças de status do produto e das campanhas, ajustes, itens
  da Fila resolvidos e execuções de SOP. Antes de existir produto, a fase pode ser
  mudada pela própria ficha, com justificativa.

### 4. Ciclo de status entre produto e campanhas

O status do produto continua manual, com dois automatismos:

- **Pausar o produto pausa suas campanhas** (já existia).
- **Quando a última campanha no ar sai** (pausada, encerrada ou excluída), o produto
  vai para Pausado automaticamente.

Para saber de onde veio a pausa, o produto agora guarda a **origem da pausa**
(automática ou manual):

- Reativar uma campanha de produto pausado **automaticamente** reativa o produto.
- Reativar uma campanha de produto pausado **manualmente** é bloqueado — é preciso
  reativar a oferta primeiro.
- Reativar o produto não religa as campanhas.
- Toda mudança de status do produto fica registrada no histórico.
- Produtos que já estavam pausados antes da mudança foram marcados como pausa
  manual (lado seguro).

### 5. Nova regra: campanha sem tração (`teste.semTracao`)

Abre uma decisão na Fila quando uma campanha em teste:

- está no ar há 48h ou mais, e
- nos últimos 2 dias teve 0 impressões ou menos de 5 cliques.

Detalhes:

- Não dispara se faltam dados recentes (sinal de que a ingestão parou, não de falta
  de tração).
- Repete no máximo a cada 24h após o último ajuste ou decisão resolvida.
- Sugere aumentar CPA/orçamento em 5–10% a cada 24h. Quando o CPA já chegou no
  breakeven, deixa de sugerir aumento e propõe trocar a estratégia de página ou
  encerrar (prioridade alta).

### 6. SOPs ligados ao ciclo

- **Gatilho**: cada SOP indica quando é recomendado — ao entrar numa fase, quando
  uma regra da Fila abre uma decisão, ao criar campanha, ou como rotina
  (diária/semanal/mensal).
- **SOP recomenda, nunca bloqueia** a mudança de fase.
- **Passos com campo vinculado**: o passo mostra o valor atual da oferta e grava
  direto nela (ex.: comissão, volume de busca, CPC médio, breakeven, orçamento de
  teste, domínio, landing). O passo conta como concluído quando o campo está
  preenchido. A gravação usa as mesmas regras da edição normal da oferta.
- **Passos sem campo**: checkbox manual com observação opcional.
- **Critérios nos limiares**: os números (ex.: comissão mínima de US$ 50, CPA inicial
  de 50–70% da comissão) ficam em Configuração → Limiares e aparecem no texto do SOP
  com o valor vigente. O SOP descreve o "como".
- **Execução ligada à oferta**: cada execução registra a oferta, a campanha, a
  versão do SOP seguida e as observações por passo.
- Execução pela aba SOPs da ficha da oferta; a Fila mostra o SOP recomendado em
  cada decisão.
- Nova categoria de SOP: **Afiliados (Google Ads)**.

### 7. SOPs reorganizados

| # | SOP | Quando é recomendado | Situação |
|---|---|---|---|
| 1 | Escolha dos produtos | Fase Garimpo | Reorganizado |
| 2 | Escolha da estratégia e Documentação | Fase Análise | Reorganizado |
| 3 | Criação da Landing Page e configuração | Fase Aprovada | Reorganizado |
| 4 | Estrutura de Campanha | Ao criar campanha | Reorganizado |
| 5 | Destravar campanha (sem tração) | Regra sem tração | Dividido do antigo "Destravar" + passo novo de verificar aprovação de anúncios e conta |
| 6 | Reteste | Regras de reteste | Novo (rascunho) |
| 7 | Otimização por segmento | Regra de otimização por segmento | Dividido do antigo "Destravar" (país, dispositivo, público) |
| 8 | Escalar campanha | Fase Escala e regras de escala | Novo (rascunho) |
| 9 | Pausar / Encerrar oferta | Teto de teste, mensuração mensal, fase Pausada | Novo (rascunho) |
| — | Rotina diária / semanal / mensal | Rotina | Novas (rascunho) |

Os SOPs novos foram redigidos com base na metodologia do treinamento de Google Ads
para afiliados e estão em **rascunho** para revisão. Os reorganizados subiram para a
versão 2.0.0. O passo de postback (SOP 4) explicita que o subid é o id da campanha
no Creator Engine.

### 8. Limiares novos (editáveis em Configuração)

| Chave | Padrão | Uso |
|---|---|---|
| `afiliados.taxaAprovacaoPadrao` | 0,8 | Taxa de aprovação do ROI projetado sem histórico suficiente |
| `afiliados.taxaAprovacaoAmostraMin` | 20 | Vendas resolvidas mínimas para usar a taxa real da rede |
| `afiliados.comissaoMinimaUsd` | 50 | Comissão mínima para escolher produto (SOP 1) |
| `teste.semTracao.horasMinimas` | 48 | Horas no ar antes de avaliar falta de tração |
| `teste.semTracao.cliquesMin` | 5 | Cliques mínimos em 2 dias |
| `teste.semTracao.incrementoPct` | [5, 10] | Faixa de aumento de CPA/orçamento a cada 24h |
| `teste.cpaInicialPctComissao` | [50, 70] | CPA desejado inicial como % da comissão |

## O que não mudou

- O app continua sem escrever no Google Ads (pausas e ajustes são feitos lá à mão).
- As regras de decisão existentes não mudaram de critério.
- Nenhuma tela, rota ou dado foi apagado. As rotas máquina-a-máquina (ingestão e
  conversão offline) não foram tocadas.

## Banco de dados

Scripts idempotentes, já aplicados na VPS antes do deploy:

- `prisma/sql/20-afiliados-visao-gerencial.sql` — schema: origem da pausa do
  produto, histórico de status do produto, gatilho do SOP, campo vinculado do passo,
  vínculos e versão na execução de SOP, categoria Afiliados e tipo de página
  "pop-up de cookie".
- `prisma/sql/21-sops-afiliados.sql` — dados: reorganiza os 5 SOPs existentes e cria
  os novos em rascunho. Não altera SOP que já tenha gatilho (protege revisões feitas
  depois) e registra cada mudança no histórico do SOP.

## Pendências

- Revisar os SOPs em rascunho em `/sops` e passá-los para Ativo.
- Após um mês de uso, reavaliar se algum SOP deve passar a ser obrigatório.

## Referências

- Specs: `openspec/specs/afiliados-painel`, `afiliados-ciclo-status`,
  `afiliados-ofertas-unidade`, `sops-gatilho`.
- Change arquivada: `openspec/changes/archive/2026-12-11-afiliados-visao-gerencial/`
  (proposta, design com as decisões e tarefas).
- Glossário: `CONTEXT.md` (Oferta, Fase da oferta, Origem da pausa, ROI projetado,
  Gatilho de SOP).
- Commits: `55eb7ae`, `46b4e55`, `3a65a5e`, `09fb18b`, `3b4c372`, `270cde6`.
