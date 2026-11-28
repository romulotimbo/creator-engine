## 1. Validação e labels (FlowSpy)

- [x] 1.1 Adicionar `flowspy` em `discoverySourceEnum` e `DISCOVERY_SOURCE_LABELS` (`FlowSpy`) em `src/lib/afiliados.ts`
- [x] 1.2 Atualizar `src/lib/afiliados.test.ts`: aceitar `flowspy`; manter rejeição de valores inválidos
- [x] 1.3 Conferir que create/update de oferta persistem `discoverySource = "flowspy"` (smoke manual ou teste existente do schema)

## 2. Modal de compliance na oferta

- [x] 2.1 Ampliar textarea inline em `modal-oferta-form.tsx` (ex.: mais `rows`, `minHeight`, `resize: vertical`)
- [x] 2.2 Adicionar botão **Expandir** / edição ampliada na seção Observações / Análise de Compliance
- [x] 2.3 Estender `ObservacoesEditorModal` com props opcionais de tamanho (`maxWidth`, altura mínima do textarea) OU wrapper equivalente
- [x] 2.4 Integrar modal: state local, `onSave` atualiza `observacoes` do form e fecha; sem PATCH isolado
- [x] 2.5 Ajustar copy do header/botão do modal para deixar claro que a oferta ainda precisa ser salva no formulário principal

## 3. Verificação

- [x] 3.1 No Radar: criar/editar oferta — texto longo no campo inline e no modal; salvar e reabrir — texto persistido
- [x] 3.2 Selecionar Origem **FlowSpy**; salvar; filtro/coluna Origem exibe **FlowSpy**
- [x] 3.3 Rodar `npm test` (pelo menos `src/lib/afiliados.test.ts`)