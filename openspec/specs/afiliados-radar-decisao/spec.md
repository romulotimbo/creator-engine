# afiliados-radar-decisao Specification

## Purpose
Especificação do Radar de Ofertas de Afiliados e Fluxo de Decisão/Migração para Campanhas em Contas de Tráfego.
## Requirements
### Requirement: Cadastro e Gestão de OfertaDecisao
O sistema MUST permitir o cadastro, edição e visualização de ofertas de afiliados em fase de análise de oportunidade, armazenando métricas de redes de afiliados, métricas do Google Ads e informações de compliance.

#### Scenario: Cadastro manual de nova oferta
- **WHEN** o usuário envia o formulário de cadastro de oferta informando nome, plataformas, comissão, EPC e métricas do Google Ads
- **THEN** o sistema salva o registro em `OfertaDecisao`, calcula o score inicial e define o status de completude dos dados.

#### Scenario: Atualização de métricas do Google Ads
- **WHEN** o usuário edita os campos de CPC Mínimo/Máximo, Volume de Buscas e Brand Bidding em uma oferta existente
- **THEN** o sistema atualiza a oferta, recalcula o score de priorização e marca a completude de dados como `COMPLETO` se as informações de leilão e rede estiverem preenchidas.

### Requirement: Importação em Lote via CSV com Upsert
O sistema MUST disponibilizar um endpoint e interface para upload de arquivos CSV de ofertas (compatível com a estrutura de `produtos.csv`), realizando a limpeza automática de caracteres de moeda (`$`), percentuais (`%`), split de plataformas e execução de Upsert por nome da oferta.

#### Scenario: Importação com sucesso de produtos.csv
- **WHEN** o usuário faz upload de um arquivo CSV contendo dados de ofertas (ex: LipoBliss, Gluco6, Nerve Fresh)
- **THEN** o sistema sanitiza os valores numericos e insere ou atualiza cada `OfertaDecisao` no banco de dados sem remover dados manuais de Google Ads previamente cadastrados.

#### Scenario: Tratamento de campos vazios ou parciais no CSV
- **WHEN** o CSV possui campos numéricos vazios ou nulos (ex: `trafficGrowth60` ou `refund_rate` em branco)
- **THEN** o sistema armazena o valor como `null` e classifica a oferta como `PARCIAL` ou `INCOMPLETO`, aplicando a penalidade correspondente no score.

### Requirement: Cálculo Automático de Score de Priorização
O sistema MUST calcular dinamicamente uma pontuação de 0 a 100 para cada oferta com base no EPC normalizado, baixa taxa de refund, tendência de tráfego (30d/60d/90d), valor de comissão e completude dos dados.

#### Scenario: Recálculo de score ao alterar dados
- **WHEN** os dados de uma oferta são alterados via formulário ou importação de CSV
- **THEN** o sistema executa o algoritmo de scoring e atualiza a coluna `scoreCalculado` do registro.

### Requirement: Fluxo de Migração Go para Conta de Tráfego
O sistema MUST permitir que uma oferta aprovada no Radar ("Go!") seja associada a uma `ContaTrafego`, criando automaticamente um registro de `ProdutoAfiliado` (com chave estrangeira `ofertaDecisaoId`), vinculando-o em `ContaTrafegoProduto`, alterando o status da oferta para `EM_EXECUCAO` e registrando o motivo em `DecisionLogOferta`. `OfertaDecisao.statusDecisao = EM_EXECUCAO` SHALL ser terminal: nenhum fluxo SHALL mover a oferta de volta para `GARIMPO`/`ANALISE`/`APROVADO_TESTE` depois da conversão. `PAUSADO`/`DESCARTADO` SHALL permanecer válidos apenas antes da conversão (pré-`EM_EXECUCAO`). Keep/kill e pausa reversível pós-conversão vivem em `Campanha.status` e `ProdutoAfiliado.status`, nunca em `OfertaDecisao`.

#### Scenario: Aprovação e criação de campanha em conta de tráfego
- **WHEN** o usuário aciona a ação "Go! Criar Campanha", escolhe a conta de tráfego de destino e digita a justificativa
- **THEN** o sistema gera o `ProdutoAfiliado` vinculado, cria a entrada em `ContaTrafegoProduto`, atualiza a oferta para `EM_EXECUCAO` e cria o histórico no `DecisionLogOferta`

#### Scenario: Tentativa de reverter oferta convertida
- **WHEN** qualquer fluxo tenta mudar `statusDecisao` de uma `OfertaDecisao` já `EM_EXECUCAO` para `PAUSADO` ou `DESCARTADO`
- **THEN** o sistema rejeita — o diagnóstico keep/kill pós-conversão vive em `Campanha.status`/`motivoEncerramento`, e a pausa reversível do teste vive em `ProdutoAfiliado.status` / `Campanha.status`

