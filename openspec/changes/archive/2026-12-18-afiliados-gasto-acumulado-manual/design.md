## Context

`CampanhaSnapshot.gasto` tem hoje dois significados, dependendo de quem grava:

| Via | Grava em `gasto` | Onde |
|---|---|---|
| Ficha da campanha (manual) | acumulado até a data | `upsertCampanhaGastoSnapshot` (`src/lib/afiliados/snapshot.ts`) |
| Import CSV do produto | acumulado até a data (spec `campanha-afiliado`) | `import-csv/route.ts` |
| Ingestão automática (`CAMPANHA_DIARIO`) | gasto do dia | `ingestao-processar.ts` |

E os leitores também divergem:

- **Somam** `gasto` (assumem grão diário): `computeCampanhaRollups` → `Campanha.gastoTotalAcumulado` (exibido na ficha, na Oferta, usado pelas regras de teste/reteste), `painel.ts` (gasto do período, gasto após pausa), `regras/mensuracao-escala.ts` (gasto do mês), `regras/segmento.ts`.
- **Pegam o mais recente** (assumem acumulado): `computeProdutoRollups`, `produtos/page.tsx`, `api/produtos-afiliados` e `avaliarRitmoEntrega` na ficha (`snapshots[0].gasto`).

O comentário em `rollups.ts` já admite: "se misturar, a soma aqui superestima o gasto". O operador usa a ficha com entradas acumuladas esparsas, então o gasto exibido é a soma dos acumulados.

## Goals / Non-Goals

**Goals:**
- O valor informado na data mais recente é o gasto total da campanha.
- Um único significado para `CampanhaSnapshot.gasto`: gasto do período terminado em `dataSnapshot` (delta). Todos os leitores que somam continuam certos.
- Preservar o que o operador digitou, para exibir e para recalcular.

**Non-Goals:**
- Mudar a ingestão automática ou o envelope.
- Distribuir o delta entre os dias sem leitura (o gasto entre duas leituras manuais fica todo no dia da leitura posterior).
- Resolver campanhas que misturam ingestão automática e entrada manual além do que a regra de delta já dá.

## Decisions

### D1. Converter acumulado em delta na escrita (não mudar o leitor)

Nova coluna `CampanhaSnapshot.gastoAcumulado` (nullable) guarda o valor informado. Na escrita manual/CSV:

```
gastoAcumulado(D) = X
gasto(D)          = X − acumuladoAnterior(D)
acumuladoAnterior(D) = soma de gasto dos snapshots da campanha com dataSnapshot < D
```

Usar "soma de `gasto` anteriores" (e não "`gastoAcumulado` do snapshot anterior") faz a conta funcionar também se houver dias de ingestão antes — o acumulado anterior é o total real até ali.

**Alternativa rejeitada — rollup "latest" para a campanha:** quebraria a ingestão diária e todos os leitores por período (Painel, mensuração mensal), que somam `gasto`. **Alternativa rejeitada — coluna `origem` + dois cálculos de rollup:** duplicaria a lógica em cada leitor por período.

### D2. Monotonicidade validada no servidor

Acumulado não diminui. Ao gravar X em D:
- `X < acumuladoAnterior(D)` → 422 "O gasto acumulado não pode ser menor que o de DD/MM (US$ Y)."
- Se existe snapshot manual seguinte S (`dataSnapshot > D`, `gastoAcumulado` não nulo) e `X > S.gastoAcumulado` → 422 análogo.

Delta negativo distorceria Painel e mensuração; rejeitar é mais claro que aceitar e compensar.

### D3. Recalcular a leitura seguinte

Ao inserir/regravar D, o próximo snapshot com `gastoAcumulado` não nulo (S) tem `S.gasto = S.gastoAcumulado − acumuladoAnterior(S)` recalculado na mesma transação. Leituras posteriores a S não mudam (o acumulado delas é absoluto). Snapshots de ingestão (`gastoAcumulado` nulo) nunca são reescritos.

Lógica pura em `src/lib/afiliados/gasto-acumulado.ts` (`derivarDelta`, `validarMonotonia`), testável sem banco; `upsertCampanhaGastoSnapshot` e o import CSV a usam.

### D4. Rollup do produto = soma do gasto total das campanhas

`computeProdutoRollups` passa a somar todos os `gasto` de cada campanha (equivale a Σ `Campanha.gastoTotalAcumulado`). Receita e conversões continuam do snapshot mais recente (são acumulados reportados pelo Ads, só referência). Para entrada manual o número é o mesmo de antes; para ingestão diária passa a ficar certo.

### D5. Leitores de `snapshots[0].gasto`

- `produtos/page.tsx` e `api/produtos-afiliados`: "gasto da campanha" passa a vir de `Campanha.gastoTotalAcumulado`.
- `avaliarRitmoEntrega` (ficha, ESCALANDO): compara gasto com budget **diário** — deve receber o gasto do último dia (`snapshots[0].gasto`, o delta) **só** se o snapshot é de ingestão diária; com leitura manual esparsa o delta cobre vários dias e o ritmo vira `null` (sem dado diário). Alternativa: dividir delta pelo nº de dias desde a leitura anterior — fica como decisão de implementação se for trivial, senão `null`.

