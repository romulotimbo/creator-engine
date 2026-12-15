## Context

O bloco **Índices do experimento** vive na ficha `/afiliados/campanhas/[id]` (`CampanhaIndicesPanel`), a campanha que o operador abre a partir da oferta. Palavra-chave é `IndiceCampanha` com `tipo = PALAVRA_CHAVE`. A chave natural é `(campanhaId, tipo, chave, correspondenciaKey)`. Cada lance, status ou métrica vira `IndiceCampanhaLinha` append-only; o vigente é a última linha. Flags (`validadoVisualmente`, `negativado`) ficam na identidade.

Hoje a API só cria índice, faz append de linha e faz `PATCH` de flags. A UI do bloco Palavras-chave oferece Adicionar e Registrar. `StatusIndiceCampanha.EXCLUIDO` é um valor da linha: a identidade continua na lista e a chave natural continua ocupada. `onDelete: Cascade` de `IndiceCampanhaLinha` já apaga as linhas se a identidade sair.

Lance e status desse bloco são registro local. Métricas da linha são acumulado Ads desde o início da campanha, distintos do rollup por venda confirmada. Nada disso escreve no Google Ads.

`Termo` / `SerieTermo` e `LeilaoKeywordTermo` são outros registros. Esta change não os alcança.

## Goals / Non-Goals

**Goals:**

- O operador apaga, na ficha, uma palavra-chave lançada com texto ou correspondência errados.
- A identidade e todas as linhas dela deixam de existir. A chave natural fica livre para o mesmo texto e a mesma correspondência.
- A ação permanece só no Creator Engine.

**Non-Goals:**

- Apagar dispositivo, local ou público.
- Tratar status `EXCLUIDO` como exclusão da identidade.
- Editar texto ou correspondência in place.
- Apagar `Termo`, série de demanda ou termo do leilão do Planner.
- Enviar exclusão, pausa ou mudança de lance ao Google Ads.
- Guardar lixeira ou auditoria da identidade apagada.

## Decisions

### 1. Apagar a identidade, não marcar a linha como `EXCLUIDO`

**Decisão:** `DELETE` remove `IndiceCampanha`. As linhas caem pelo cascade já existente.

**Por quê:** o engano é a identidade (texto ou correspondência). `EXCLUIDO` é estado do experimento e continua listado; a unicidade impediria recadastrar o par certo. Histórico de uma identidade errada não serve ao comparativo nem à ficha.

**Alternativa:** nova linha `status = EXCLUIDO` e esconder da UI. Rejeitada: a chave natural seguiria ocupada e o comparativo ainda veria a identidade se a query não filtrasse o status.

### 2. Só `PALAVRA_CHAVE`

**Decisão:** o `DELETE` exige `tipo = PALAVRA_CHAVE` e `campanhaId` da URL. Outro tipo na mesma campanha responde 422 e não apaga. Índice de outra campanha, ou id inexistente, responde 404. Sem sessão, 401. Segundo `DELETE` do mesmo id responde 404.

**Por quê:** o pedido é o bloco Palavras-chave. O trio de dispositivos nasce com a campanha e a spec exige que a ficha liste os três. Local e público têm o mesmo buraco, e ficam para outra change.

**Alternativa:** o mesmo botão nos quatro blocos. Rejeitada neste escopo.

### 3. Confirmação nomeia texto e correspondência

**Decisão:** tabela e cartões do bloco Palavras-chave ganham a ação Excluir ao lado de Registrar. O clique pede confirmação com o texto e a correspondência e avisa que as linhas daquela palavra-chave saem junto. Cancelar não chama a API. Sucesso recarrega a lista do painel. Dispositivo, local e público não ganham o botão.

**Por quê:** a exclusão é definitiva no banco local, inclusive quando já existe linha `COLETA` ou métrica preenchida. A confirmação é o freio; não há critério automático de “ainda dá para apagar”.

**Alternativa:** recusar `DELETE` se alguma linha for `COLETA`. Rejeitada: o engano também acontece depois da primeira coleta lançada na palavra errada, e o operador precisa tirar essa identidade da ficha.

### 4. Sem cliente Google Ads e sem schema novo

**Decisão:** o handler só autentica, confere tipo e campanha, e dá `delete` no Prisma. Sem token de Ads, sem fila, sem coluna, sem SQL idempotente.

**Por quê:** o cascade cobre as linhas. A fronteira “não escreve no Google Ads” já é a do bloco; a exclusão obedece a mesma fronteira.

## Risks / Trade-offs

- [Apagar uma palavra com linhas de coleta perde o acumulado registrado nela] → a confirmação nomeia texto e correspondência e diz que as linhas saem junto. Não há undo.
- [Operador confunde Excluir com status `EXCLUIDO`] → o rótulo da ação é Excluir a palavra-chave; o select de status da linha permanece com o rótulo já usado para `EXCLUIDO`. O glossário separa os dois.
- [Comparativo de duas campanhas perde a linha da palavra apagada] → é o efeito desejado: a identidade não existe mais. A outra campanha, se tiver o mesmo texto, continua com a dela.

## Migration Plan

Sem migração. Deploy da app basta. Rollback do código desliga o botão e o `DELETE`; identidades já apagadas não voltam.

## Open Questions

Nenhuma.
