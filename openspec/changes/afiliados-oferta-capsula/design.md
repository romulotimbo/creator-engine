## Context

- `src/app/(dashboard)/afiliados/ofertas/[id]/page.tsx` (≈500 linhas) é um server component único: carrega oferta (`OfertaDecisao`) ou, na falta dela, o produto sem Radar (o `[id]` pode ser `OfertaDecisao.id` **ou** `ProdutoAfiliado.id`), monta cabeçalho, faixa de números (gasto, comissão aprovada, ROI confirmado), abas por `?aba=` e o conteúdo de cada aba. `OfertaFichaProvider` envolve a página para os modais Editar radar / Editar operação / + Campanha / Converter.
- `src/app/(dashboard)/afiliados/campanhas/[id]/page.tsx` carrega a campanha e entrega a `CampanhaFichaClient` (≈750 linhas, client), que renderiza `PageHeader` + `AfiliadosMainNav` próprios e as seções (Decisão, Índices, Ajustes, Segmentos, Gasto, Resultados, Fila, Histórico de status, Operação, Ponte). Mutações chamam `router.refresh()`.
- Relação: `Campanha → ProdutoAfiliado (produtoId) → OfertaDecisao (ofertaDecisaoId, opcional)`. Toda campanha tem produto; nem todo produto tem oferta.
- ~10 pontos do app linkam `/afiliados/campanhas/${id}` (Painel, Fila, Radar, Catálogo, Comparativo, ProdutoFicha, ficha da oferta, modal de criar campanha).

## Goals / Non-Goals

**Goals:**
- Uma tela só: a oferta como moldura persistente; a campanha como parte dela.
- Números da oferta visíveis enquanto se analisa qualquer campanha dela.
- Pular entre as N campanhas da oferta sem voltar à lista.
- Nenhum link existente quebra.

**Non-Goals:**
- Não muda schema, SQL de produção, APIs nem regras/rollups.
- Não redesenha o conteúdo interno da ficha da campanha (seções ficam como estão).
- Não mexe na ficha do produto (`/afiliados/produtos/[id]`) nem no comparativo.
- Não cria visão "várias campanhas lado a lado".

## Decisions

### 1. Cápsula = `layout.tsx` em `ofertas/[id]`, campanha = rota aninhada
`ofertas/[id]/layout.tsx` renderiza cabeçalho, ações, faixa de números e abas; `ofertas/[id]/page.tsx` renderiza só o conteúdo da aba; `ofertas/[id]/campanhas/[campanhaId]/page.tsx` renderiza a ficha da campanha. O layout do App Router persiste entre navegações filhas — trocar de aba ou de campanha não remonta a moldura.
- *Alternativa:* `?aba=campanhas&campanha=<id>` na mesma página. Descartada: página já grande, URL da campanha fica frágil, e a campanha (client pesado) seria carregada junto do resto.
- *Alternativa:* painel lateral/drawer sobre a lista. Descartada: a ficha da campanha é longa e operacional (formulários, índices); espremida em drawer piora a análise.

### 2. Abas continuam em `?aba=` e viram nav client
Layouts não recebem `searchParams`. O nav de abas vira um client component (`OfertaAbasNav`) que lê `useSearchParams()` + `usePathname()`: em `/campanhas/<id>` a aba ativa é **Campanhas**; senão, `?aba=` (padrão Resumo). Links das abas apontam para `/afiliados/ofertas/[id]?aba=x`, então clicar numa aba estando dentro da campanha volta à visão da oferta. Contagens (Campanhas, Vendas, Decisões) vêm do layout como props.
- *Alternativa:* abas como segmentos de rota (`/ofertas/[id]/vendas`). Mais limpo, mas troca todas as URLs `?aba=` já em uso (links do Painel, SOPs). Fica para depois se houver motivo.

