## Why

Os doze SOPs de afiliados ainda descrevem o fluxo antigo de destrave e misturam marca proibida com review de fundo de funil. Quem segue o texto atual negativaria termo sem clique, colocaria sitelink na criação, trocaria de página para "melhorar índice" e usaria "Official Site" fora de brand bidding. O mentor trata isso como erro de leilão e de política, não como detalhe de redação.

## What Changes

- Reescrever o texto dos doze SOPs (nove numerados e três rotinas) (diária, semanal, mensal), na redação definida nesta change. Gatilho, categoria, ferramenta e `campoVinculado` de cada passo permanecem. Títulos das rotinas continuam sem número.
- Subir a versão dos SOPs 1–5 de 2.0.0 para 2.1.0 e a dos SOPs 6–9 e das rotinas de 1.0.0 para 1.1.0, para a execução já gravada continuar apontando o texto que foi seguido. Status não muda: 6–9 e rotinas seguem rascunho; 1–5 conservam o status que já têm.
- SOP 5 deixa de ter dupla negativação, sitelink e troca de página. A sequência passa a ser um estímulo por vez: aprovação, rede de pesquisa, CPA/orçamento, duplicação, e só então outra conta, fatiar leilões e Maximizar Cliques.
- SOP 2 separa marca proibida (meio de funil, marca negativada, sem "Official Site") de marca permitida com CPC inviável (review/UGC). Pop-up de cookie ganha exceção de GDPR na Europa.
- SOP 4 restringe "Official Site" a fundo de funil com brand bidding permitido e proíbe fixar posição de título.
- SOPs 7, 8, 9, 10 e 11 passam a citar o termômetro de checkout (~50–60% da comissão), o corte em 100% do teto, o teto de ~110% no incremento de CPA, a negativação diferente em Review e em Maximizar Cliques, e a checagem do link até o checkout.
- O resumo do item `teste.semTracao` na Fila deixa de mandar checar termos e anúncio ou trocar a estratégia de página. A regra de quando o item abre (janela, limiares, breakeven, prioridade) não muda.

## Capabilities

### New Capabilities

- `sops-afiliados-catalogo`: texto canônico dos doze SOPs de afiliados — título, descrição, gatilho, versão, passos, ferramenta e campo vinculado.

### Modified Capabilities

- `afiliados-ciclo-status`: o resumo de `teste.semTracao` acompanha o SOP 5 novo. Fora do breakeven pede o aumento gradual de CPA/orçamento; no breakeven aponta duplicação, outra conta, Maximizar Cliques ou encerrar, e não sugere troca de página.

## Impact

- **Banco:** `prisma/sql/21-sops-afiliados.sql` (banco novo) e um script novo idempotente para banco que já aplicou o 21. O 21 não regrava SOP que já tem gatilho. `ExecucaoSop` antigo permanece, com `versaoSop` anterior. No SOP 5 a lista de passos muda de tamanho, então os ids de passo desse SOP são recriados e um checklist em andamento deixa de casar.
- **Código:** texto do resumo em `src/lib/afiliados/regras/sem-tracao.ts`. Limiares, gatilhos, `campos.ts` e a UI de execução não ganham campo novo.
- **Fora:** promover rascunho a ativo; alterar números de limiar; escrever no Google Ads; renomear as rotinas para "SOP 10/11/12".
