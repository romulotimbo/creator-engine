## ADDED Requirements

### Requirement: Limiares do Painel Hoje
O sistema SHALL reconhecer as chaves `afiliados.limiteOfertasEmTeste` (inteiro ≥ 1, padrão 5), `afiliados.comissaoAltaUsd` (número > 0, padrão 170) e `afiliados.syncAtrasoHoras` (número > 0, padrão 26), editáveis em Configuração → Limiares, com os mesmos defaults quando a chave não estiver semeada. `afiliados.comissaoMinimaUsd` SHALL continuar sendo o piso do SOP 1; o badge de comissão alta NÃO SHALL reutilizar esse piso.

#### Scenario: Limite padrão da carteira
- **WHEN** `afiliados.limiteOfertasEmTeste` não foi semeada e há 5 ofertas em Teste
- **THEN** o Radar trata a carteira como cheia (5/5)

#### Scenario: Comissão alta configurável
- **WHEN** o operador grava `afiliados.comissaoAltaUsd = 180` e a oferta tem comissão 177
- **THEN** o badge de comissão alta não aparece nessa oferta
