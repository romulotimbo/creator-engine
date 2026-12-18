## 1. Base: carregador e URLs

- [x] 1.1 Criar `src/lib/afiliados/urls.ts` com `urlCampanha({ campanhaId, ofertaId })` e `ofertaIdDoProduto({ id, ofertaDecisaoId })` (oferta quando existir, senão produto)
- [x] 1.2 Criar `src/lib/afiliados/oferta-capsula.ts` com função pura `totaisOferta(campanhas)` (gasto, comissão aprovada, ROI confirmado) e `parcelaCampanha(gastoCampanha, gastoOferta)`
- [x] 1.3 Testes Vitest de `totaisOferta`/`parcelaCampanha`: sem campanhas, gasto zero (ROI e parcela null), 400 × 100 = 25%; e de `urlCampanha`/`ofertaIdDoProduto` com e sem oferta
- [x] 1.4 No mesmo módulo, `carregarCapsulaOferta(id)` envolvido em `React.cache`: resolve oferta ou produto sem Radar (regra atual do page.tsx), campanhas com conta e rollups, statusLogs do produto, contagens (vendas, itens de fila ABERTO) e `notFound()` quando nada existe

## 2. Cápsula da oferta (layout)

- [x] 2.1 Criar `src/app/(dashboard)/afiliados/ofertas/[id]/layout.tsx` chamando `carregarCapsulaOferta`: `PageHeader` com ações, `AfiliadosMainNav`, badges de fase/status do produto e `MudarFaseOferta`, envolvendo tudo em `OfertaFichaProvider`
- [x] 2.2 Client component `OfertaAbasNav` (abas com contagem; aba ativa por `?aba=` ou "Campanhas" quando o path tem `/campanhas/`), envolto em `<Suspense>` no layout
- [x] 2.3 Client component `OfertaNumeros`: números da oferta (gasto, comissão, ROI, decisões abertas); com `/campanhas/<id>` no path, bloco da campanha ao lado com a parcela do gasto
- [x] 2.4 Enxugar `ofertas/[id]/page.tsx`: remover cabeçalho, faixa, abas e provider; reaproveitar `carregarCapsulaOferta` e buscar só os dados da aba ativa
- [x] 2.5 Na aba Campanhas, links das linhas passam a usar `urlCampanha`
- [x] 2.6 `OfertaFichaAcoes`: `onCreated` do modal de campanha navega para `urlCampanha` da nova campanha

## 3. Campanha dentro da cápsula

- [x] 3.1 Mover o loader de `campanhas/[id]/page.tsx` para `ofertas/[id]/campanhas/[campanhaId]/page.tsx` (extrair a montagem de `CampanhaFichaData` para uma função reutilizável)
- [x] 3.2 Validar pertencimento: campanha inexistente → 404; campanha de outra oferta ou `[id]` = produto que tem oferta → `redirect` para a URL canônica
- [x] 3.3 Componente `CampanhaTrilho`: link "Campanhas" para `?aba=campanhas`, nome da campanha e `<select>` rotulado com as campanhas da oferta (nome + status) que navega para a escolhida; select oculto com uma campanha só
- [x] 3.4 `CampanhaFichaClient`: remover `PageHeader` e `AfiliadosMainNav`; título vira cabeçalho de seção; ações da antiga barra (produto, Google Ads) vão para a barra da seção
- [x] 3.5 Conferir que `router.refresh()` após gravar gasto/venda/status atualiza também `OfertaNumeros`

## 4. Endereço antigo e links

- [x] 4.1 `src/app/(dashboard)/afiliados/campanhas/[id]/page.tsx` vira redirect para `urlCampanha` (404 se não existe); apagar o `CampanhaFichaClient.tsx` de lá após mover para local compartilhado
- [x] 4.2 Atualizar links que já têm produto/oferta à mão: `ProdutoFicha`, comparativo, `CatalogoClient`; manter os demais (Painel, Fila, Radar) no endereço antigo via redirect, ou trocar onde o dado já estiver no payload
- [x] 4.3 Ajustar testes/smoke E2E que abrem `/afiliados/campanhas/<id>` ou procuram o cabeçalho antigo

## 5. Verificação

- [x] 5.1 `npm test` e `npx tsc --noEmit` verdes
- [x] 5.2 No navegador (dev): abrir oferta → aba Campanhas → campanha; trocar campanha pelo seletor; trocar de aba; gravar gasto e ver os números da oferta mudarem; abrir `/afiliados/campanhas/<id>` antigo e cair na cápsula
- [ ] 5.3 Conferir oferta sem produto (sem aba de campanha navegável) e produto sem Radar (`[id]` = produto) — produto sem Radar verificado; banco de dev não tem nenhuma `OfertaDecisao`, então oferta com Radar e o redirect produto→oferta ficam para conferir com dados reais
- [x] 5.4 Atualizar `CLAUDE.md` (seção Afiliados) com a nova URL da campanha e a cápsula
