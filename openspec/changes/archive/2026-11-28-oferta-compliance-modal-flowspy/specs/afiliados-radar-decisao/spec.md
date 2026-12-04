## ADDED Requirements

### Requirement: Observações de compliance com área ampliada e modal expandido
No formulário de cadastro/edição de `OfertaDecisao` (modal do Radar), o campo **Observações / Análise de Compliance** (`observacoes`) SHALL ter área de edição inline significativamente maior que o padrão atual de duas linhas (múltiplas linhas visíveis e redimensionamento vertical). O formulário SHALL oferecer ação explícita para abrir um modal de edição ampliado (quase tela cheia) do mesmo texto. O modal SHALL editar o rascunho do formulário; persistência no banco SHALL ocorrer apenas quando o operador salvar a oferta pelo fluxo existente do formulário.

#### Scenario: Textarea inline ampliado
- **WHEN** o operador abre criar ou editar oferta no Radar
- **THEN** o campo Observações / Análise de Compliance exibe área de texto visivelmente maior que duas linhas

#### Scenario: Abrir modal expandido
- **WHEN** o operador clica em expandir/ abrir edição ampliada das observações de compliance
- **THEN** um modal grande abre com o conteúdo atual do campo para edição

#### Scenario: Rascunho sincronizado sem persistência isolada
- **WHEN** o operador altera o texto no modal expandido e confirma/aplica no modal
- **THEN** o valor aparece no textarea inline e no payload do próximo salvamento da oferta, sem endpoint dedicado só para observações

#### Scenario: Cancelar modal preserva rascunho anterior
- **WHEN** o operador abre o modal, edita e fecha/cancela sem aplicar (se a UI oferecer cancelar)
- **THEN** o rascunho do formulário permanece o que estava antes de abrir o modal