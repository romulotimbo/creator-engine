## 1. Schema e lógica pura

- [x] 1.1 Adicionar `gastoAcumulado Decimal? @db.Decimal(14, 2)` em `CampanhaSnapshot` (`prisma/schema.prisma`) e rodar `npm run db:push` + `npm run db:generate` em dev
- [x] 1.2 Criar `src/lib/afiliados/gasto-acumulado.ts` com `acumuladoAte(snapshots, data)`, `derivarDelta(...)` e `validarMonotonia(...)` (mensagens 422 citando data e valor) — sem dependência de banco
- [x] 1.3 Testes em `gasto-acumulado.test.ts`: primeiro gasto, regravação do mesmo dia, última data define o total (100→250 = 250), data intermediária recalcula a seguinte (100/180/250 → 100/80/70), acumulado menor que o anterior, maior que o posterior, ingestão diária antes da leitura manual

## 2. Escrita manual e CSV

- [x] 2.1 `upsertCampanhaGastoSnapshot` (`src/lib/afiliados/snapshot.ts`): validar monotonia, gravar `gastoAcumulado` + `gasto` (delta) e recalcular o delta da próxima leitura manual, tudo em `$transaction`; chamar `recomputeCampanhaRollups` e `recomputeProdutoRollups`
- [x] 2.2 Erro de monotonia como classe própria; `POST /api/afiliados/campanhas/[id]/snapshots` responde 422 com a mensagem; resposta passa a devolver o gasto total da campanha e a lista de snapshots atualizada
- [x] 2.3 Import CSV (`src/app/api/afiliados/produtos/[id]/campanhas/import-csv/route.ts`): usar a mesma derivação; linha que viola monotonia entra em "linhas inválidas" com motivo
- [x] 2.4 Atualizar `snapshot.test.ts` para os cenários do spec `campanha-ficha` (inclui 422)

## 3. Rollups e leitores

- [x] 3.1 `computeProdutoRollups`: gasto = soma de todos os `gasto` de cada campanha; receita/conversões continuam do snapshot mais recente; atualizar comentários de `rollups.ts` (fim do aviso de "misturar vias")
- [x] 3.2 Atualizar `rollups.test.ts` (soma do total de duas campanhas, acumulados não somados em dobro, ingestão diária soma os dias)
- [x] 3.3 `src/app/(dashboard)/afiliados/produtos/page.tsx` e `src/app/api/produtos-afiliados/route.ts`: trocar `snapshots[0].gasto` por `Campanha.gastoTotalAcumulado` (inclui alerta de orçamento por campanha)
- [x] 3.4 Ficha (`campanhas/[id]/page.tsx`): `avaliarRitmoEntrega` só recebe gasto diário quando o último snapshot é de ingestão (`gastoAcumulado` nulo); com leitura manual, `null` (ou delta ÷ dias desde a leitura anterior, se ficar trivial)
- [x] 3.5 `grep` por outros usos de `snapshots[0]`/`take: 1` com `gasto` em `src/` e corrigir os que tratam o valor como total

## 4. UI da ficha

- [x] 4.1 `CampanhaFichaClient.tsx`: tabela de histórico com colunas "Acumulado informado" ("—" na ingestão) e "Gasto no período"; tipo `snapshots` ganha `gastoAcumulado`
- [x] 4.2 Após gravar, substituir a lista pela devolvida pelo servidor (em vez do merge otimista) e atualizar o gasto total exibido no topo e no resumo
- [x] 4.3 Mostrar o 422 de monotonia no `FormError` do bloco de gasto; nota curta no bloco: o gasto entre duas leituras conta na data da leitura mais nova

## 5. Índices do experimento — palavras-chave em sanfona

- [x] 5.1 `campanha-indices-panel.tsx`: `Bloco` ganha prop `recolhivel`; no bloco Palavras-chave, tabela/cards dentro de `<details>` com o título no `<summary>`; formulário "Adicionar" fora do `<details>`
- [x] 5.2 Função pura `resumoPalavrasChave(indices)` (total, por status vigente, negativadas) + teste; texto do `<summary>`: `Palavras-chave (N) · X ativas · Y pausadas · Z negativadas` (omitir contagens zeradas)
- [x] 5.3 Estado inicial: aberto com ≤ 10, recolhido acima; persistir abrir/fechar em `localStorage` (`ce:indices:kw:<campanhaId>`), lido em `useEffect`
- [x] 5.4 Abrir a lista ao adicionar com sucesso e manter aberta enquanto uma palavra-chave está em edição
- [x] 5.5 CSS em `globals.css`: cabeçalho clicável com seta que gira, foco visível, `prefers-reduced-motion`; cores só por variáveis CSS
- [x] 5.6 No browser: campanha com mais de 10 palavras-chave abre recolhida, resumo correto, Enter/Espaço alternam, escolha persiste ao recarregar, desktop e mobile (cards)

## 6. Migração de produção

- [x] 6.1 Query de diagnóstico (`prisma/sql/24a-diagnostico-gasto-acumulado.sql`, só leitura): por campanha, se a série de `gasto` diminui (cara de ingestão diária → MANTEM) ou nunca diminui (acumulado → CONVERTE) — rodar e conferir antes do backfill (resolve a Open Question do design)
- [x] 6.2 `prisma/sql/24-gasto-acumulado-manual.sql` idempotente: `ADD COLUMN IF NOT EXISTS "gastoAcumulado"`; backfill só em campanhas cuja série nunca diminui e sem nenhum `gastoAcumulado` (`gastoAcumulado = gasto`, `gasto = gasto − LAG(gasto)`)
- [x] 6.3 Recalcular rollups de campanha e produto no próprio SQL (o container de produção não roda `tsx`), com a mesma conta de `computeCampanhaRollups`/`computeProdutoRollups`
- [x] 6.4 Rodar o SQL no banco de dev; conferir em `/afiliados/campanhas/[id]` que o gasto total = último acumulado informado
- [x] 6.5 Registrar no `CLAUDE.md` (seção Afiliados) o novo significado de `gasto`/`gastoAcumulado` e o SQL a rodar no VPS antes do merge

## 7. Verificação

- [x] 7.1 `npm test` e `npx tsc --noEmit` verdes
- [x] 7.2 No browser: gravar 100 em uma data e 250 numa data posterior, conferir total 250 na ficha, na Oferta e no Painel; tentar 200 depois e ver o 422
