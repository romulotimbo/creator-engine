## Why

O Painel mostrou **Gasto (mês) $514.38** na oferta **NEW** Hume Care GLP-1 ~ Loose Weight Keep Muscle. Esse número é o gasto em reais da conta Pawlax (`8424308084`, `currencyCode = BRL`) somado como se fosse dólar. Convertido pela PTAX de cada dia, o mesmo gasto vale **US$ 90,10**. A regra `teste.tetoComissao` disparou teto de US$ 360 com o valor inflado; o gasto real ainda está abaixo do teto.

A causa é a ordem da moeda na leitura: o código usa `Campanha.moeda` antes de `ContaTrafego.currencyCode`. A campanha `Hume Care GLP1-MediaScalers-US-122026` está gravada com `moeda = USD` (padrão da ficha), enquanto a conta e os snapshots estão em BRL. A ingestão só preenche `Campanha.moeda` quando o campo está vazio, então o USD errado permanece. Campanhas irmãs na mesma conta (Hume Health, RetinaClear) estão com `R$` e convertem certo — Hume Health aparece US$ 52,88 = R$ 305,99 / PTAX 5,7868.

## What Changes

- A conversão de gasto Ads (Painel, teto, reteste, índices da ficha) passa a usar a moeda da **conta de tráfego** quando ela existir. `Campanha.moeda` fica como fallback, não como override.
- A ingestão AdLoop alinha `Campanha.moeda` ao `currency_code` da conta/campanha mesmo quando o campo já está preenchido com outro código.
- A ficha da campanha deixa de gravar `USD` só porque o campo vazio foi aberto com esse padrão.
- SQL de produção corrige campanhas cuja conta é BRL e cuja `moeda` não é BRL/`R$`.
- No deploy, expirar o `ItemFila` aberto de teto da Hume Care (falso positivo) e reavaliar as campanhas `TESTANDO` afetadas.
- Comissão do produto continua na moeda do produto (`ProdutoAfiliado.moeda`); esta change não mistura gasto Ads com comissão.

## Capabilities

### New Capabilities

- (nenhuma)

### Modified Capabilities

- `afiliados-painel`: gasto do Placar e das Ofertas Ativas converte BRL→USD pela moeda da conta Ads, mesmo se `Campanha.moeda` estiver `USD`.
- `afiliados-regras-teste-escala`: teto e reteste comparam gasto acumulado em USD usando a mesma moeda da conta.
- `afiliados-ingestao-adloop`: ingestão atualiza `Campanha.moeda` para o `currency_code` Ads, inclusive quando já havia valor divergente.
- `afiliados-conta-trafego`: `currencyCode` da conta é a fonte da moeda do gasto Ads na leitura.
- `campanha-ficha`: índices e totais de gasto da ficha seguem a moeda da conta; o campo Moeda não cimenta USD por padrão.
- `afiliados-fila-decisao`: no deploy, expirar item aberto de `teste.tetoComissao` gerado com gasto BRL tratado como dólar e reavaliar.

## Impact

- **Leitura:** `src/lib/afiliados/painel.ts`, `regras/teste.ts`, `regras/reteste.ts`, rota/loader dos índices da ficha.
- **Escrita:** `ingestao-adloop-processar.ts`; ficha `campanha-ficha-client.tsx` (default de moeda).
- **Dados:** SQL em `prisma/sql/` para alinhar `Campanha.moeda` das contas BRL; expirar/reavaliar fila.
- **Produção observada em 22/12/2026:** só a Hume Care ativa combina conta BRL + `Campanha.moeda = USD`. Há campanhas pausadas/encerradas da Pawlax no mesmo estado; o SQL cobre todas.
- **Fora de escopo:** converter `Campanha.gastoTotalAcumulado` na lista de Ofertas (rollup ainda soma a moeda original); mudar n8n; gravar snapshot já em USD.
