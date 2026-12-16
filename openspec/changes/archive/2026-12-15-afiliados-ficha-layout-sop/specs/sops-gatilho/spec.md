## ADDED Requirements

### Requirement: SOP de afiliado não pede persona
Executar um SOP com categoria `AFILIADOS` SHALL NOT pedir persona, nem na biblioteca `/sops` nem na ficha da oferta, e SHALL gravar `personaUsada` nulo. SOP de outra categoria SHALL continuar oferecendo a persona. A coluna `personaUsada` SHALL permanecer. Execução já gravada com slug SHALL continuar exibindo esse slug.

#### Scenario: Executar SOP de afiliado na biblioteca
- **WHEN** o operador executa em `/sops` um SOP da categoria Afiliados
- **THEN** o modal não mostra seletor de persona e a execução fica com `personaUsada` nulo

#### Scenario: SOP de onboarding ainda pede persona
- **WHEN** o operador executa em `/sops` um SOP de categoria Onboarding
- **THEN** o modal oferece a persona e grava o slug escolhido

#### Scenario: Execução antiga conserva o slug
- **WHEN** uma execução de SOP de afiliado já tem `personaUsada` preenchido
- **THEN** o histórico mostra esse slug
