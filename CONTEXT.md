# Creator Engine — Afiliados (operação de teste)

Linguagem do módulo de afiliados para decisão de manutenção de teste depois que o dinheiro já está no ar. Não cobre o Radar (escolha da oferta) nem o restante do Creator Engine.

## Language

**OfertaDecisao**:
Candidata no Radar, antes de gastar tráfego. Responde “vale testar?”.
_Avoid_: campanha, produto (quando o assunto é keep/kill de teste em andamento)

**ProdutoAfiliado**:
Oferta já em execução no catálogo. Agrega uma ou mais Campanhas. Permanece testável mesmo se uma Campanha for diagnosticada como erro e substituída por outra. `status` é presença no catálogo (`ATIVO`/`PAUSADO`/`ARQUIVADO`), mudado à mão — com dois automatismos: pausar o produto pausa campanhas `TESTANDO`/`ESCALANDO`; e quando a última campanha no ar sai (pausa, encerramento ou exclusão) o produto vai a `PAUSADO` com **Origem da pausa** `AUTOMATICA`. Reativar o produto não religa campanhas; campanha nova só com produto `ATIVO`.
_Avoid_: campanha, OfertaDecisao; achar que pausar uma campanha com outra ainda no ar pausa o produto

**Oferta (UI)**:
Unidade de gestão das telas: `OfertaDecisao` + seu `ProdutoAfiliado` (1:1 na prática) + Campanhas. Produto sem oferta no Radar também é uma Oferta. Ficha em `/afiliados/ofertas/[id]`.
_Avoid_: confundir com a entidade `OfertaDecisao` (só a parte do Radar)

**Fase da oferta**:
Derivada, nunca gravada (`faseDaOferta`). Com produto: ESCALANDO → Escala; senão TESTANDO → Teste; senão ARQUIVADO → Encerrada; senão PAUSADO → Pausada; senão ATIVO sem campanha → Aprovada; senão (já teve campanha, nenhuma no ar) → Pausada. Sem produto, segue `statusDecisao` (`EM_EXECUCAO` e `APROVADO_TESTE` → Aprovada).
_Avoid_: criar status novo para manter em sincronia

**Origem da pausa**:
`ProdutoAfiliado.pausaOrigem`: `AUTOMATICA` (última campanha saiu do ar) ou `MANUAL` (operador). Reativar campanha só reativa o produto quando a origem é `AUTOMATICA`; origem `MANUAL`, nula ou produto `ARQUIVADO` responde 422. Voltar o produto a `ATIVO` zera `pausaOrigem` e não religa campanha.
_Avoid_: reativar campanha para "religar" uma oferta pausada à mão

**ROI projetado**:
`(comissão − gasto) ÷ gasto`, a mesma convenção do confirmado. No projetado a comissão é APROVADA + PENDENTE × taxa da plataforma; no confirmado, só APROVADA. Gasto zero não produz número. Só leitura gerencial.
_Avoid_: usar em regra da Fila (decisão é pelo confirmado)

**Gatilho de SOP**:
Momento em que o SOP é recomendado: fase da oferta, regra da Fila, campanha nova ou rotina. Recomenda, nunca bloqueia.

**Campanha**:
Uma campanha do Google Ads ligada a um ProdutoAfiliado (geo, estratégia, conta). É o grão do diagnóstico keep/kill. Pausar ou encerrar uma Campanha não implica, por si, que o produto é inviável. Pausa no Creator Engine não escreve no Google Ads.
_Avoid_: produto, oferta, “a campanha” como sinônimo do teste inteiro do produto

**Observações da Campanha**:
Documento vivo daquela Campanha — texto puro, overwrite: plano, copy, prompt, justificativa e o que campo fechado não cobre. Morre com a campanha; não atravessa Falha de Execução.
_Avoid_: diário, vigente/retirado, editor rico; fundir com Observações do Produto ou Observações da bridge

**Observações do Produto**:
Documento vivo do ProdutoAfiliado. Particularidade que vale para qualquer campanha desse produto e sobrevive à troca de campanha.
_Avoid_: Observações da Campanha; achar que o bloco da campanha substitui o do produto

**Observações da bridge**:
Nota da LP bridge daquela Campanha. Não é o documento vivo da campanha.
_Avoid_: despejar plano, copy, prompt ou justificativa aqui

**Diagnóstico de Campanha**:
Leitura keep/kill/ajustar sobre uma Campanha a partir das métricas reais daquela campanha.
_Avoid_: status da oferta, score do Radar, viabilidade do produto

**Viabilidade do Produto**:
Leitura agregada: o produto continua fazendo sentido se existir Campanha lucrativa ou ainda em teste íntegro. Campanha em Falha de Execução não entra nessa leitura.
_Avoid_: misturar com Diagnóstico de Campanha; tratar “produto inviável” como sinônimo de “uma campanha pausada”

