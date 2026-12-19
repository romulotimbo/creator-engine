## 1. Schema e endpoint de ingestão AdLoop (com mocks)

- [x] 1.1 Fechar as Open Questions do `design.md` que bloqueiam schema/regra (teto de teste, `nomeCurto`, moeda mista) antes de migrar
- [x] 1.2 Atualizar `prisma/schema.prisma`: `nomeCurto`; `currencyCode`/`timeZone` em `ContaTrafego`; `googleAdsCampaignId` + entrega/compliance/termos em `Campanha`; `AdsSyncRun`, `AdsChangeEvent`, `TaxaCambioPtax`
- [x] 1.3 Escrever `prisma/sql/26-afiliados-painel-hoje-adloop.sql` idempotente (schema + expirar `teste.tetoComissao` e `teste.alertaFaixaAlta` `ABERTO`/`ADIADO`)
- [x] 1.4 `npx prisma db push` + `npx prisma generate` no banco de dev
- [x] 1.5 Zod do contrato `schema_version: "1.0.0"` em `src/lib/afiliados/ingestao-adloop.ts`
- [x] 1.6 Processador: casar por id depois por nome; gravar o id; não-reconciliado sem auto-criar; upsert snapshot na moeda original; materializar zero só com `sync_ok`; dedup de change; compliance/termos só se o recurso veio; nunca alterar campos de negócio
- [x] 1.7 Gravar `AdsSyncRun` por `run_id` e atualizar `RegistroColeta` da fonte `n8n_adloop`
- [x] 1.8 Rota `POST /api/afiliados/ingestao/ads-snapshot` com `assertIngestToken`; 401/503/422/200; `partial_success` = 200
- [x] 1.9 Fixture JSON 1.0.0 + testes: idempotência, timeout não zera, checkout null, recurso ausente, moeda gravada, comissão intacta
- [x] 1.10 Confirmar que `POST /api/afiliados/ingestao` (envelope antigo) continua passando nos testes atuais
- [x] 1.11 Cliente PTAX (BCB, cotação de venda), persistência em `TaxaCambioPtax`, fallback para a última cotação, e função de conversão BRL→USD na leitura

## 2. Bugs do Painel + teto novo + Saúde + Placar

- [x] 2.1 Corrigir `revisoesVencidas` e a coluna Revisão para o mesmo conjunto; teste “contador 2, linha não pode ser —”
- [x] 2.2 Trocar `tetoTesteUsd` para 100% da comissão; converter gasto/comissão BRL pela PTAX antes da regra; alerta de faixa alta a 50% desse teto; testes 177.41 → teto 177.41 e 250/100 → sem item
- [x] 2.3 Após o SQL de expiração, reavaliar campanhas `TESTANDO` para recriar só os itens que a regra nova ainda dispara
- [x] 2.4 Novos limiares: `afiliados.limiteOfertasEmTeste`, `afiliados.comissaoAltaUsd`, `afiliados.syncAtrasoHoras`
- [x] 2.5 Loader do Painel: três janelas, comissão estornada, lucro, CPA real, escala só se houver movimento, totais em USD via PTAX; BRL sem cotação fora do total
- [x] 2.6 Seção 1: chips clicáveis; “Sem alteração” no detalhe de sem métrica; recurso não coletado ≠ OK; aviso se PTAX faltou; pendentes > 30d só no detalhe de Vendas
- [x] 2.7 Seção 2: Placar Ontem / 7d / Mês em USD; 30d/90d só análise; sem CPC/CTR/impressões no topo
- [x] 2.8 Título `Painel · Hoje`; manter `AfiliadosMainNav`, botão + Venda e tokens de `globals.css`
- [x] 2.9 Campo `nomeCurto` em Editar radar e Editar operação

## 3. Fila / Rotina Diária + Ofertas Ativas + Radar retrátil

- [x] 3.1 Seção 3 esquerda: só `ItemFila` `ABERTO`, ADIAR | DISPENSAR | CONFIRMAR, SOP recomendado; checklist de UI no `teste.tetoComissao`; selo 24h ou `Não coletado`
- [x] 3.2 Seção 3 direita: checklist da `rotina:DIARIA`; badges SEMANAL/MENSAL
- [x] 3.3 Seção 4: `nomeCurto` + tooltip; badge de comissão alta; barra gasto÷comissão com marcas 50–60% e 100%; checkouts (null ≠ 0); selo 7D; status de entrega; trava 24h; **sem** taxa de avanço
- [x] 3.4 Seção 5: carteira cheia → 1 linha; senão até 3 ofertas priorizadas
- [x] 3.5 Empty states, erro de carga e degradação `Não coletado`
- [x] 3.6 Estilos novos em `globals.css` com variáveis do tema

## 4. Integração n8n/AdLoop na VPN e verificação

- [x] 4.1 Documentar no CLAUDE.md a rota, o header, o SQL 26, PTAX, teto 100% da comissão e o chip de sync; job diário D-1 e backfill semanal
- [x] 4.2 Confirmar que o router Traefik `creator-engine-afiliados-ingestao` cobre `/api/afiliados/ingestao/ads-snapshot`
- [x] 4.3 Ensaio local: POST da fixture; Painel reflete snapshots, chip Sync, LIMITED e `Não coletado`
- [x] 4.4 `npm test` e `npx tsc --noEmit`
- [x] 4.5 No browser: 5 seções; ações da Fila; Radar retrátil; revisão vencida na linha; `nomeCurto`; teto = comissão
- [x] 4.6 Aceite: Saúde no topo; Placar em USD; teto da Fila = teto da barra; ingestão não mexe em comissão/fase/Fila; payload repetido não duplica; atraso > 26h tira o verde do Sync
