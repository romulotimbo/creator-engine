## Why

A oferta tem N campanhas, mas as duas fichas vivem em telas separadas: a ficha da oferta (`/afiliados/ofertas/[id]`, abas Resumo · Campanhas · Vendas · Decisões · SOPs · Histórico) e a ficha da campanha (`/afiliados/campanhas/[id]`), que só mostra a navegação global (Painel · Ofertas · Configuração) e perde todo o contexto da oferta. Ao analisar uma campanha o operador precisa conferir os números da oferta (gasto total, comissão aprovada, ROI confirmado, decisões abertas) e hoje isso exige ir e voltar entre telas.

## What Changes

- A ficha da oferta passa a ser uma **cápsula externa**: cabeçalho da oferta (nome, fase, status do produto, ações), faixa de números da oferta e abas da oferta ficam fixos em todas as abas e também quando uma campanha está aberta.
- A campanha passa a abrir **dentro da cápsula**, em `/afiliados/ofertas/[id]/campanhas/[campanhaId]`, com a aba **Campanhas** ativa, um trilho "Campanhas › nome da campanha" e um seletor para pular entre as N campanhas da oferta sem sair da tela.
- Na visão da campanha, a faixa de números mostra a campanha **ao lado** da oferta (gasto, comissão, ROI da campanha e a parcela que ela representa no total da oferta).
- O conteúdo da ficha da campanha (Decisão, Índices, Ajustes, Segmentos, Gasto, Resultados, Fila, Histórico de status, Operação, Página de ponte) é mantido; somem o cabeçalho próprio e a barra de navegação duplicada.
- `/afiliados/campanhas/[id]` deixa de renderizar a ficha e **redireciona** para a URL dentro da oferta (links antigos, Fila, Painel, Radar e Catálogo continuam funcionando). Os links que já conhecem a oferta passam a apontar direto para a nova URL.
- Ações da oferta (Editar radar, Editar operação, + Campanha) ficam disponíveis também com a campanha aberta; criar campanha leva à campanha nova dentro da cápsula.

## Capabilities

### New Capabilities
<!-- nenhuma: a mudança reorganiza duas fichas já especificadas -->

### Modified Capabilities
- `afiliados-ofertas-unidade`: a "Ficha da oferta" vira cápsula persistente que contém a ficha de campanha como sub-visão da aba Campanhas, com seletor entre campanhas e números da oferta sempre visíveis.
- `campanha-ficha`: a ficha operacional da campanha passa a viver em `/afiliados/ofertas/[id]/campanhas/[campanhaId]`; `/afiliados/campanhas/[id]` vira redirecionamento; campanha de outra oferta na URL é corrigida para a oferta certa.

## Impact

- **Rotas:** novo `src/app/(dashboard)/afiliados/ofertas/[id]/layout.tsx` (cápsula) e `.../ofertas/[id]/campanhas/[campanhaId]/page.tsx`; `src/app/(dashboard)/afiliados/campanhas/[id]/page.tsx` vira redirect; `.../ofertas/[id]/page.tsx` perde cabeçalho e abas (passam ao layout).
- **Componentes:** `CampanhaFichaClient.tsx` (remove `PageHeader`/`AfiliadosMainNav`, ações próprias viram barra da seção), `OfertaFichaAcoes.tsx` (provider sobe para o layout; `onCreated` usa a URL nova), novo nav de abas client-side e seletor de campanhas.
- **Lib:** novo carregador de cápsula (`src/lib/afiliados/oferta-capsula.ts`) com `cache()` do React, compartilhado por layout e páginas; helper `urlCampanha()` para montar links.
- **Links:** ficha da oferta, `ProdutoFicha`, comparativo, `CatalogoClient`, Painel, Fila e Radar — atualizados quando a oferta está à mão, senão confiam no redirect.
- **Sem mudança** de schema, SQL de produção ou APIs (`/api/afiliados/campanhas/*` intactas).
