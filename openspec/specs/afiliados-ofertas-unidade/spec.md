# afiliados-ofertas-unidade Specification

## Purpose
Oferta (OfertaDecisao + ProdutoAfiliado + campanhas) como unidade de gestão na UI, com fase derivada, navegação em 3 abas e ficha com abas.
## Requirements
### Requirement: Navegação em três abas
O módulo SHALL ter as abas Painel, Ofertas e Configuração. Radar, Catálogo, Fila, Não-reconciliados e fichas de campanha SHALL continuar acessíveis pelas URLs atuais.

#### Scenario: Link antigo do Radar
- **WHEN** o operador abre `/afiliados/radar`, `/afiliados/produtos` ou `/afiliados/campanhas`
- **THEN** a página carrega e a aba Ofertas aparece ativa

#### Scenario: Fila mantém a aba Painel
- **WHEN** o operador abre `/afiliados/fila` ou `/afiliados/nao-reconciliados`
- **THEN** a aba Painel aparece ativa

#### Scenario: Nova conta mantém a aba Configuração
- **WHEN** o operador abre `/afiliados/nova`
- **THEN** a aba Configuração aparece ativa

### Requirement: Oferta como unidade com fase derivada
A UI SHALL tratar `OfertaDecisao` + seu `ProdutoAfiliado` + campanhas como uma Oferta, com fase derivada sem campo persistido. Produto sem oferta no Radar SHALL aparecer como oferta própria; o id da linha e da ficha é o da `OfertaDecisao` ou, no produto órfão, o do produto.

Com produto, nesta ordem: alguma campanha `ESCALANDO` → Escala; senão alguma `TESTANDO` → Teste; senão produto `ARQUIVADO` → Encerrada; senão produto `PAUSADO` → Pausada; senão, produto `ATIVO` sem nenhuma campanha → Aprovada; senão (já teve campanha e nenhuma está no ar) → Pausada.

Sem produto, a fase segue `statusDecisao`: `GARIMPO` → Garimpo; `ANALISE` → Análise; `APROVADO_TESTE` e `EM_EXECUCAO` → Aprovada; `PAUSADO` → Pausada; `DESCARTADO` → Descartada; valor desconhecido → Garimpo.

#### Scenario: Produto com campanha escalando
- **WHEN** o produto tem uma campanha ESCALANDO e outra TESTANDO
- **THEN** a fase da oferta é Escala

#### Scenario: Ativo que já teve campanha e não tem nenhuma no ar
- **WHEN** o produto está ATIVO e as campanhas estão só PAUSADO ou ENCERRADO
- **THEN** a fase é Pausada, não Encerrada

#### Scenario: Ativo que nunca teve campanha
- **WHEN** o produto está ATIVO e não tem campanha
- **THEN** a fase é Aprovada

#### Scenario: Oferta em execução ainda sem produto
- **WHEN** `statusDecisao` é EM_EXECUCAO e não há produto ligado
- **THEN** a fase é Aprovada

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

