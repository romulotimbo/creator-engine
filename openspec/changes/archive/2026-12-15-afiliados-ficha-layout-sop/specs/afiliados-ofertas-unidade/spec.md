## ADDED Requirements

### Requirement: Ficha edita o bloco Radar no lugar
No resumo da ficha, quando existe `OfertaDecisao`, o bloco Radar SHALL oferecer editar. A ação SHALL abrir o mesmo formulário de cadastro/edição do Radar (`ModalOfertaForm`) com os dados desta oferta, sem navegar para `/afiliados/radar`. Salvar SHALL usar o `PATCH` já existente e SHALL recarregar a ficha. Oferta com `statusDecisao = EM_EXECUCAO` SHALL continuar sem poder mudar esse status nesse formulário. A ficha SHALL NOT oferecer importar CSV, criar outra oferta nem abrir domínios problemáticos.

#### Scenario: Editar a oferta que está aberta
- **WHEN** o operador clica em editar no bloco Radar da ficha da Pineal XT
- **THEN** o formulário abre com os dados dessa oferta e a URL continua em `/afiliados/ofertas/{id}`

#### Scenario: Salvar atualiza o resumo
- **WHEN** o operador altera o EPC no formulário e salva
- **THEN** o bloco Radar da ficha mostra o EPC novo e o score é recalculado como no Radar

#### Scenario: Oferta em execução não muda de status no Radar
- **WHEN** o operador edita uma oferta `EM_EXECUCAO` pela ficha
- **THEN** o controle de `statusDecisao` permanece somente leitura, como no formulário do Radar

#### Scenario: CSV não está na ficha
- **WHEN** o operador está na ficha de uma oferta
- **THEN** a página não oferece importar CSV

### Requirement: Ficha edita o bloco Operação no lugar
Quando existe `ProdutoAfiliado`, o bloco Operação SHALL editar status, comissão, budget de teste, CPA breakeven, início do teste, domínio, landing, checkout e critérios de pausa e de escala, pelo mesmo `PUT` da página do produto. Esses campos SHALL NOT ser gravados na `OfertaDecisao`. A página do produto SHALL continuar existindo. Criar campanha a partir da ficha SHALL seguir o fluxo já existente e, ao persistir, SHALL abrir a ficha da campanha criada.

#### Scenario: Comissão do produto não altera a do Radar
- **WHEN** o operador grava a comissão do bloco Operação como 77,41 e a comissão do Radar é 154,61
- **THEN** `ProdutoAfiliado.comissaoValor` fica 77,41 e `OfertaDecisao.comissaoValor` permanece 154,61

#### Scenario: Landing gravada no produto
- **WHEN** o operador informa a URL de landing no bloco Operação e salva
- **THEN** `ProdutoAfiliado.linkLanding` é atualizado e o bloco mostra o link

### Requirement: Converter oferta sem sair da ficha
Quando a ficha tem `OfertaDecisao` e ainda não tem produto, SHALL oferecer a conversão Go! com o mesmo modal de migração do Radar. Concluir SHALL criar o produto como o Go! do Radar já faz e SHALL recarregar a ficha já com o bloco Operação.

#### Scenario: Go! na ficha sem produto
- **WHEN** o operador converte a oferta pelo estado vazio da ficha, escolhe a conta e confirma
- **THEN** o produto é criado, a oferta fica `EM_EXECUCAO` e a ficha passa a mostrar o bloco Operação
