## 1. F1 — Painel

- [x] 1.1 Limiares `afiliados.taxaAprovacaoPadrao`, `afiliados.taxaAprovacaoAmostraMin`, `afiliados.comissaoMinimaUsd` com descrições
- [x] 1.2 `src/lib/afiliados/painel.ts`: período, taxa por plataforma, retorno total/teste/escala, ofertas ativas com Fila, novas ofertas, saúde dos dados, rotinas vencidas
- [x] 1.3 Página `/afiliados` (Painel) + "+ Venda"; contas movidas para `/afiliados/configuracao` com editor de limiares (`/api/afiliados/limiares`)
- [x] 1.4 Testes Vitest do cálculo

## 2. F2 — Ciclo de status

- [x] 2.1 Schema: `OrigemPausa`, `ProdutoAfiliado.pausaOrigem`, `ProdutoStatusLog`
- [x] 2.2 `pausa-produto.ts`: decisão pura de sincronização, bloqueio de reativação (422), log de status
- [x] 2.3 PATCH/DELETE de campanha e PUT de produto ligados ao ciclo
- [x] 2.4 Regra `teste.semTracao` no dispatcher + limiares `teste.semTracao.*`, `teste.cpaInicialPctComissao`
- [x] 2.5 SQL `20-afiliados-visao-gerencial.sql` (idempotente, backfill MANUAL)

## 3. F3 — Ofertas como unidade

- [x] 3.1 `oferta-fase.ts` (fase derivada) e `ofertas.ts` (lista com grupos Novas/Ativas/Paradas)
- [x] 3.2 `/afiliados/ofertas` com colunas por grupo
- [x] 3.3 Ficha `/afiliados/ofertas/[id]` com abas Resumo, Campanhas, Vendas, Decisões, SOPs, Histórico (timeline unificada) e mudança de fase pré-produto
- [x] 3.4 Navegação em 3 abas; links do Catálogo para a ficha

## 4. F4 — SOPs com gatilho

- [x] 4.1 Schema: `Sop.gatilho`, `SopPasso.campoVinculado`, `ExecucaoSop.{ofertaDecisaoId,produtoId,campanhaId,versaoSop,observacoes}`, `CategoriaSop.AFILIADOS`, `TipoBridge.POPUP_COOKIE`
- [x] 4.2 `gatilho.ts`, `campos.ts`, `sops/afiliados.ts` (+ testes)
- [x] 4.3 CRUD de SOP com gatilho e campo vinculado por passo
- [x] 4.4 Execução na ficha da oferta (grava na oferta, checkbox manual, observação por passo, versão)
- [x] 4.5 SOP recomendado nos itens da Fila e rotinas vencidas no Painel
- [x] 4.6 SQL `21-sops-afiliados.sql`: reorganiza os 5 SOPs, cria 6/7/8/9 e rotinas em RASCUNHO

## 5. Docs e deploy

- [x] 5.1 `CONTEXT.md` e `CLAUDE.md`
- [ ] 5.2 Rodar `20-…sql` e `21-…sql` no VPS antes do merge na `main`
- [ ] 5.3 Revisar os SOPs em rascunho e promover para ATIVO