### Requirement: Leitura de tráfego na oferta convertida
Para `OfertaDecisao` com `statusDecisao = EM_EXECUCAO` e produto vinculado, o Radar SHALL expor uma leitura derivada (não persistida, não é `statusDecisao`): gasto e budget do produto; se existe campanha `TESTANDO` ou `ESCALANDO` (`NO_AR`) ou não (`SEM_TRAFEGO`); `ProdutoAfiliado.status`. A linha SHALL manter o badge `EM_EXECUCAO`. A leitura SHALL oferecer atalho para o produto no catálogo e, quando houver campanha, para a ficha.

#### Scenario: Oferta convertida com produto pausado
- **WHEN** a oferta está `EM_EXECUCAO`, o produto está `PAUSADO` e não há campanha `TESTANDO`/`ESCALANDO`
- **THEN** o Radar mostra gasto real, `SEM_TRAFEGO`, produto pausado, e NÃO oferece alterar `statusDecisao` para `PAUSADO` ou `DESCARTADO`

#### Scenario: Oferta convertida com produto aberto sem tráfego
- **WHEN** a oferta está `EM_EXECUCAO`, o produto está `ATIVO` e todas as campanhas estão `PAUSADO` ou `ENCERRADO`
- **THEN** o Radar mostra gasto real, `SEM_TRAFEGO`, produto aberto (pode criar campanha no catálogo)

#### Scenario: Oferta convertida com campanha no ar
- **WHEN** a oferta está `EM_EXECUCAO` e existe campanha `TESTANDO` ou `ESCALANDO`
- **THEN** o Radar mostra `NO_AR` e o gasto/budget do produto

### Requirement: Modal de oferta convertida não oferece pausar nem descartar
O formulário de edição de uma `OfertaDecisao` já `EM_EXECUCAO` SHALL NOT permitir selecionar `PAUSADO`, `DESCARTADO`, nem qualquer status anterior à conversão. Campos de métrica da oferta permanecem editáveis.

#### Scenario: Editar oferta em execução
- **WHEN** o operador abre Editar numa oferta `EM_EXECUCAO`
- **THEN** o controle de `statusDecisao` está somente leitura (ou omitido) em `EM_EXECUCAO` e gravar outros campos não tenta mudar o status

### Requirement: Interface de Navegação por Abas no Módulo Afiliados
O sistema MUST oferecer navegação por abas na seção `/afiliados`, permitindo alternar facilmente entre `Contas de Tráfego`, `Radar de Ofertas` e `Catálogo de Produtos`, nessa ordem da esquerda para a direita. A entrada padrão do módulo (sidebar) MUST ser Contas de tráfego em `/afiliados`.

#### Scenario: Alternar para aba Radar de Ofertas
- **WHEN** o usuário acessa `/afiliados` e clica na aba `Radar de Ofertas`
- **THEN** o sistema exibe a tabela comparativa com filtros por status/rede, ordenação por score/EPC/CPC e o painel de alocação de capital para testes.

#### Scenario: Entrada pela sidebar nas Contas
- **WHEN** o usuário abre o módulo Afiliados pela sidebar
- **THEN** a aba Contas de tráfego está selecionada e a lista de contas é a view inicial

### Requirement: Score and scoreBreakdown are always computed, never directly editable
`OfertaDecisao.scoreCalculado` e `scoreBreakdown` SHALL ser sempre recalculados no servidor a cada update relevante do `OfertaDecisao` (qualquer campo que influencie o score: `epcRede`, `refundPct`, `tendenciaTrafego30d`, `comissaoValor`, `cpcMedioEsperado`, `volumeBuscaMensal`, `completudeDados`). Esses campos NUNCA são editáveis diretamente via API.

#### Scenario: Score recalculated on relevant field update
- **WHEN** o operador atualiza `epcRede` de uma oferta via formulário
- **THEN** o servidor recalcula `scoreCalculado` e `scoreBreakdown` antes de persistir, sem que o operador informe o score

#### Scenario: Score not recalculated on irrelevant field update
- **WHEN** o operador atualiza apenas `observacoes` de uma oferta
- **THEN** o score NÃO precisa ser recalculado — mas pode ser, por simplicidade, sem dano

#### Scenario: Direct score edit rejected
- **WHEN** uma request inclui `scoreCalculado: 99` no body
- **THEN** o campo é ignorado (stripped) antes de persistir — o valor calculado prevalece

### Requirement: Score clamped to [0, 100]
O `scoreCalculado` final SHALL sempre estar no intervalo [0, 100], mesmo que a soma bruta (`rawTotal`) seja negativa ou superior a 100.

#### Scenario: Negative raw score clamped to 0
- **WHEN** a soma bruta dos fatores resulta em -15 (ex: oferta com todos os indicadores ruins e dados incompletos)
- **THEN** `scoreCalculado = 0` (não -15)

#### Scenario: Raw score above 100 clamped to 100
- **WHEN** a soma bruta resulta em 105
- **THEN** `scoreCalculado = 100` (não 105)

### Requirement: Percentage fields use 0–100 scale
Todos os campos de porcentagem em `OfertaDecisao` SHALL usar escala 0–100 (não 0–1): `refundPct`, `tendenciaTrafego30d`, `tendenciaTrafego60d`, `tendenciaTrafego90d`, `bounceRate`, e quaisquer campos de `ctr`, `cvr`, `realRoi` futuros.

