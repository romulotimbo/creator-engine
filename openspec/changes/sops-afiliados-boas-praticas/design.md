## Context

Os doze SOPs de afiliados foram gravados por `prisma/sql/21-sops-afiliados.sql`. Esse script desiste do SOP que já tem `gatilho`, então editar o 21 não atualiza o banco que já rodou a visão gerencial. O texto vigente ainda manda, no destrave, negativar termo, mexer em anúncio/sitelink e trocar a página; e junta marca proibida com review.

`ExecucaoSop.versaoSop` guarda a versão seguida. `observacoes` e `passosConcluidos` guardam o id de `SopPasso`. A spec `sops-gatilho` já trata a passagem 2.0.0 → 2.1.0 como o caso em que a execução antiga continua na versão velha.

O resumo do item `teste.semTracao` está hardcoded em `src/lib/afiliados/regras/sem-tracao.ts`. A detecção (janela, limiares, breakeven, prioridade) fica. Só o texto do resumo contradiz o SOP 5 novo.

## Goals / Non-Goals

**Goals:**

- Gravar o catálogo desta change nos doze SOPs, no banco novo e no banco que já tem o 21.
- Subir a versão (1–5 para 2.1.0; 6–9 e rotinas para 1.1.0) e registrar `SopHistorico`, sem apagar execução.
- Conservar o id do passo quando a lista tem o mesmo tamanho, para o checklist em andamento continuar casando.
- Alinhar as duas frases do resumo de `teste.semTracao` ao SOP 5, com teste puro dessas frases.

**Non-Goals:**

- Mudar gatilho, status, categoria, ferramenta, `campoVinculado` ou a gramática de gatilho.
- Promover rascunho a ativo, ou prefixar número no título das rotinas.
- Criar limiar para 110%, 50–60% ou 100%. Esses números ficam na prosa do passo. Os tokens `{{limiar:chave}}` continuam literais no banco; a ficha é quem substitui.
- Alterar quando a Fila abre `teste.semTracao`, a prioridade, ou o que conta como breakeven.
- Escrever no Google Ads.

## Decisions

### 1. Dois scripts, o 23 é o que atualiza banco existente

Atualizar o JSON de `21-sops-afiliados.sql` para o banco que ainda vai criar os SOPs. Acrescentar `prisma/sql/23-sops-afiliados-boas-praticas.sql` para o banco em que o 21 já retornou cedo. O 22 já é `22-fila-adiado-ate.sql`.

Alternativa descartada: só o 23. Um volume novo que rodasse o 21 antigo e parasse ficaria no texto velho até alguém lembrar do 23. Os dois arquivos precisam contar a mesma história.

Alternativa descartada: tirar o early-return do 21 e rodá-lo de novo. Esse return existe para não pisar edição manual genérica. Esta change pisa de propósito, e só nestes doze títulos, num script com nome próprio.

### 2. Casar por título e não duplicar

O 23 procura o título atual (`1. Escolha dos produtos` … `9. Pausar / Encerrar oferta`, `Rotina diária do afiliado`, `Rotina semanal do afiliado`, `Rotina mensal do afiliado`). Se achar, atualiza descrição, versão e passos e conserva `status` e `gatilho`. Se não achar, insere em `RASCUNHO` com o gatilho do 21. Não mexe em SOP de outra categoria.

Segunda execução: se `SopHistorico.mudanca` já contém o marcador `sops-afiliados-boas-praticas`, o SOP é pulado. Assim os ids de passo não são recriados à toa.

### 3. Versão sobe mesmo com o texto que o operador colou em 2.0.0 / 1.0.0

Os números 2.0.0 e 1.0.0 no bloco colado são o catálogo de partida, não a versão depois da revisão. Execução já concluída precisa continuar dizendo qual texto foi seguido. 1–5 vão para 2.1.0; 6–9 e as três rotinas vão para 1.1.0. O histórico descreve a revisão (destrave, marca proibida × review, Official Site, termômetro de checkout).

### 4. Passo: atualizar no lugar, exceto o SOP 5

Onde a quantidade de passos não muda, `UPDATE` por `(sopId, ordem)`. Ordem no banco continua 0-based; o passo 1 do catálogo é ordem 0. Título, descrição, ferramenta e campo vinculado são reescritos; o id fica.

O SOP 5 passa de 7 passos para 5, e o significado de cada ordem muda (o antigo passo 3 era termos; o novo é CPA). `UPDATE` por ordem marcaria o checklist velho no passo errado. Nesse SOP o script apaga os passos e insere os cinco novos. Checklist em andamento desse SOP deixa de casar. Execução concluída permanece, com `versaoSop` 2.0.0 e ids órfãos — o histórico da execução não é reescrito.

### 5. Resumo da Fila vira função pura

Extrair o texto das duas frases de `teste.semTracao` para uma função pura ao lado de `avaliarSemTracao`, e cobrir os dois ramos no teste que já existe. Fora do breakeven: pedir aumento gradual de CPA/orçamento, sem termo e sem anúncio. No breakeven: não aumentar; apontar duplicação, outra conta, Maximizar Cliques ou encerrar; não citar estratégia de página. Prioridade e o cálculo de breakeven ficam como estão.

## Risks / Trade-offs

- [Edição manual feita na tela depois do 21 é substituída nestes doze títulos] → O catálogo desta change é o texto pedido. O histórico registra a troca. SOP fora desta lista não é tocado.
- [Checklist aberto do SOP 5 perde o vínculo com o passo] → Só esse SOP troca ids, porque a lista mudou de tamanho e de significado. Os outros conservam o id.
- [Alguém roda só o 21 atualizado num banco já migrado] → O early-return continua; o 23 é obrigatório no runbook (`CLAUDE.md`, ao lado do 21).
- [Rollback do texto] → O texto anterior fica no git, no 21 de antes deste commit. Reverter é um script inverso. Não rebaixar a versão se já existir `ExecucaoSop.versaoSop` 2.1.0 ou 1.1.0.

## Migration Plan

1. Atualizar o JSON do 21 e adicionar o 23, idempotente, na mesma transação por SOP (passos + versão + histórico).
2. Ajustar o resumo em `sem-tracao.ts` e o teste da frase.
3. No VPS, rodar o 23 depois do 21, antes do merge que assume o texto novo. Registrar essa ordem em `CLAUDE.md`.
4. Conferir no banco: um SOP por título, versões 2.1.0 / 1.1.0, SOP 5 com 5 passos, rotinas ainda em rascunho, execuções antigas intactas.

## Open Questions

Nenhuma. Status, gatilho e limiares numéricos ficam de fora de propósito.
