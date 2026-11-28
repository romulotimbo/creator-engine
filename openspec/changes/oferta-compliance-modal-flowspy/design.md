## Context

O modal de oferta (`ModalOfertaForm`) persiste `observacoes` no mesmo submit do restante da ficha. Hoje o campo **Observações / Análise de Compliance** usa `textarea` com `rows={2}` — insuficiente para notas de compliance extensas.

O módulo Afiliados já tem `ObservacoesEditorModal` + `ObservacoesEntry` para campanha e produto: modal amplo (`rows={18}`, `minHeight: 320`), texto puro, botão de entrada com preview. Persistência é feita no `onSave` do modal (API própria). No formulário de oferta, a persistência continua sendo o **Salvar** da oferta.

`discoverySource` é validado via `discoverySourceEnum` em `src/lib/afiliados.ts` com seis valores; o select do formulário itera `DISCOVERY_SOURCE_LABELS`. O Radar monta filtro de origem a partir dos valores presentes nas ofertas + labels.

## Goals / Non-Goals

**Goals:**

- Área inline visivelmente maior para compliance (mais linhas / altura mínima).
- Modal dedicado para edição confortável do mesmo estado React (`observacoes`), fechando com rascunho aplicado ao form (sem POST separado só para observações).
- `flowspy` aceito na API e visível como **FlowSpy** na UI.

**Non-Goals:**

- Modal com persistência imediata no servidor (padrão campanha/produto).
- Editor rich text, anexos ou checklist de compliance estruturado.
- Lógica de negócio ou score derivado de `discoverySource`.
- Alterar `prisma/schema.prisma` ou SQL de prod.

## Decisions

### 1. Sincronização modal ↔ formulário

**Decisão:** O modal edita o mesmo state `observacoes`; **Salvar** no modal apenas atualiza o rascunho e fecha. O operador ainda usa o botão principal **Salvar oferta** para persistir.

**Alternativa rejeitada:** PATCH parcial só de `observacoes` — inconsistente com o restante do form e duplicaria loading/erro.

### 2. Reuso de `ObservacoesEditorModal`

**Decisão:** Reutilizar o componente, passando `onSave` que chama `setObservacoes` + `setComplianceModalOpen(false)`. Adicionar props opcionais `maxWidth` (default inalterado) e `textareaMinHeight` / `rows` para o preset “quase tela cheia” (ex.: `maxWidth="min(96vw, 72rem)"`, `minHeight: "70vh"`, `rows={24}`).

**Alternativa rejeitada:** Copiar markup do modal só em `modal-oferta-form.tsx` — duplicação desnecessária.

### 3. Entrada na UI

**Decisão:** Manter textarea inline ampliado e, na mesma seção, botão secundário **“Expandir”** (ícone opcional `Maximize2` ou texto, alinhado ao tema inline do form).

**Alternativa rejeitada:** Substituir textarea por só `ObservacoesEntry` (preview + abrir) — remove edição rápida inline que o operador já usa.

### 4. FlowSpy

**Decisão:** Chave canônica `flowspy` (snake_case como os demais); rótulo UI **FlowSpy**. Incluir em `discoverySourceEnum`, `DISCOVERY_SOURCE_LABELS`, e no teste `discoverySourceEnum` em `afiliados.test.ts`. O filtro dinâmico do Radar passa a listar FlowSpy quando existir oferta com esse valor; ofertas novas podem selecionar fixo no select.

**Alternativa rejeitada:** `FLOWSPY` em maiúsculas — quebra padrão dos outros valores.

## Risks / Trade-offs

- [Modal aninhado dentro do modal de oferta] → Modal já usa portal em `document.body`; z-index do overlay deve permanecer acima do painel da oferta (verificar `ce-modal-overlay` no CSS existente).
- [Operador acha que Salvar no modal grava no banco] → Rótulo do botão no contexto oferta: **“Aplicar”** ou manter **“Salvar”** com subtítulo no header “alterações vão com a oferta”.
- [Valores antigos `outro` usados para FlowSpy] → Sem migração automática; operador pode reclassificar manualmente.

## Migration Plan

Deploy só de frontend + validação Zod: sem SQL. Rollback = revert do deploy.

## Open Questions

- Nenhuma bloqueante — densidade exata do textarea inline (ex. 8 vs 10 rows) fica a critério do implementador desde que “significativamente” maior que 2 linhas.