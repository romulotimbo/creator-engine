## 1. Schema

- [x] 1.1 Adicionar `adiadoAte DateTime?` em `ItemFila` no `schema.prisma`
- [x] 1.2 Criar `prisma/sql/22-fila-adiado-ate.sql` idempotente (`search_path` `creator_engine`, `ADD COLUMN IF NOT EXISTS "adiadoAte" TIMESTAMP(3)`), sem backfill

## 2. Prazo e despertar

- [x] 2.1 Em `src/lib/afiliados/fila.ts`, definir `PRAZO_ADIAR_MS` (48h) e `despertarFilaAdiada`: `updateMany` de `ADIADO` com `adiadoAte` nulo ou `<= now` para `ABERTO` e `adiadoAte` nulo
- [x] 2.2 No `PATCH /api/afiliados/fila/[id]`, `acao: "adiar"` grava `ADIADO` e `adiadoAte = agora + PRAZO_ADIAR_MS`; duração extra no corpo não altera o prazo
- [x] 2.3 Testes em `src/lib/afiliados/fila.test.ts`: vencido desperta, nulo desperta, futuro permanece `ADIADO`, segundo adiar recomeça 48h, dedup não cria outro item enquanto `ADIADO`

## 3. Leituras da fila ativa

- [x] 3.1 Chamar `despertarFilaAdiada` e listar só `status: ABERTO` em `afiliados/fila/page.tsx` e `GET /api/afiliados/fila`
- [x] 3.2 O mesmo em `src/lib/afiliados/painel.ts` e em `src/lib/afiliados/ofertas.ts` (badge `decisoesPendentes`)
- [x] 3.3 O mesmo em `afiliados/ofertas/[id]/page.tsx`, para a aba Decisões e para `regrasAbertas` dos SOPs
- [x] 3.4 O mesmo antes da query `ABERTO` em `afiliados/campanhas/[id]/page.tsx` e em `GET` de `api/afiliados/campanhas/[id]`
- [x] 3.5 O mesmo antes da query `ABERTO` de `radar.curvaAscendente` em `afiliados/radar/page.tsx` e em `api/afiliados/radar`

## 4. Glossário

- [x] 4.1 Em `CONTEXT.md`, na entrada `ItemFila`, registrar que adiado fica fora da fila ativa até 48h e volta o mesmo registro

## 5. Verificação

- [x] 5.1 Rodar os testes de `src/lib/afiliados/fila.test.ts` e os das leituras tocadas (painel, ofertas) que contam item não-terminal
