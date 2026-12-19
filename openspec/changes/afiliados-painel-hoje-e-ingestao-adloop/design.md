## Context

O Painel atual (`src/app/(dashboard)/afiliados/page.tsx` + `carregarPainel`) abre em Retorno (3 cards Total / Em teste / Em escala), depois Ofertas ativas com a Fila embutida, Novas ofertas (até 8), Rotinas juntas e Saúde no rodapé. Tema real: Synthwave CRT em `globals.css`.

Ingestão existente: `POST /api/afiliados/ingestao`, token `AFILIADOS_INGEST_TOKEN` / `X-Ingest-Token`, casamento por `(googleAdsCustomerId, nomeCampanhaGoogleAds)`, upsert `(campanhaId, dataSnapshot)`, bandeja `CampanhaNaoReconciliada`. Traefik já libera esse PathPrefix sem Authelia.

Não existem hoje: `nomeCurto`, `googleAdsCampaignId`, `currencyCode`/`timeZone` na conta, compliance, search terms, `change_event`, log por `run_id`, cotação PTAX. Teto atual: `min(comissao, 100)`. Comissão 177,41 dispara teto em 100.

### Bugs encontrados na inspeção

**Revisões vencidas × coluna `—`.** O contador soma `nextReviewAt` de todas as ofertas, produtos gerados e órfãos. A tabela só lista Garimpo/Análise/Aprovada e só lê `OfertaDecisao.nextReviewAt`.

**Teto no alerta.** A regra usa `min(comissao, 100)` e trata `checkoutsCount` null como 0. A UI formata tudo como USD. Esta change troca o teto para 100% da comissão e converte gasto BRL pela PTAX antes de comparar.

## Goals / Non-Goals

**Goals:**
- Painel · Hoje em 5 seções, Saúde no topo, Fila acionável.
- Endpoint AdLoop idempotente, D-1 no diário, backfill semanal.
- Teto = 100% da comissão, com expiração dos itens da regra antiga.
- Placar e regras em USD; BRL original gravado; PTAX de venda na leitura.
- `nomeCurto` editável na ficha.

**Non-Goals:**
- Taxa de avanço da LP (cada plataforma entra depois, cálculo na base local).
- Tracker, OAuth Google Ads, pausa/lance automático.
- Migrar Garimpo/Análise completo, CPC/CTR no topo, automação de redes.
- Substituir o envelope `CAMPANHA_DIARIO` antigo.
- Tratar `checkoutsCount` null como “não coletado” na regra (só a UI distingue).

## Decisions

### 1. Rota e token seguem o repositório
`POST /api/afiliados/ingestao/ads-snapshot`, auth `AFILIADOS_INGEST_TOKEN` + `X-Ingest-Token`.
**Alternativa descartada:** `/ingest/ads-snapshot` + `INGEST_API_KEY`.

### 2. Contrato 1.0.0 em rota própria
Adapter interno reusa upsert de snapshot, rollups e `avaliarRegrasCampanha`.

### 3. Casamento: id primeiro, nome depois, nunca auto-criar
Primeiro sync casa por nome e grava `googleAdsCampaignId`.

### 4. Não materializar zero quando a conta falhou
`sync_ok: false` não vira `0 IMPRESSÕES`.

### 5. `checkout_conversions: null` = não coletado na UI
Grava `checkoutsCount` null. A regra de teto continua com `?? 0`.

### 6. Schema (SQL `prisma/sql/26-afiliados-painel-hoje-adloop.sql`)

| Onde | Campo / tabela | Para quê |
|---|---|---|
| `OfertaDecisao`, `ProdutoAfiliado` | `nomeCurto String?` | nome limpo; editável na ficha |
| `ContaTrafego` | `currencyCode`, `timeZone` | moeda/fuso da conta Ads |
| `Campanha` | `googleAdsCampaignId` | casamento estável |
| `Campanha` | status/compliance/termos Ads | entrega e políticas |
| `AdsSyncRun` | `runId` unique | chip Sync |
| `AdsChangeEvent` | `eventId` unique | trava 24h |
| `TaxaCambioPtax` | `data` unique, `ptaxVenda`, `fonte` | conversão BRL→USD |

O SQL também expira `ItemFila` `ABERTO`/`ADIADO` de `teste.tetoComissao` e `teste.alertaFaixaAlta`. A reavaliação das campanhas `TESTANDO` roda no deploy/app após o SQL (script ou primeira leitura da Fila — ver tasks).

### 7. Teto = 100% da comissão
`tetoTesteUsd(comissao) = comissao`. Gasto acumulado e comissão entram na regra já em USD. Alerta de faixa alta: comissão convertida > 100, gasto ≥ 50% do teto, zero checkout, teto ainda não batido. SOP 7 (50–60% da comissão) e a barra passam a coincidir com o teto.
**Alternativa descartada:** manter o teto fixo de US$ 100.

