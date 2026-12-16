## ADDED Requirements

### Requirement: Catálogo com busca, ordenação e colunas
A lista em `/afiliados/produtos` SHALL buscar por nome, rede e vertical, ordenar por qualquer coluna visível (clique alterna crescente/decrescente, vazios sempre no fim) e escolher colunas, com a preferência guardada no navegador. O nome de um produto com `ofertaDecisaoId` SHALL abrir `/afiliados/ofertas/{ofertaDecisaoId}`. Produto sem oferta SHALL abrir a página do produto. A sub-lista de campanhas e o link para a ficha da campanha SHALL permanecer.

#### Scenario: Nome do produto abre a ficha da oferta
- **WHEN** o operador clica no nome de um produto que veio de uma oferta do Radar
- **THEN** a aplicação abre a ficha dessa oferta

#### Scenario: Produto sem Radar abre a página do produto
- **WHEN** o operador clica no nome de um produto com `ofertaDecisaoId` nulo
- **THEN** a aplicação abre `/afiliados/produtos/{id}`

#### Scenario: Colunas do catálogo sobrevivem ao recarregar
- **WHEN** o operador oculta uma coluna e recarrega `/afiliados/produtos`
- **THEN** a coluna continua oculta