### D6. UI da ficha

Tabela de histórico: colunas "Acumulado informado" (`gastoAcumulado`, ou "—" na ingestão) e "Gasto no período" (`gasto`). Atualização otimista passa a recarregar a lista do servidor (o delta da linha seguinte pode ter mudado). Erro 422 aparece no `FormError` do bloco de gasto.

### D7. Palavras-chave em sanfona nos Índices do experimento

Escopo à parte do gasto, incluído nesta change a pedido do operador. Só UI, em `CampanhaIndicesPanel`.

- **Elemento nativo `<details>`/`<summary>`**, mesmo padrão já usado em `SopsOfertaClient` ("Outros SOPs"). Dá teclado, leitor de tela e estado aberto/fechado sem JS próprio. Alternativa rejeitada: botão + `aria-expanded` feito à mão — mais código pelo mesmo resultado.
- **O que recolhe:** só a tabela/cards de palavras-chave. O título do bloco vira o `<summary>` e o formulário "Adicionar palavra-chave" fica fora do `<details>`, sempre visível, porque adicionar não deve exigir abrir a lista.
- **Resumo no cabeçalho:** `Palavras-chave (23) · 18 ativas · 3 pausadas · 2 negativadas`, contado a partir do status vigente e da flag `negativado`, para o operador ler o estado sem expandir. Seta indicando aberto/fechado via CSS (`summary::marker` ou ícone que gira), com `prefers-reduced-motion` respeitado.
- **Estado inicial:** aberto quando há até 10 palavras-chave, recolhido acima disso. Depois que o operador abre ou fecha, a escolha fica em `localStorage` (`ce:indices:kw:<campanhaId>`) e vale nas próximas visitas a essa campanha. Lido em `useEffect` para não divergir da renderização do servidor.
- **Não esconder o que está em uso:** ao adicionar uma palavra-chave, a lista abre para mostrar a nova. Enquanto uma linha está em edição (`editId` de uma palavra-chave), o `<details>` fica aberto.
- **Fora do escopo:** Dispositivos (sempre três linhas), Locais e Públicos continuam abertos. `Bloco` ganha a opção `recolhivel` para estender depois sem refatorar.

## Risks / Trade-offs

- [Backfill identifica errado uma linha de ingestão como manual] → o SQL só converte campanhas que **não** têm nenhuma linha vinda da ingestão; antes de rodar, uma query de diagnóstico lista campanhas/linhas afetadas para conferência.
- [Delta concentrado no dia da leitura] → Painel por período atribui o gasto entre duas leituras à data da segunda. Aceito: com entrada esparsa não há dado melhor; documentado na ficha.
- [Operador não percebe que há palavras-chave escondidas] → o cabeçalho recolhido sempre mostra a contagem e o resumo por status; o estado escolhido fica salvo por campanha.
- [Corrida entre duas gravações simultâneas] → escrita + recálculo do seguinte em `$transaction`; risco baixo (operador único).

## Migration Plan

1. `prisma/sql/NN-gasto-acumulado-manual.sql` (idempotente):
   - `ALTER TABLE ... ADD COLUMN IF NOT EXISTS "gastoAcumulado" DECIMAL(14,2)`.
   - Backfill só onde `gastoAcumulado IS NULL` em campanhas sem linha de ingestão: `gastoAcumulado = gasto`; `gasto = gasto − LAG(gasto) OVER (PARTITION BY campanhaId ORDER BY dataSnapshot)` (primeira linha: `gasto` inalterado). Se a sequência tiver queda, a query de diagnóstico a aponta e a linha fica para correção manual.
   - Recalcular `Campanha.gastoTotalAcumulado`/`receitaConfirmadaAcumulada`/`roiReal`/`cpaReal` e o rollup do produto no próprio SQL (mesma conta das funções TS; o container de produção não roda `tsx`).
2. Rodar no VPS antes do merge na `main` (mesmo padrão dos SQL anteriores); `prisma db push` em dev.
3. Rollback: coluna nullable é inofensiva; reverter o backfill = `UPDATE SET gasto = gastoAcumulado WHERE gastoAcumulado IS NOT NULL` + recompute.

## Open Questions

- ~~Como reconhecer, no banco de produção, que uma campanha recebeu ingestão automática?~~ Resolvido: não há marca por linha (`RegistroColeta` é por fonte, e CSV e ingestão preenchem as mesmas métricas). O backfill converte só campanhas cuja série de `gasto` nunca diminui (assinatura de acumulado); série com queda é tratada como diária e mantida. `24a-diagnostico-gasto-acumulado.sql` lista a decisão por campanha para conferência antes de rodar. A ingestão passa a gravar `gastoAcumulado = null` explicitamente.