#### Scenario: refundPct stored as 0-100
- **WHEN** o operador informa `refundPct = 8.85` (representando 8,85%)
- **THEN** o valor `8.85` é persistido diretamente — sem multiplicação por 100 ou divisão por 100

#### Scenario: Score calculation uses 0-100 scale internally
- **WHEN** `refundPct = 8.85` e o score é calculado
- **THEN** a fórmula usa `(100 - 8.85) / 100 * peso` para normalizar o refund — não `(1 - 8.85) * peso`

### Requirement: Aba Contas de tráfego à esquerda e entrada do módulo
O `AfiliadosMainNav` SHALL listar as abas nesta ordem: Contas de tráfego (`/afiliados`), Radar (`/afiliados/radar`), Catálogo de Produtos (`/afiliados/produtos`). O item Afiliados da sidebar SHALL abrir `/afiliados` com a aba Contas de tráfego selecionada. Rotas existentes não mudam; não há redirect de `/afiliados` para o Radar.

#### Scenario: Ordem visual das abas
- **WHEN** o operador está em qualquer tela do módulo com `AfiliadosMainNav`
- **THEN** o primeiro botão à esquerda é Contas de tráfego, depois Radar, depois Catálogo

#### Scenario: Clique na sidebar
- **WHEN** o usuário autenticado clica em Afiliados na sidebar
- **THEN** a aplicação navega para `/afiliados` (lista de ContaTrafego) e a aba Contas de tráfego aparece selecionada

#### Scenario: Radar continua acessível pela aba
- **WHEN** o operador clica na aba Radar
- **THEN** a aplicação mostra `/afiliados/radar` sem alterar a URL de Contas

### Requirement: Priorização por curva de demanda de busca
O sistema SHALL gerar `ItemFila` de priorização de `OfertaDecisao` a partir da regra de curva ascendente (capability `afiliados-termo-demanda`), visível na tabela do Radar.

#### Scenario: Item de priorização visível no Radar
- **WHEN** a regra de curva ascendente gera um `ItemFila` para uma `OfertaDecisao` em `GARIMPO`/`ANALISE`
- **THEN** a tabela do Radar exibe um indicador de prioridade para aquela oferta

### Requirement: Campos de análise na OfertaDecisao ainda ausentes
`OfertaDecisao` SHALL persistir: `conversionPoint` (`SALE` | `VALID_CC_SUBMIT` | `LEAD` | `CALL`, nullable), `tipoProduto` (`NUTRACEUTICO_TRIAL` | `ECOM` | `INFOPRODUTO` | `SERVICO`, nullable), `ltvEstimadoRebill` (Decimal, nullable), `saturacaoAfiliados` (`BAIXA` | `MEDIA` | `ALTA` | `DESCONHECIDA`, nullable), `criterioPausa` e `criterioEscala` (texto, nullable). Esses campos SHALL aparecer no formulário de cadastro/edição da oferta.

#### Scenario: Salvar conversion point
- **WHEN** o operador define `conversionPoint = VALID_CC_SUBMIT` e `ltvEstimadoRebill = 180` em uma oferta
- **THEN** os valores são persistidos e retornados na API de detalhe e listagem

#### Scenario: Conversion point opcional
- **WHEN** uma oferta é salva sem `conversionPoint`
- **THEN** o campo fica `null` — sem erro

#### Scenario: Valor de enum inválido
- **WHEN** o operador envia `conversionPoint = "checkout"`
- **THEN** o sistema retorna erro de validação Zod

### Requirement: Tabela do Radar com colunas promovidas e toggle de visibilidade
A tabela do Radar SHALL expor, além das colunas atuais (Nome, Redes, Score, EPC, Comissão, Refund, Tendência 30d, CPC Ads, Status), as colunas: `completudeDados` (badge próprio, não embutido no Score), `vertical`, `geoPrioritario` com contagem de `geosPermitidos`, `volumeBuscaMensal`, `brandBiddingPermitido` (ícone), `nextReviewAt`, `diasDesdeCriacao` (idade a partir de `createdAt`), `saturacaoAfiliados`, `discoverySource`. O operador SHALL poder ligar/desligar colunas; a preferência persiste em `localStorage`. Completude, Score, Vertical, Geo, Volume, Brand bidding e Próxima revisão SHALL iniciar visíveis; Idade, Saturação e Origem SHALL iniciar ocultas.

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

### Requirement: Filtros da tabela alinhados às colunas novas
A tabela do Radar SHALL permitir filtrar por `completudeDados`, `vertical` e combinação com os filtros já existentes de status/rede/revisão.

#### Scenario: Filtrar só dados incompletos
- **WHEN** o operador escolhe completude `INCOMPLETO`
- **THEN** apenas ofertas com `completudeDados = INCOMPLETO` permanecem visíveis

#### Scenario: Filtrar por vertical
- **WHEN** o operador escolhe vertical `"weight loss"`
- **THEN** apenas ofertas com essa vertical são listadas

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