**Falha de Execução**:
Campanha cujo teste não foi íntegro (setup, tracking, LP, termo, configuração). Não é evidência contra a Viabilidade do Produto. Substituí-la por uma Campanha nova é o mesmo teste do produto, não um produto novo.
_Avoid_: teto excedido, “pausar” genérico, Falha de Mercado

**Falha de Mercado**:
Campanha cujo teste foi íntegro e não pagou o corte (teto atingido sem retorno suficiente). É evidência contra a Viabilidade do Produto.
_Avoid_: erro de campanha, Falha de Execução

**Fila de Decisão**:
Mecanismo canônico de decisão operacional pendente. O operador confirma, adia ou dispensa; nenhuma regra aplica keep/kill/escala sozinha.
_Avoid_: alerta, notificação, “decida agora” implícito, fila de publicação

**ItemFila**:
Unidade da Fila de Decisão. Aponta para uma Campanha (ou, no Radar, uma OfertaDecisao), com a regra que o gerou e um ciclo de vida (aberto, adiado, aplicado, dispensado, expirado). Adiar tira o item da fila ativa por 48 horas; o mesmo registro volta a aberto quando o prazo vence.
_Avoid_: ticket, alerta, tarefa; misturar com Diagnóstico de Campanha (a leitura não é o pedido de ação)

**Não-Reconciliado**:
Linha de ingestão cujo par (conta Ads + nome da campanha) não casa com nenhuma Campanha. Fica na bandeja até o operador vincular — o sistema não cria Campanha.
_Avoid_: erro de ingestão, campanha órfã, auto-criar campanha

**Sem tráfego agora**:
Leitura derivada no Radar para oferta já convertida (`EM_EXECUCAO`): não há campanha `TESTANDO`/`ESCALANDO`. Não é `Descartado` e não mexe em `statusDecisao`.
_Avoid_: Descartado; pausar ou reabrir a oferta convertida

**Orçamento estourado sem decisão**:
Alerta do widget de capital (não é a Fila). Só vale com produto `ATIVO`, campanha `TESTANDO`, gasto > budget e sem `ItemFila` terminal `teste.tetoComissao`. Some depois de pausar, de não ter teste no ar, ou de responder a fila.
_Avoid_: tratar o alerta como item da Fila; manter o alerta depois de pausar ou dispensar

**Palavra-chave (índice de campanha)**:
Identidade de anúncio no Google Ads de uma `Campanha` (texto + correspondência `EXATA`/`FRASE`/`AMPLA`), com lance % e métricas acumuladas Ads. Não é demanda de busca. Com `googleAdsCampaignId`, lance e status vigentes espelham o Ads (linha `COLETA`); `validadoVisualmente` e `negativado` continuam manuais. Excluir a identidade apaga as linhas dela e libera a chave natural `(campanha, texto, correspondência)` — só enquanto a campanha ainda não casou com o Ads. Isso é distinto de gravar uma linha com status `EXCLUIDO`, que mantém a identidade e a chave ocupada.
_Avoid_: Termo, SerieTermo, “o termo da campanha”; tratar status `EXCLUIDO` como apagar a palavra-chave; tratar coleta de índice como Termo do Radar

**Termo**:
Demanda de busca do Radar (`Termo`/`SerieTermo`), ligada a `OfertaDecisao` ou `ProdutoAfiliado` — nunca a `Campanha`.
_Avoid_: palavra-chave da ficha; achar que volume de busca é métrica do índice

**Leilão de keyword**:
Foto do Keyword Planner no Radar (`LeilaoKeywordColeta`/`LeilaoKeywordTermo`): oferta × geo × dia, com volume médio, concorrência e faixa de CPC de topo. A oferta guarda um número só, projetado do conjunto elegível. Termo de marca fica de fora desse número quando o bidding de marca está proibido; a foto continua com a linha.
_Avoid_: Termo, SerieTermo; Palavra-chave da campanha; tratar a faixa do Planner como CPC realizado da campanha

**Vigente**:
Última linha temporal de um índice (`ORDER BY capturadaEm DESC`). A ficha e o comparativo mostram só o vigente. Trocar +10% → +15% cria linha nova; a anterior permanece queryable.
_Avoid_: update in place; “histórico” como se a tela listasse todas as linhas

**Índice Ads**:
CPC, cliques, impressões, vendas/conversões e custo de conversão na linha do índice — acumulado do índice desde o início da campanha, reportado pelo Ads. Não substitui o rollup por `VendaAfiliado`. Público da ficha usa rótulo de família (`Gênero · Masculino`, `Idade · 45-54`); a API do Ads não entrega gênero+idade numa linha só.
_Avoid_: usar métrica do índice como ROI/CPA de keep/kill; fundir com `Campanha.roiReal`/`cpaReal`; tratar índice coletado como Termo
