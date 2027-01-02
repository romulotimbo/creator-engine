## Context

A Fila avalia regras em toda escrita relevante e de novo em `carregarPainel` (`reavaliarCampanhasTestando`). `criarItemFilaComDedup` só bloqueia item não-terminal. Dispensar grava `DISPENSADO` e o refresh do Painel recria o item se a condição continuar verdadeira. Foi o ciclo da Melara em 01/01/2027: quatro dispensas em um minuto, cinco itens `teste.tetoComissao`.

A regra de teto compara gasto com 100% de **uma** comissão e ignora `VendaAfiliado`. O texto usa `checkoutsCount`, que a ingestão Ads deixa nulo. O SOP 9 está no gatilho `regra:teste.tetoComissao` e descreve teto **sem venda**. A Melara tinha duas vendas aprovadas quando o item nasceu.

Adiar hoje é relógio de 48h. Concluir SOP não mexe na fila. A execução do SOP 9 da Melara gravou `produtoId` e deixou `campanhaId` nulo. `teste.semTracao` tem folga própria de 24h depois de item resolvido ou ajuste.

## Goals / Non-Goals

**Goals:**

- Alerta de campanha só enquanto a condição da regra for verdadeira.
- Dispensar segura o episódio até a condição cair e voltar.
- Adiar de campanha = concluir o SOP pedido, sem `ExecucaoSop`, até a próxima leitura de gasto ou venda.
- SOP concluído no alvo da campanha usa o mesmo silêncio, com registro.
- Painel pode expirar falso positivo; refresh não é leitura.

**Non-Goals:**

- Relógio novo para `radar.curvaAscendente` (permanece 48h).
- Unique constraint / corrida que duplicou `teste.semTracao`.
- Recalibrar `teste.alertaFaixaAlta` ou o gate de checkout como substituto de venda.
- Item novo para campanha que vendeu, ROI folgado e ainda sem volume de escala.
- O Creator Engine pausar campanha no Google Ads.

## Decisions

### 1. Venda no ledger define “sem venda” no teto

`teste.tetoComissao` dispara só com gasto ≥ teto **e** zero `VendaAfiliado` `APROVADA` ou `PENDENTE` na campanha. `PENDENTE` conta porque a comissão já existe no ledger; estorno tira a venda do conjunto e a condição pode voltar.

**Alternativa descartada:** continuar disparando o teto com venda e só trocar o SOP recomendado. O operador via SOP 9; o problema era o critério, não o link.

**Alternativa descartada:** usar `conversoes` do Ads ou `checkoutsCount`. A fonte de verdade de venda confirmada já é `VendaAfiliado`.

### 2. Avaliação também expira

Cada regra de campanha, ao concluir condição falsa, expira `ABERTO`/`ADIADO` daquela `(regra, alvoId)`. Sem isso, corrigir o disparo deixa o item velho na fila até alguém clicar.

A carga do Painel pode rodar essa avaliação para limpar falso positivo. Isso não avança o cursor de leitura.

### 3. Cursor de leitura, não relógio de 48h, no item de campanha

Leitura = escrita de `CampanhaSnapshot` ou `VendaAfiliado` da campanha. O cursor é o instante dessa escrita (não a data do snapshot). “Sem alteração” conta. Refresh, GET da fila e `AjusteCampanha` não contam.

No Adiar de campanha: `status = ADIADO`, gravar o cursor vigente, `adiadoAte` nulo. Enquanto o cursor da campanha não passar desse valor, o item fica oculto e a dedup segura. Depois da leitura seguinte, reavaliar: condição verdadeira → mesmo id volta a `ABERTO`; falsa → `EXPIRADO`.

**Alternativa descartada:** manter 48h e só corrigir o teto. O operador definiu Adiar como o SOP sem registro, e o SOP vale até a próxima leitura.

**Alternativa descartada:** despertar Adiar no refresh do Painel. Foi o que fez Dispensar parecer erro.

### 4. Dispensar marca o episódio

`DISPENSADO` em item de campanha impede novo item da mesma regra enquanto a condição não tiver sido falsa **depois** desse `resolvidoEm`. A avaliação com condição falsa é o que “quebra” o episódio (expira aberto, se houver, e libera um disparo futuro). Não é preciso o operador dispensar de novo.

`APLICADO` continua terminal simples: se a condição seguir verdadeira e não houver outra supressão, a regra pode abrir item novo — o operador confirmou uma ação, não rejeitou o critério.

### 5. SOP concluído reusa o Adiar de campanha

Ao concluir o SOP cujo gatilho casa com a regra do item, gravar `ExecucaoSop` (com `campanhaId`) e aplicar o mesmo cursor de Adiar no item aberto/adiado daquela regra e campanha. Execução `em_andamento` não suprime. SOP que não é o recomendado da regra não suprime.

A ficha e a aba SOPs precisam enviar `campanhaId` quando o contexto for a campanha do item. A rota já aceita o campo.

### 6. Sem tração perde a folga de 24h

A folga de 24h brigava com “SOP recente até a próxima leitura”: o sync das 7h cairia dentro das 24h e o alerta continuaria mudo. A supressão da fila substitui essa folga. O SOP 5 continua pedindo um estímulo a cada 24h no texto operacional; a fila reabre na leitura seguinte se a tração não voltou.

### 7. Radar fica no contrato antigo

`radar.curvaAscendente` não tem leitura de gasto/venda de campanha. Adiar de 48h permanece só para item que não é de campanha.

### 8. Adiados de campanha já gravados

No deploy, `ADIADO` de campanha com `adiadoAte` preenchido passa a oculto até a próxima leitura daquela campanha (cursor = leitura vigente no deploy). Não despertar esses itens no primeiro refresh.

## Risks / Trade-offs

- [Dispensar some tração e a campanha segue ruim] → o episódio só volta se a tração aparecer e falhar de novo. Mitigação: Adiar/SOP são o caminho de “olhar na próxima leitura”; Dispensar é rejeitar o critério deste episódio.
- [Venda `PENDENTE` segura o teto e depois é recusada] → a condição volta e o teto pode reabrir. Aceito: o ledger mudou.
- [Painel ainda reavalia `TESTANDO` na carga] → custo permanece; o gate de episódio e o cursor impedem ressurreição. Tirar a reavaliação da carga fica fora, salvo se a expiração do falso positivo exigir outro gancho.
- [Execução antiga de SOP sem `campanhaId`] → não suprime retroativamente. O item aberto some pela condição falsa (Melara) ou pelo novo contrato daqui pra frente.
- [Duas regras no mesmo alvo] → supressão é por `(regra, alvoId)`, não pela campanha inteira.

## Migration Plan

1. SQL idempotente em `prisma/sql/`: cursor de leitura no `ItemFila` de campanha (nome no schema a critério da implementação, desde que o Adiar grave o cursor e `adiadoAte` deixe de ser o prazo).
2. `db push` / generate no ambiente que for aplicar.
3. Deploy do app.
4. Reavaliar campanhas `TESTANDO`: expirar `teste.tetoComissao` aberto com venda (Melara) e converter `ADIADO` de campanha para o cursor.
5. Rollback: reverter o app; itens `DISPENSADO`/`EXPIRADO` permanecem; Adiar de 48h só volta com o código antigo. Não apagar `ExecucaoSop`.

## Open Questions

Nenhuma. Radar em 48h, folga de 24h da sem tração substituída, e silêncio da Melara com venda e ROI folgado ficaram fechados nesta proposta.
