## Context

Snapshots Ads gravam `cost` na moeda da conta. A conversão BRL→USD acontece só na leitura, pela PTAX de venda. Hoje a leitura resolve a moeda assim:

```
Campanha.moeda  →  ContaTrafego.currencyCode  →  (Painel: null; regras: Produto.moeda)
```

`criarConversorUsd` só converte quando `ehBrl(moeda)` é verdadeiro. `USD`, `null` e qualquer código que não seja BRL/`R$`/`REAL` passam o número intacto.

Produção em 22/12/2026:

| Campo | Hume Care | Hume Health (mesma conta) |
|---|---|---|
| Conta | Pawlax `8424308084` | Pawlax `8424308084` |
| `ContaTrafego.currencyCode` | `BRL` | `BRL` |
| `Campanha.moeda` | `USD` | `R$` |
| Soma dos snapshots | 514,38 | 305,99 |
| Painel "Gasto (mês)" | **$514.38** | **$52.88** (= 305,99 / 5,7868) |

A Hume Care foi criada em 12/12 com `moeda = USD`. A ingestão preenche `Campanha.moeda` só se estiver vazio (`if (!casada.moeda && …)`), então o USD da ficha venceu o BRL da conta. A ficha abre o campo Moeda com `initial.moeda || "USD"` e, ao salvar cadastro, persiste esse valor.

Efeito colateral: `teste.tetoComissao` comparou 514,38 com teto US$ 360 e abriu item `ABERTO` em 22/12. Convertido dia a dia, o gasto é US$ 90,10 — abaixo do teto e abaixo de 50% da comissão.

```
Google Ads (conta BRL)
        │ cost = 514.38 BRL
        ▼
CampanhaSnapshot.gasto     ← correto, moeda original
        │
        ▼
leitura: Campanha.moeda = USD  ← errado
        │ ehBrl? não
        ▼
Painel / teto: US$ 514.38     ← deveria ser ~US$ 90.10
```

## Goals / Non-Goals

**Goals:**
- Gasto Ads em conta BRL entra no Painel, no teto, no reteste e nos índices da ficha já em USD.
- `Campanha.moeda` divergente da conta não impede a conversão.
- Ingestão e SQL alinham `Campanha.moeda` ao `currency_code` da conta.
- Falso positivo de teto da Hume Care sai da fila no deploy.

**Non-Goals:**
- Converter o rollup `gastoTotalAcumulado` na lista de Ofertas e na cápsula (ainda soma a moeda original).
- Gravar snapshot já em USD.
- Mudar o workflow n8n.
- Tratar comissão do produto como moeda da conta Ads.

## Decisions

### D1. Moeda do gasto Ads = conta, campanha só como fallback

Helper único, usado por Painel, regras e índices:

```
moedaDoGastoAds = ContaTrafego.currencyCode ?? Campanha.moeda ?? null
```

A conta é quem define a moeda do `cost` no Google Ads. `Campanha.moeda` continua existindo para campanha sem conta casada e para o rótulo da ficha, mas não vence a conta.

**Alternativa descartada:** só corrigir o dado da Hume Care. A ficha volta a gravar USD no próximo "Salvar cadastro", e qualquer campanha nova na Pawlax nasce com o mesmo risco.

**Alternativa descartada:** inverter só o fallback (`currencyCode ?? moeda`) sem alinhar o dado. Resolve a leitura, mas a ficha continua mostrando Moeda = USD e formatando snapshots como dólar.

### D2. Ingestão alinha `Campanha.moeda` mesmo se já preenchida

Quando o payload traz `campaign.currency_code` ou `account.currency_code`, a ingestão grava esse código em `Campanha.moeda` se estiver vazio **ou** se divergir (comparação case-insensitive; `R$` conta como BRL). Comissão e demais campos de negócio continuam intocados.

**Alternativa descartada:** manter "só se vazio". Foi exatamente o que deixou o USD da criação prevalecer depois do primeiro sync BRL.

### D3. Ficha não cimenta USD no campo vazio

O input Moeda abre com o valor persistido, ou vazio. Placeholder pode continuar `USD`. Salvar cadastro com o campo vazio grava `null`, não `"USD"`. Se a conta tiver `currencyCode`, a ficha pode pré-preencher com ele quando a campanha ainda não tiver moeda.

### D4. SQL de dado + expirar fila no deploy

`prisma/sql/27-afiliados-moeda-gasto-conta.sql` (idempotente):

1. `UPDATE Campanha.moeda = ContaTrafego.currencyCode` onde a conta tem `currencyCode` e a moeda da campanha é nula ou não equivale a esse código (`R$` ≡ `BRL`).
2. Expirar `ItemFila` `ABERTO`/`ADIADO` de `teste.tetoComissao` e `teste.alertaFaixaAlta` das campanhas `TESTANDO` cuja conta é BRL.
3. A reavaliação das regras ocorre no próximo snapshot/sync; o SQL não precisa reimplementar PTAX.

Rodar no VPS **antes** do merge na `main`, no mesmo espírito dos SQLs 20–26. O código novo já lê a conta, então o Painel corrige mesmo se o SQL atrasar; o SQL e a expiração da fila é que limpam o dado e o falso positivo.

### D5. Comissão continua na moeda do produto

`ProdutoAfiliado.moeda` segue valendo para `comissaoValor`. A Hume Care tem produto em USD e comissão 360 — isso está certo. Só o gasto Ads estava na moeda errada.

## Risks / Trade-offs

- [Operador corrigiu `Campanha.moeda` de propósito e a conta está errada] → Configuração já permite corrigir `currencyCode`; a ingestão reescreve a conta a cada sync. A conta vence.
- [Campanha sem `contaTrafegoId`] → cai no fallback `Campanha.moeda`. PinealXT LP2 hoje está assim e sem gasto.
- [`R$` vs `BRL`] → `ehBrl` já aceita os dois; o SQL normaliza para o `currencyCode` da conta (`BRL`).
- [Lista de Ofertas continua somando BRL cru] → fora desta change; o número mentiroso que o operador viu foi o Painel.
- [Item de teto já dispensado/aplicado] → só expirar `ABERTO`/`ADIADO`. O item de 15/12 já está `DISPENSADO`.

## Migration Plan

1. Deploy do código (leitura pela conta + ingestão alinhando moeda + ficha sem default USD).
2. Rodar `prisma/sql/27-afiliados-moeda-gasto-conta.sql` no Postgres de produção.
3. Conferir Painel: Hume Care "Gasto (mês)" ≈ US$ 90,10; fila sem o teto falso.
4. Rollback: reverter o deploy. O SQL de moeda é alinhamento ao Ads; não precisa desfazer para o código antigo voltar a ler `Campanha.moeda`. Recriar o item de fila não é necessário.

## Open Questions

- Nenhuma bloqueante. A lista de Ofertas / cápsula com rollup em moeda original fica para uma change seguinte, se o operador quiser o mesmo USD lá.
