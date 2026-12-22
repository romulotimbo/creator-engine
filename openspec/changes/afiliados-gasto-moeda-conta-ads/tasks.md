## 1. Moeda do gasto Ads

- [x] 1.1 Extrair `moedaDoGastoAds(currencyCode, campanhaMoeda)` com conta primeiro, campanha só como fallback; `R$` continua equivalente a BRL na conversão
- [x] 1.2 Painel (`gastoUsdNoIntervalo` e gasto acumulado da barra) passa a usar esse helper
- [x] 1.3 `regras/teste.ts` e `regras/reteste.ts` passam a usar o mesmo helper; comissão continua em `ProdutoAfiliado.moeda`
- [x] 1.4 Loader/rota dos índices da ficha usa a moeda da conta antes de `Campanha.moeda`
- [x] 1.5 Testes: conta BRL + campanha `USD` converte R$ 550 / PTAX 5,50 = US$ 100; conta USD não divide; sem PTAX o BRL não entra como dólar

## 2. Ingestão e ficha

- [x] 2.1 Ingestão AdLoop grava `Campanha.moeda` com o `currency_code` Ads quando vazio ou divergente (`R$` ≡ `BRL`)
- [x] 2.2 Teste: campanha `USD` em conta BRL fica `BRL` depois do sync; comissão do produto não muda
- [x] 2.3 Ficha: campo Moeda abre com o valor persistido ou vazio; salvar vazio grava `null`; pré-preencher com `currencyCode` da conta quando a campanha não tiver moeda
- [x] 2.4 Teste ou verificação da ficha: salvar cadastro sem moeda não persiste `USD`

## 3. Dado de produção e fila

- [x] 3.1 Escrever `prisma/sql/27-afiliados-moeda-gasto-conta.sql` idempotente: alinhar `Campanha.moeda` ao `currencyCode` da conta; expirar `ItemFila` `ABERTO`/`ADIADO` de `teste.tetoComissao` e `teste.alertaFaixaAlta` das campanhas `TESTANDO` em conta BRL
- [x] 3.2 Documentar no `CLAUDE.md` a ordem: deploy do app, depois o SQL 27 no VPS, antes do merge na `main`

## 4. Verificação

- [x] 4.1 `npm test` no recorte de PTAX, painel, regras de teste/reteste, ingestão AdLoop e índices da ficha
- [ ] 4.2 Conferir no Painel de produção, depois do deploy+SQL: Hume Care "Gasto (mês)" deixa de ser $514.38 e fica perto de US$ 90; fila sem o teto falso de US$ 360
