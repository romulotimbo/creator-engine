## MODIFIED Requirements

### Requirement: Quatro listas vigentes na ficha
A ficha da campanha SHALL exibir as vigentes de palavra-chave, dispositivo, local e público daquela campanha: status, CPC, cliques, impressões, vendas/conversões, custo de conversão, ajuste de lance (%). Palavra-chave SHALL incluir texto, correspondência, `validadoVisualmente` e `negativado`. Local e público SHALL incluir ROI da vigente. Os três dispositivos SHALL aparecer mesmo com métricas nulas. Público SHALL listar audiência e demografia em linhas separadas, com o rótulo de família. Status, lance e métricas SHALL refletir a vigente, inclusive quando a origem for `COLETA`. CPC, vendas/conversões e custo de conversão SHALL ser exibidos em USD: valor em BRL SHALL converter pela PTAX de venda de `window.reference_date` da última coleta (ou a última PTAX disponível); sem cotação, o valor BRL NÃO SHALL ser mostrado como dólar e a ficha SHALL avisar. A ficha SHALL deixar explícito que lance, status e métricas vêm do Google Ads (somente leitura) e que as métricas do índice são acumulado Ads, distintos do rollup por venda. `validadoVisualmente` e `negativado` SHALL permanecer julgamento manual.

#### Scenario: Ficha com palavra-chave e trio de dispositivos
- **WHEN** a campanha tem uma palavra-chave vigente e os três dispositivos
- **THEN** a ficha lista a palavra-chave e as três linhas de dispositivo com o lance vigente de cada

#### Scenario: Sem locais nem públicos
- **WHEN** a campanha não tem índices `LOCAL` nem `PUBLICO`
- **THEN** a ficha mostra estado vazio nesses blocos e ainda lista os dispositivos

#### Scenario: Conta BRL converte na ficha
- **WHEN** a vigente tem `vendasConversao = 550` em campanha BRL e a PTAX de venda da data de referência é 5,50
- **THEN** a ficha mostra US$ 100,00 nessa coluna e a linha continua gravada em BRL

#### Scenario: Sem PTAX não finge dólar
- **WHEN** a campanha é BRL e não há PTAX disponível
- **THEN** a ficha não apresenta o valor BRL como dólar e mostra aviso de cotação ausente

### Requirement: Escrita manual de índice na ficha
A ficha SHALL permitir editar `validadoVisualmente` e `negativado` da palavra-chave. Campanha ainda sem `googleAdsCampaignId` SHALL continuar permitindo criar palavra-chave, local e público e registrar linha manual. Campanha já casada com o Ads SHALL NOT oferecer criar identidade, registrar linha de status/lance/métricas nem excluir palavra-chave: o espelho da coleta prevalece. A UI NÃO SHALL oferecer criar dispositivo extra. Cada gravação manual restante SHALL ser append quando for linha, e PATCH quando for flag.

#### Scenario: Operador valida keyword espelhada
- **WHEN** a campanha já tem `googleAdsCampaignId` e o operador marca `validadoVisualmente` numa palavra-chave
- **THEN** a flag grava e status, lance e métricas da vigente não mudam

#### Scenario: Campanha ainda sem id Ads
- **WHEN** a campanha não tem `googleAdsCampaignId` e o operador cria público com rótulo `masculino 45-54` e lance `10`
- **THEN** a ficha passa a listar esse público como vigente

#### Scenario: Campanha casada não registra lance manual
- **WHEN** a campanha já tem `googleAdsCampaignId` e o operador abre o bloco Dispositivos
- **THEN** não há formulário para gravar `ajusteLancePct` manual

### Requirement: Excluir palavra-chave na ficha
A ficha SHALL oferecer a ação de excluir palavra-chave somente quando a campanha ainda não tiver `googleAdsCampaignId`. Nesse caso a ação SHALL pedir confirmação que nomeia o texto e a correspondência e avisa que as linhas daquela palavra-chave saem junto. Cancelar a confirmação SHALL NOT chamar a API. Confirmar SHALL apagar a identidade e a ficha SHALL deixar de listá-la. Campanha já casada com o Ads SHALL NOT oferecer essa ação: critério removido no Ads aparece como vigente `EXCLUIDO`. A ficha SHALL NOT oferecer exclusão em dispositivo, local ou público. A ficha SHALL deixar explícito que o Creator Engine não escreve no Google Ads.

#### Scenario: Operador confirma a exclusão antes do casamento Ads
- **WHEN** a campanha ainda não tem `googleAdsCampaignId` e o operador confirma excluir a palavra-chave `keto gummies` / `EXATA`
- **THEN** a ficha deixa de listar essa palavra-chave e o restante dos índices da campanha permanece

#### Scenario: Operador cancela
- **WHEN** o operador abre a confirmação de excluir `keto gummies` / `EXATA` e cancela
- **THEN** a ficha continua listando essa palavra-chave e nenhuma linha é removida

#### Scenario: Dispositivo não ganha excluir
- **WHEN** o operador olha o bloco Dispositivos
- **THEN** não há ação de excluir o dispositivo

#### Scenario: Campanha casada não exclui keyword
- **WHEN** a campanha já tem `googleAdsCampaignId` e o operador olha o bloco Palavras-chave
- **THEN** não há ação de excluir a palavra-chave

### Requirement: Palavras-chave recolhíveis nos Índices do experimento
No bloco "Índices do experimento" da ficha da campanha, a lista de palavras-chave SHALL ser exibida em sanfona (recolher/expandir). O cabeçalho da sanfona SHALL mostrar, aberto ou recolhido, o total de palavras-chave e a contagem por status vigente e de negativadas. Campanha ainda sem `googleAdsCampaignId` SHALL manter o formulário de adicionar palavra-chave visível com a lista recolhida, e a lista SHALL abrir ao adicionar. Campanha já casada com o Ads SHALL NOT mostrar esse formulário. A lista SHALL começar aberta com até 10 palavras-chave e recolhida acima disso; depois que o operador abre ou fecha, a escolha SHALL ser lembrada por campanha neste navegador. A sanfona MUST ser operável por teclado e anunciar o estado aberto/fechado a leitores de tela. Dispositivos, Locais e Públicos não mudam o comportamento de sanfona.

#### Scenario: Muitas palavras-chave começam recolhidas
- **WHEN** a campanha tem 23 palavras-chave, 2 delas negativadas, e o operador abre a ficha pela primeira vez
- **THEN** a lista de palavras-chave aparece recolhida e o cabeçalho mostra "Palavras-chave (23)" com as contagens por status e "2 negativadas"

#### Scenario: Poucas palavras-chave começam abertas
- **WHEN** a campanha tem 4 palavras-chave e o operador nunca recolheu a lista dessa campanha
- **THEN** a lista aparece aberta

#### Scenario: Escolha lembrada por campanha
- **WHEN** o operador recolhe a lista de uma campanha com 4 palavras-chave e recarrega a ficha
- **THEN** a lista dessa campanha continua recolhida, e a de outra campanha segue a regra padrão

#### Scenario: Adicionar abre a lista
- **WHEN** a campanha ainda não tem `googleAdsCampaignId`, a lista está recolhida e o operador adiciona uma palavra-chave com sucesso
- **THEN** a lista abre mostrando a palavra-chave nova e o total do cabeçalho aumenta em 1

#### Scenario: Teclado
- **WHEN** o operador foca o cabeçalho da sanfona e pressiona Enter ou Espaço
- **THEN** a lista alterna entre aberta e recolhida e o estado é exposto como expandido/recolhido
