## ADDED Requirements

### Requirement: Ações de lote no cabeçalho do Radar
A página `/afiliados/radar` SHALL oferecer no cabeçalho importar CSV, criar oferta e domínios problemáticos. Essas ações SHALL NOT aparecer na ficha da oferta nem no Painel.

#### Scenario: Importar CSV a partir do Radar
- **WHEN** o operador abre `/afiliados/radar` e aciona importar CSV
- **THEN** o modal de importação existente abre nessa página

#### Scenario: Painel não é o lugar do CSV
- **WHEN** o operador está no Painel
- **THEN** a página não oferece importar CSV

## MODIFIED Requirements

### Requirement: Tabela do Radar com colunas promovidas e toggle de visibilidade
A tabela do Radar SHALL expor, além das colunas atuais (Nome, Redes, Score, EPC, Comissão, Refund, Tendência 30d, CPC Ads, Status), as colunas: `completudeDados` (badge próprio, não embutido no Score), `vertical`, `geoPrioritario` com contagem de `geosPermitidos`, `volumeBuscaMensal`, `brandBiddingPermitido` (ícone), `nextReviewAt`, `diasDesdeCriacao` (idade a partir de `createdAt`), `saturacaoAfiliados`, `discoverySource`. O operador SHALL poder ligar/desligar colunas; a preferência persiste em `localStorage`. Completude, Score, Vertical, Geo, Volume, Brand bidding e Próxima revisão SHALL iniciar visíveis; Idade, Saturação e Origem SHALL iniciar ocultas.

A tabela SHALL buscar por nome, rede, vertical e geo, e SHALL ordenar por qualquer coluna visível. O clique alterna crescente e decrescente. Valores vazios SHALL ficar sempre no fim. Clicar no nome da oferta SHALL abrir `/afiliados/ofertas/{id}`. Excluir e Go! SHALL continuar disponíveis na linha. O widget de estatística SHALL ser uma faixa compacta acima da tabela, não um painel que ocupe o lugar da lista.

#### Scenario: Completude como coluna própria
- **WHEN** uma oferta tem `completudeDados = PARCIAL`
- **THEN** a tabela mostra um badge dedicado de completude — o texto não fica só dentro da célula de Score

#### Scenario: Geo com contagem
- **WHEN** `geoPrioritario = "DE"` e `geosPermitidos = ["DE","FR","UK"]`
- **THEN** a célula de geo exibe o prioritário e a contagem `3` (ou equivalente visível sem abrir a ficha)

#### Scenario: Toggle oculta coluna
- **WHEN** o operador desliga a coluna `volumeBuscaMensal`
- **THEN** a coluna desaparece da tabela e a preferência sobrevive a um reload da página

#### Scenario: Volume baixo visível sem abrir ficha
- **WHEN** `volumeBuscaMensal = 120` e a coluna está visível
- **THEN** o valor aparece na linha da oferta

#### Scenario: Busca por nome
- **WHEN** o operador busca "Pineal"
- **THEN** a tabela mostra só ofertas cujo nome, rede, vertical ou geo contém esse texto

#### Scenario: Vazio vai para o fim
- **WHEN** o operador ordena por volume e uma oferta não tem `volumeBuscaMensal`
- **THEN** essa oferta fica depois das que têm volume, tanto na ordem crescente quanto na decrescente

#### Scenario: Nome abre a ficha
- **WHEN** o operador clica no nome da oferta na tabela do Radar
- **THEN** a aplicação abre `/afiliados/ofertas/{id}` dessa oferta
