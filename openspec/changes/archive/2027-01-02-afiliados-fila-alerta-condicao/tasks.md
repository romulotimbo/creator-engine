## 1. Schema e cursor de leitura

- [x] 1.1 Acrescentar em `ItemFila` o cursor da leitura de gasto/venda usado pelo Adiar de campanha; `schema.prisma` + SQL idempotente em `prisma/sql/`
- [x] 1.2 Função de cursor por campanha: instante da última escrita de `CampanhaSnapshot` ou `VendaAfiliado`; refresh e `AjusteCampanha` não avançam o cursor
- [x] 1.3 Testes do cursor: snapshot, “Sem alteração” e venda avançam; carga do Painel não avança

## 2. Teto sem venda e expiração

- [x] 2.1 `teste.tetoComissao` só cria item se gasto ≥ teto e a campanha não tem `VendaAfiliado` `APROVADA` nem `PENDENTE`; `checkoutsCount` nulo não conta como sem venda
- [x] 2.2 Avaliação com condição falsa expira `ABERTO`/`ADIADO` daquela `(regra, campanha)`
- [x] 2.3 Testes: Melara com duas vendas e gasto US$ 78,41 não gera teto; teto sem venda continua gerando; venda posterior expira item aberto

## 3. Dispensar, Adiar e despertar

- [x] 3.1 Dispensar item de campanha: `DISPENSADO`; avaliação seguinte com condição ainda verdadeira não cria outro item
- [x] 3.2 Depois de dispensar, condição falsa e depois verdadeira cria item novo
- [x] 3.3 Adiar item de campanha: `ADIADO`, grava o cursor vigente, não grava `adiadoAte` + 48h, não cria `ExecucaoSop`
- [x] 3.4 Leitura posterior: condição verdadeira devolve o mesmo id a `ABERTO`; condição falsa expira
- [x] 3.5 `radar.curvaAscendente` conserva Adiar de 48h
- [x] 3.6 Testes: refresh do Painel após dispensar teto sem venda não recria; Adiar de campanha some até snapshot/venda; Radar continua 48h

## 4. Sem tração

- [x] 4.1 Remover a folga de 24h de `teste.semTracao`; repetição obedece Dispensar / Adiar / SOP da fila
- [x] 4.2 Testes: ajuste de CPA sozinho não devolve item adiado; snapshot seguinte ainda sem tração devolve o item depois de SOP ou Adiar

## 5. SOP concluído

- [x] 5.1 Execução a partir de item de campanha grava `campanhaId`; `em_andamento` não suprime
- [x] 5.2 Concluir o SOP recomendado da regra aplica o mesmo silêncio do Adiar de campanha e grava `ExecucaoSop`
- [x] 5.3 Ficha/aba SOPs envia `campanhaId` quando o contexto é a campanha do item
- [x] 5.4 Testes: SOP 5 concluído some até a próxima leitura; SOP alheio à regra não cala o item

## 6. Painel e deploy

- [x] 6.1 Fila de Decisão do Dia lista só `ABERTO` com condição verdadeira e sem supressão vigente; carga pode expirar falso positivo e não conta como leitura
- [x] 6.2 No deploy: SQL do cursor; reavaliar `TESTANDO` para expirar teto com venda (Melara); `ADIADO` de campanha passa a oculto até a próxima leitura
- [x] 6.3 `npm test` e `npx tsc --noEmit`
- [x] 6.4 Conferir no Painel: Melara sem item de teto; Dispensar teto sem venda de outra campanha não volta no refresh
