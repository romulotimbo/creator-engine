## Why

Adiar um `ItemFila` só troca o status para `ADIADO`. O item não é terminal, a aba Decisões (e a fila, o Painel e o badge) continuam listando não-terminais, e o card não mostra o status. O clique não muda o que o operador vê, então a decisão parece não ter sido adiada.

## What Changes

- Adiar grava `adiadoAte = agora + 48h` junto com `status = ADIADO`. O prazo é fixo no servidor; o cliente não envia duração.
- Enquanto `now < adiadoAte`, o mesmo item sai das listas ativas: aba Decisões da oferta, `/afiliados/fila`, Painel, badge de decisões na lista de ofertas, ficha da campanha e indicador do Radar. A dedup por `(regra, tipoAlvo, alvoId)` continua, então a regra não abre outro item.
- Na primeira leitura da fila depois do prazo, o mesmo registro volta a `ABERTO` e `adiadoAte` fica vazio. Evidência, prioridade e `createdAt` permanecem. Um novo Adiar recomeça 48h nesse registro.
- Itens já `ADIADO` sem `adiadoAte` (cliques anteriores a esta change) despertam na hora. O relógio só existe quando o campo foi gravado.
- Durante as 48h o item não tem superfície de ação. Confirmar ou dispensar antes do prazo fica fora da UI. Pausar o produto continua expirando `ABERTO` e `ADIADO`.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `afiliados-fila-decisao`: a fila ativa deixa de ser "todo não-terminal" e passa a omitir item dentro do prazo de adiamento; Adiar define 48h e o mesmo item volta a `ABERTO` quando o prazo vence.

## Impact

- **Schema:** `ItemFila.adiadoAte` (`DateTime?`). SQL idempotente `prisma/sql/22-fila-adiado-ate.sql` antes do deploy. `schema.prisma` no mesmo passo.
- **API:** `PATCH /api/afiliados/fila/[id]` com `acao: "adiar"` passa a gravar o prazo. Corpo do request permanece `{ acao: "adiar" }`.
- **Leituras:** aba Decisões, `/afiliados/fila`, `GET /api/afiliados/fila`, Painel, contagem em `/afiliados/ofertas`, ficha da campanha, Radar. O despertar dos vencidos ocorre nessas leituras (não há cron).
- **Glossário:** `CONTEXT.md`, entrada `ItemFila` — adiado passa a significar fora da fila ativa até o prazo.
- **Fora:** modal de prazo, duração escolhida pelo operador, histórico do clique (Adiar segue sem `resolvidoEm`), cron, mudança nas regras que geram item.