### 3. Carregador compartilhado com `cache()`
`src/lib/afiliados/oferta-capsula.ts` exporta `carregarCapsulaOferta(id)` envolvido em `React.cache`: resolve oferta/produto (mesma regra atual de fallback), campanhas (id, nome, status, geo, gasto, comissão, ROI), totais da oferta e contagens (vendas, itens de fila ABERTO). Layout e páginas chamam a mesma função; numa requisição a query roda uma vez. `notFound()` fica no carregador.
- A lógica de totais (`gasto`, `receita`, `roi`) sai do page.tsx para o carregador, com teste unitário de função pura (`totaisOferta(campanhas)`).

### 4. Faixa de números contextual
Na visão da oferta: gasto, comissão aprovada, ROI confirmado (como hoje) + decisões abertas. Com campanha aberta: os mesmos números da oferta **e**, ao lado, os da campanha com a parcela no total (`gasto campanha / gasto oferta`). O layout não sabe qual campanha está aberta; por isso passa os números de todas as campanhas (já carregados para a aba Campanhas) a um client component (`OfertaNumeros`) que lê `usePathname()` e mostra o bloco da campanha correspondente. Sem query extra.

### 5. Seletor e trilho da campanha
No topo da página da campanha: trilho `Campanhas › <nome>` (link volta para `?aba=campanhas`) e seletor (`<select>` acessível, rótulo "Campanha", opções com nome + status) que navega para outra campanha da mesma oferta. Com uma única campanha, o seletor some e fica só o trilho.

### 6. `CampanhaFichaClient` sem moldura própria
Remove `PageHeader` e `AfiliadosMainNav`; o título vira `h2` da seção ("Campanha <nome>") e as ações que estavam na barra (link do produto, painel Google Ads etc.) vão para uma barra de ações da própria seção. O `AfiliadosMainNav` global continua no layout da cápsula (a aba Ofertas já fica ativa por prefixo).

### 7. URL canônica e redirecionamento
- `/afiliados/campanhas/[id]` → server `redirect()` (307 do Next; permanente não é necessário) para `urlCampanha({ campanhaId, ofertaId: produto.ofertaDecisaoId ?? produto.id })`. Campanha inexistente → 404.
- Em `/ofertas/[id]/campanhas/[campanhaId]`, se a campanha não pertence à oferta do `[id]`, redireciona para a oferta correta (evita cápsula mostrando números de outra oferta). Se o `[id]` é o produto mas existe oferta, redireciona para o id da oferta (URL canônica única).
- Helper `urlCampanha()` em `src/lib/afiliados/urls.ts`; links que já têm oferta/produto à mão passam a usá-lo, os demais confiam no redirect.

### 8. Provider dos modais no layout
`OfertaFichaProvider` sobe para o layout, então Editar radar / Editar operação / + Campanha funcionam também com a campanha aberta. `onCreated` do modal de campanha navega para `urlCampanha()` da nova campanha. `router.refresh()` das mutações da campanha re-renderiza o layout, então os números da oferta se atualizam após gravar gasto/venda.

## Risks / Trade-offs

- [Layout + página carregam dados duplicados] → `React.cache` por requisição; página da campanha só busca o que é dela (snapshots, segmentos, ajustes, fila).
- [Cabeçalho alto empurra a ficha da campanha para baixo] → cápsula compacta: cabeçalho + faixa numa linha em desktop; resumo do Radar/Operação só aparece na aba Resumo, nunca na visão da campanha.
- [`useSearchParams` no nav exige `Suspense`] → envolver o nav em `<Suspense>` com fallback das abas sem estado ativo.
- [Links externos/favoritos para `/afiliados/campanhas/[id]`] → redirect permanece indefinidamente.
- [Campanha de produto sem oferta] → `[id]` = produto.id; cápsula já suporta esse caso hoje ("produto sem Radar").
- [Testes E2E/smoke que abrem `/afiliados/campanhas/<id>`] → seguem válidos via redirect; ajustar asserções que procuram o `PageHeader` antigo.

## Migration Plan

Só código. Deploy normal (push na `main`). Rollback = reverter o commit; nenhuma URL nova é persistida no banco.

## Open Questions

- Nenhuma bloqueante. Fica para avaliação depois do uso: tornar a faixa de números fixa (sticky) ao rolar a ficha da campanha.
