## 1. Catálogo no SQL

- [x] 1.1 Atualizar o JSON e as versões em `prisma/sql/21-sops-afiliados.sql` para o catálogo de `specs/sops-afiliados-catalogo/spec.md` (1–5 em 2.1.0, 6–9 e rotinas em 1.1.0). Manter o early-return de SOP que já tem gatilho. Ajustar o comentário do arquivo para apontar o 23 como a revisão que regrava banco já migrado.
- [x] 1.2 Criar `prisma/sql/23-sops-afiliados-boas-praticas.sql`, idempotente: casa pelos doze títulos, atualiza descrição, versão e passos, conserva `status` e `gatilho`, insere em `RASCUNHO` só se o título não existir, grava `SopHistorico` com o marcador `sops-afiliados-boas-praticas` e não apaga `ExecucaoSop`.
- [x] 1.3 No 23, atualizar passo no lugar por `(sopId, ordem)` quando a quantidade não muda. No SOP 5, apagar os passos e inserir os cinco novos. Segunda execução, ao ver o marcador no histórico, não recria passo.
- [x] 1.4 Conferir o JSON dos dois scripts contra a spec: mesmos títulos (rotinas sem número), SOP 5 com cinco passos e sem sitelink/índice de qualidade, tokens `{{limiar:...}}` literais, ferramentas e `campoVinculado` iguais aos de hoje.

## 2. Resumo da Fila

- [x] 2.1 Extrair as duas frases de `teste.semTracao` para uma função pura ao lado de `avaliarSemTracao` em `src/lib/afiliados/regras/sem-tracao.ts`, e usá-la na criação do item. Fora do breakeven: aumento gradual de CPA/orçamento, sem termo e sem anúncio. No breakeven: não aumentar; duplicação, outra conta, Maximizar Cliques ou encerrar; sem "estratégia de página". Prioridade e detecção permanecem.
- [x] 2.2 Cobrir os dois ramos da frase em `sem-tracao.test.ts`. Os testes atuais de `avaliarSemTracao` continuam válidos.

## 3. Runbook

- [x] 3.1 Em `CLAUDE.md`, na ordem de SQL da visão gerencial, incluir `prisma/sql/23-sops-afiliados-boas-praticas.sql` depois do 21.
