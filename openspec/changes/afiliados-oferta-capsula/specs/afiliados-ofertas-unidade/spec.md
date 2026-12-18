## MODIFIED Requirements

### Requirement: Ficha da oferta
`/afiliados/ofertas/[id]` SHALL ter abas Resumo, Campanhas, Vendas, Decisões, SOPs e Histórico; o Histórico SHALL unir decisões do Radar, status do produto e das campanhas, ajustes, itens da Fila resolvidos e execuções de SOP em ordem cronológica. A ficha SHALL funcionar como cápsula: cabeçalho da oferta (nome, fase, status do produto, ações Editar radar / Editar operação / + Campanha), faixa de números da oferta (gasto, comissão aprovada, ROI confirmado, decisões abertas) e barra de abas SHALL permanecer visíveis em todas as abas e também quando uma campanha da oferta está aberta dentro dela.

#### Scenario: Linha do tempo
- **WHEN** a oferta teve uma pausa automática e um ajuste de CPA
- **THEN** ambos aparecem no Histórico com data e origem

#### Scenario: Moldura persiste ao trocar de aba
- **WHEN** o operador está na aba Vendas e clica em Decisões
- **THEN** cabeçalho, ações e números da oferta continuam na tela e só o conteúdo da aba muda

#### Scenario: Ações da oferta com campanha aberta
- **WHEN** o operador está com uma campanha aberta dentro da oferta e clica em Editar operação
- **THEN** o formulário de operação do produto abre sem sair da campanha e, ao salvar, os números da oferta são recarregados

## ADDED Requirements

### Requirement: Campanha aberta dentro da cápsula da oferta
Abrir uma campanha a partir da oferta SHALL exibi-la em `/afiliados/ofertas/[id]/campanhas/[campanhaId]`, dentro da cápsula, com a aba Campanhas ativa. A visão SHALL mostrar um trilho "Campanhas › nome da campanha" que volta à lista de campanhas da oferta e, quando a oferta tem mais de uma campanha, um seletor rotulado que lista as campanhas da oferta (nome e status) e navega para a escolhida sem sair da cápsula. A faixa de números SHALL mostrar, com a campanha aberta, os números da oferta e, ao lado, gasto, comissão aprovada e ROI da campanha com a parcela do gasto da campanha no gasto total da oferta.

#### Scenario: Abrir campanha pela aba Campanhas
- **WHEN** o operador clica numa campanha na aba Campanhas da oferta
- **THEN** a URL vira `/afiliados/ofertas/{id}/campanhas/{campanhaId}`, a ficha da campanha aparece abaixo da cápsula e a aba Campanhas fica marcada como atual

#### Scenario: Trocar de campanha pelo seletor
- **WHEN** a oferta tem 3 campanhas e o operador escolhe outra no seletor
- **THEN** a ficha da campanha escolhida substitui a anterior e cabeçalho, abas e números da oferta não mudam

#### Scenario: Oferta com uma só campanha
- **WHEN** a oferta tem 1 campanha e ela está aberta
- **THEN** o trilho aparece e o seletor de campanhas não aparece

#### Scenario: Números da campanha ao lado dos da oferta
- **WHEN** a oferta gastou US$ 400 no total e a campanha aberta gastou US$ 100
- **THEN** a faixa mostra o gasto da oferta (US$ 400), o gasto da campanha (US$ 100) e a parcela de 25%

#### Scenario: Voltar para a oferta
- **WHEN** o operador, com uma campanha aberta, clica no trilho "Campanhas" ou em outra aba
- **THEN** a visão volta para a aba correspondente da oferta em `/afiliados/ofertas/{id}`

#### Scenario: Nova campanha abre dentro da cápsula
- **WHEN** o operador cria uma campanha pelo botão + Campanha da oferta
- **THEN** após salvar ele é levado a `/afiliados/ofertas/{id}/campanhas/{novaId}`

#### Scenario: Gravar na campanha atualiza a oferta
- **WHEN** o operador registra um gasto acumulado na campanha aberta
- **THEN** o gasto e o ROI da oferta na faixa de números refletem o novo valor sem recarregar manualmente
