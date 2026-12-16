## Context

Adiar em `PATCH /api/afiliados/fila/[id]` grava só `status = ADIADO`. `ADIADO` não está em `STATUS_ITEM_FILA_TERMINAIS`, então a aba Decisões, `/afiliados/fila`, o Painel e o badge de ofertas — todos filtrados por não-terminal — devolvem o mesmo card. O card não mostra `status`. `resolvidoEm` continua vazio, e o Histórico da oferta não registra o clique.

A ficha da campanha e o Radar já filtram `status = ABERTO`. Não há cron nem worker de fila. A dedup em `criarItemFilaComDedup` bloqueia novo item enquanto o existente não é terminal, inclusive `ADIADO`.

## Goals / Non-Goals

**Goals:**

- Um clique em Adiar tira o item da fila ativa por 48 horas e devolve o mesmo registro depois.
- A regra não abre um segundo item durante o prazo.
- Itens `ADIADO` já gravados sem prazo voltam à fila na próxima leitura.

**Non-Goals:**

- Prazo escolhido pelo operador, modal, ou duração vinda do cliente.
- Cron, fila de jobs, ou despertar em horário fixo sem leitura.
- Registrar o clique no Histórico (`resolvidoEm` segue vazio).
- Superfície para confirmar ou dispensar antes das 48h.
- Mudar as regras que geram `ItemFila`, ou a dedup dos estados terminais.

## Decisions

1. **O mesmo registro volta.** Adiar seta `ADIADO` e `adiadoAte`. Ao vencer, esse id volta a `ABERTO` com `adiadoAte` nulo. Evidência, prioridade e `createdAt` ficam. Alternativa rejeitada: expirar e deixar a regra criar outro — o retorno dependeria de uma reavaliação, e a decisão deixaria de ser a mesma.

2. **48 horas no servidor.** `PRAZO_ADIAR_MS = 48 * 60 * 60 * 1000` em `src/lib/afiliados/fila.ts`, somado a `new Date()` no PATCH. O corpo continua `{ acao: "adiar" }`. Zod já descarta chave desconhecida; uma duração enviada pelo cliente não entra. Um novo Adiar no mesmo id, depois do retorno, recomeça as 48h.

3. **Despertar na leitura, antes da query.** `despertarFilaAdiada(client, now)` faz `updateMany` onde `status = ADIADO` e (`adiadoAte` é nulo ou `adiadoAte <= now`), gravando `status = ABERTO` e `adiadoAte = null`. Quem lê a fila chama isso e só então busca `status = ABERTO`. Sem cron: se ninguém abre o módulo, o item aparece na primeira dessas leituras depois do prazo. Alternativa rejeitada: filtro `ABERTO OR (ADIADO AND adiadoAte <= now)` sem virar o status — a ficha da campanha e o Radar continuariam em `status = ABERTO` e o item não voltaria lá.

4. **Fila ativa = `ABERTO` depois do despertar.** `ADIADO` com `adiadoAte` no futuro fica de fora. Leituras que hoje usam `notIn: STATUS_ITEM_FILA_TERMINAIS` passam a `status: ABERTO` depois do despertar. A dedup não muda: `ADIADO` continua não-terminal.

5. **`adiadoAte` nulo significa prazo vencido.** Clicar Adiar antes desta change não gravou relógio. Tratar nulo como "esconder para sempre" enterraria esses itens. O despertar promove esses registros junto com os vencidos.

6. **Um ponto de despertar, chamado por cada leitura.** A função mora em `src/lib/afiliados/fila.ts`. Call sites, sempre antes do `findMany` da fila:

   - `src/app/(dashboard)/afiliados/fila/page.tsx`
   - `src/app/api/afiliados/fila/route.ts`
   - `src/lib/afiliados/painel.ts`
   - `src/lib/afiliados/ofertas.ts` (badge `decisoesPendentes`)
   - `src/app/(dashboard)/afiliados/ofertas/[id]/page.tsx` (aba Decisões e `regrasAbertas` dos SOPs)
   - `src/app/(dashboard)/afiliados/campanhas/[id]/page.tsx`
   - `src/app/api/afiliados/campanhas/[id]/route.ts`
   - `src/app/(dashboard)/afiliados/radar/page.tsx`
   - `src/app/api/afiliados/radar/route.ts`

   O `FilaClient` não ganha estado de prazo: o servidor omite o item e o `router.refresh()` tira o card.

7. **Pausa do produto segue expirando `ADIADO`.** `expirarFilaCampanhas` já cobre `ABERTO` e `ADIADO`. `adiadoAte` residual em item terminal não volta para a fila, porque a leitura ativa exige `ABERTO`.

## Risks / Trade-offs

- [Leitura escreve] → o `updateMany` é idempotente e só toca `ADIADO` vencido ou sem prazo. Volume é a fila do operador, não a ingestão.
- [Call site esquecido] → item vencido continua `ADIADO` naquela tela. A lista acima é a tarefa; campanha e Radar são os que já filtram `ABERTO` e por isso dependem do despertar.
- [48h sem ação] → confirmar ou dispensar antes do prazo não tem tela. A pausa do produto ainda expira o item. Aceito de propósito.
- [SOP da regra some junto] → `regrasAbertas` na ficha sai da fila ativa. O SOP recomendado volta quando o item volta.
- [Relógio da máquina] → 48h corridas a partir do instante do PATCH, não meia-noite em `America/Sao_Paulo`.

## Migration Plan

1. `schema.prisma`: `adiadoAte DateTime?` em `ItemFila`.
2. `prisma/sql/22-fila-adiado-ate.sql`, idempotente, `search_path` `creator_engine`, `ADD COLUMN IF NOT EXISTS "adiadoAte" TIMESTAMP(3)`. Rodar no banco existente antes do deploy. Em dev, `prisma db push`.
3. Sem backfill. `ADIADO` com coluna nula desperta na primeira leitura.
4. Rollback do app: a coluna pode ficar. O código antigo lista não-terminais, então um item ainda `ADIADO` reaparece na fila (o comportamento de hoje). Item já despertado para `ABERTO` continua aberto.

## Open Questions

Nenhuma. Prazo fixo de 48h e ausência de ação durante o prazo ficaram decididos na exploração.
