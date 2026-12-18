## 1. Atividade mais recente na Saúde dos dados

- [x] 1.1 Em `src/lib/afiliados/painel.ts`, criar função pura `atividadeMaisRecente(ultimoSnapshot, ultimaLinhaIndice)` que converte `capturadaEm` para o dia civil em `America/Sao_Paulo` e devolve `{ data, origem: "snapshot" | "indice" } | null`
- [x] 1.2 Testes Vitest em `painel.test.ts`: só snapshot, só índice, índice mais recente, snapshot mais recente, nenhum; `capturadaEm` às 23h30 de São Paulo cai no dia certo
- [x] 1.3 No loader do Painel, buscar a última `IndiceCampanhaLinha.capturadaEm` por campanha (`indiceCampanha.findMany` com `linhas` `orderBy desc take 1`) junto das outras consultas
- [x] 1.4 Passar a atividade combinada para `snapshotAtrasado` e trocar o item de `saude.snapshotsAtrasados` para `{ campanhaId, nome, ultimaAtividade, origemAtividade }`
- [x] 1.5 Testes dos cenários da spec: índice em 17/12 tira do alerta; índice em 15/12 com hoje 18/12 mantém; campanha pausada não entra

## 2. Escrita "sem alteração"

- [x] 2.1 Em `src/lib/afiliados/snapshot.ts`, implementar `registrarSemAlteracao(client, campanhaId, now)`: hoje em São Paulo, erro dedicado se já houver snapshot na data, acumulado via `acumuladoAntes` validado por `planejarGastoAcumulado`, linha com gasto/impressões/cliques/conversões `0` e demais métricas null
- [x] 2.2 Após a escrita: atualizar `dataUltimaAtualizacao`, `recomputeProdutoRollups`, `recomputeCampanhaRollups`, `avaliarRegrasCampanha` (mesma ordem de `upsertCampanhaGastoSnapshot`)
- [x] 2.3 Testes: acumulado `120` em 15/12 gera linha de 18/12 com acumulado `120` e gasto `0`; campanha sem snapshot gera acumulado `0`; snapshot existente no dia lança o erro de conflito sem escrever
- [x] 2.4 Rota `src/app/api/afiliados/campanhas/[id]/snapshots/sem-alteracao/route.ts` (POST, sessão): 401 sem sessão, 404 campanha inexistente, 409 já existe leitura do dia, 422 acumulado inválido, 201 com `dataSnapshot` e `gastoTotalCampanha`

## 3. UI no Painel

- [x] 3.1 Componente cliente `SemAlteracaoBotao` (em `src/components/afiliados/`): confirmação com o texto da spec, POST, `router.refresh()`, mensagem de erro inline (409/422)
- [x] 3.2 Em `src/app/(dashboard)/afiliados/page.tsx`, usar `ultimaAtividade`/`origemAtividade` ("último: 17/12 (índice)" ou "nunca") e colocar o botão em cada campanha da lista; o item continua clicável só pelo link do nome (o botão não pode ficar dentro de outro `<Link>`)
- [x] 3.3 Estilos com variáveis do tema (sem classes de cor do Tailwind), coerentes com `ce-painel-status-*`

## 4. Verificação

- [x] 4.1 `npm test` e `npx tsc --noEmit` passando
- [x] 4.2 No app local: campanha atrasada aparece; "Sem alteração" a tira da lista e a ficha mostra a linha nova com acumulado igual e período `0`; segundo clique no mesmo dia mostra o 409
- [x] 4.3 No app local: lançar uma linha de índice com data de hoje tira a campanha da lista e o texto mostra "(índice)"
- [x] 4.4 Atualizar o CLAUDE.md (seção Afiliados) com a ação "Sem alteração" e a regra de atividade mais recente
