# afiliados-ofertas-unidade Specification

## Purpose
Oferta (OfertaDecisao + ProdutoAfiliado + campanhas) como unidade de gestão na UI, com fase derivada, navegação em 3 abas e ficha com abas.
## Requirements
### Requirement: Navegação em três abas
O módulo SHALL ter as abas Painel, Ofertas e Configuração. Radar, Catálogo, Fila, Não-reconciliados e fichas de campanha SHALL continuar acessíveis pelas URLs atuais.

#### Scenario: Link antigo
- **WHEN** o operador abre `/afiliados/radar`
- **THEN** a página carrega e a aba Ofertas aparece ativa

### Requirement: Oferta como unidade com fase derivada
A UI SHALL tratar `OfertaDecisao` + seu `ProdutoAfiliado` + campanhas como uma Oferta, com fase derivada (Garimpo, Análise, Aprovada, Teste, Escala, Pausada, Encerrada, Descartada) sem campo persistido. Produto sem oferta no Radar SHALL aparecer como oferta própria.

#### Scenario: Produto com campanha escalando
- **WHEN** o produto tem uma campanha ESCALANDO e outra TESTANDO
- **THEN** a fase da oferta é Escala

### Requirement: Ficha da oferta
`/afiliados/ofertas/[id]` SHALL ter abas Resumo, Campanhas, Vendas, Decisões, SOPs e Histórico; o Histórico SHALL unir decisões do Radar, status do produto e das campanhas, ajustes, itens da Fila resolvidos e execuções de SOP em ordem cronológica.

#### Scenario: Linha do tempo
- **WHEN** a oferta teve uma pausa automática e um ajuste de CPA
- **THEN** ambos aparecem no Histórico com data e origem

### Requirement: Tabela de ofertas com busca, ordenação e colunas
A lista `/afiliados/ofertas` SHALL permitir buscar por nome, rede, vertical ou geo; ordenar por qualquer coluna (clique alterna crescente/decrescente, vazios sempre no fim); e escolher as colunas visíveis entre os campos do Radar e da operação. A escolha de colunas SHALL ser guardada no navegador por grupo, com padrão diferente por grupo e opção de restaurar o padrão.

#### Scenario: Ocultar coluna
- **WHEN** o operador desmarca "Score" no grupo Todas e recarrega a página
- **THEN** a coluna continua oculta no grupo Todas e o grupo Garimpo & Análise mantém seu padrão