### 8. Expirar no deploy
Itens `APLICADO`/`DISPENSADO` permanecem. Depois da expiração, a regra nova recria só o que ainda vale (ex.: comissão 177 e gasto 180). Comissão 177 e gasto 120 não volta à Fila.

### 9. PTAX de venda, conversão na leitura
- Gravar gasto/comissão na moeda original.
- USD de referência no Placar, teto, ROI e CPA.
- Cotação = PTAX de venda do BCB do dia do valor; sábado/domingo/feriado = última PTAX disponível.
- Persistir `(data, ptaxVenda)` em `TaxaCambioPtax`.
- Sem cotação: o trecho em BRL não entra no total USD; chip/aviso na Saúde. Sem taxa inventada.
- Comissão cadastrada em BRL (`ProdutoAfiliado.moeda` / oferta) também converte antes do teto.

### 10. Placar em USD, três janelas
Ontem / 7d / Mês. Estornada no ledger. Lucro = aprovada − gasto. CPA = gasto / vendas aprovadas. Escala só se houver movimento. 30d/90d = análise.

### 11. Saúde em chips
Não-reconciliados, divergência, sync, sem métrica, vendas sem campanha, políticas. Vendas pendentes > 30d ficam no detalhe de Vendas. PTAX ausente entra no detalhe de sync/saúde, sem 7º chip obrigatório além do aviso.

### 12. Barra = teto = comissão
Marcas 50–60% e 100% da comissão (já em USD).

### 13. Taxa de avanço fora desta change
A seção 4 não mostra proxy checkouts/cliques nem percentual inventado.

### 14. Status de entrega
LIMITED/DISAPPROVED → `ANÚNCIO LIMITADO/REPROVADO`; sem atividade 2+ dias → `SEM MÉTRICA Xd`; snapshot com 0 impressões → `0 IMPRESSÕES · Xd`; campanha nova sem snapshot → `SEM LEITURA`; senão `OK`.

### 15. `nomeCurto` editável
Campo em Editar radar (`OfertaDecisao`) e Editar operação (`ProdutoAfiliado`). Vazio → UI usa `nome`.

### 16. Janela n8n
Diário: só D-1 (dia Ads fechado). Semanal: backfill da janela maior (revisão retroativa). O endpoint aceita qualquer `window` válida; o contrato operacional do n8n é esse.

### 17. Checklist SOP 9 só na UI
Dois checks no cliente. PATCH da Fila inalterado. Pausa no Ads manual.

### 18. Campos de negócio
Ingestão não mexe em nome, `nomeCurto`, comissão, fase, vendas, score, limiares, Fila, `Campanha.status`. Não renomeia `nomeCampanhaGoogleAds`.

## UI — estados

```
/afiliados  Painel · Hoje
├─ 1 Saúde     chips
├─ 2 Placar    USD · Ontem | 7d | Mês
├─ 3 Fila + Rotina DIARIA
├─ 4 Ativas    teto=comissão · checkouts · entrega · 7D · 24h
└─ 5 Radar     retrátil
```

## Risks / Trade-offs

- [Teto maior em high-ticket] → alinhado ao SOP; fôlego 200/600 continua por cima no reteste.
- [PTAX fora do ar] → BRL fora do total; aviso na Saúde.
- [Casar por nome no 1º sync] → não-reconciliado se o nome divergir.
- [`checkoutsCount ?? 0` na regra] → UI distingue null; regra fica para change própria.
- [Taxa de avanço ausente] → operador segue o SOP 7 no tracker/plataforma, fora deste Painel.

## Migration Plan

1. Rodar `prisma/sql/26-afiliados-painel-hoje-adloop.sql` no VPS antes do merge (schema + expiração dos itens).
2. Reavaliar regras das campanhas `TESTANDO`.
3. n8n diário aponta para `/ingestao/ads-snapshot` com janela D-1; job semanal faz backfill.
4. Rollback: reverter commit; itens expirados não voltam sozinhos — a regra nova recria os que ainda valem.

## Decisões fechadas (não restam Open Questions)

1. Teto = 100% da comissão.
2. `nomeCurto` editável nesta change.
3. Taxa de avanço adiada; sem tracker e sem proxy.
4. USD + PTAX de venda; BRL original; conversão na leitura.
5. Checklist SOP 9 só na UI.
6. D-1 diário + backfill semanal.
7. Pendentes > 30d no detalhe de Vendas.
8. Expirar teto e faixa alta antigos no deploy.
9. PTAX indisponível: BRL fora do total, com aviso.
10. Job diário não manda o dia corrente parcial.
11. `checkoutsCount` null continua 0 na regra.
