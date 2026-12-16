## Why

A ficha da oferta já mostra os dados do Radar e da operação, mas gravar esses dados manda o operador para o Radar antigo — e o botão abre a lista, não a oferta. Importar CSV e cadastrar oferta nova também só existem nessa tela, dois cliques depois do Painel. O miolo do Radar e do Catálogo continua com outro layout, empilhando widgets em cima de uma tabela diferente da de Ofertas. No SOP, a execução de afiliado não tem persona, mas a biblioteca em `/sops` ainda oferece o seletor e já vem com a primeira persona marcada.

## What Changes

- Na ficha, o bloco Radar abre o formulário já usado no Radar, desta oferta, sem sair da página. O bloco Operação abre a edição do produto. Comissão do Radar e comissão do produto continuam sendo campos diferentes. Oferta em execução não ganha seletor de fase nem de `statusDecisao`.
- Importar CSV, nova oferta e domínios problemáticos permanecem ações de lista, no cabeçalho do Radar. Não entram na ficha.
- A tabela do Radar e a lista do Catálogo passam a buscar, ordenar e escolher colunas como a tabela de Ofertas. A linha da oferta no Radar abre a ficha. O widget de capital sai do Radar e vai para Configuração.
- SOP da categoria Afiliados não pede persona. Os outros SOPs continuam pedindo. A coluna `personaUsada` não é apagada.

## Capabilities

### New Capabilities

_(nenhuma)_

### Modified Capabilities

- `afiliados-ofertas-unidade`: a ficha grava o bloco Radar e o bloco Operação no lugar, reusando os formulários existentes.
- `afiliados-radar-decisao`: a tabela do Radar ganha busca e ordenação no padrão de Ofertas; a linha abre a ficha; CSV, nova oferta e domínios ficam no cabeçalho.
- `capital-allocation-panel`: o widget deixa o Radar e passa a aparecer em Configuração.
- `produtos-afiliados`: a lista do Catálogo ganha busca, ordenação e colunas no mesmo padrão; o nome do produto ligado a uma oferta abre a ficha da oferta.
- `sops-gatilho`: executar SOP da categoria Afiliados não coleta nem grava persona.

## Impact

- **UI:** ficha `/afiliados/ofertas/[id]` (resumo), `/afiliados/radar`, `/afiliados/produtos`, `/afiliados/configuracao`, modal de executar em `/sops`.
- **API:** as mesmas rotas de escrita do Radar e do produto. `POST /api/sops/[id]/executar` segue aceitando `personaUsada` nulo; a UI de afiliado deixa de enviar slug.
- **Banco:** sem migration. `ExecucaoSop.personaUsada` permanece.
- **Fora:** CSV na ficha; apagar Radar, Catálogo ou as URLs antigas; tirar persona dos SOPs de onboarding, anti-ban e produção; escrever no Google Ads.
