## 1. Ficha

- [x] 1.1 No resumo, editar o bloco Radar abre `ModalOfertaForm` desta oferta e recarrega a ficha ao salvar; remover o link que ia para a lista `/afiliados/radar`
- [x] 1.2 Modal do bloco Operação grava status, comissão, budget, CPA, início, domínio, landing, checkout e critérios pelo PUT do produto, sem escrever na `OfertaDecisao`
- [x] 1.3 Estado vazio sem produto abre `ModalMigrarCampanha`; + Campanha segue o fluxo atual e abre a ficha da campanha criada

## 2. Radar

- [x] 2.1 Cabeçalho mantém importar CSV, nova oferta e domínios problemáticos
- [x] 2.2 `RadarTabela`: busca por nome, rede, vertical e geo; ordenação com vazios no fim; clique no nome abre `/afiliados/ofertas/{id}`; colunas, filtros, excluir e Go! permanecem
- [x] 2.3 Widget de estatística vira faixa compacta acima da tabela
- [x] 2.4 Tirar `CapitalAllocationWidget` e o modal de portfólio do Radar e colocá-los em `/afiliados/configuracao`

## 3. Catálogo

- [x] 3.1 Lista de `/afiliados/produtos` com busca, ordenação, seletor de colunas e preferência no navegador
- [x] 3.2 Nome com `ofertaDecisaoId` abre a ficha da oferta; sem oferta, abre a página do produto; sub-lista de campanhas permanece

## 4. SOP

- [x] 4.1 No modal de `/sops`, categoria `AFILIADOS` não mostra persona e envia `personaUsada: null`; as outras categorias mantêm o seletor
- [x] 4.2 Execução já gravada com slug continua visível; a coluna não é removida

## 5. Conferência

- [x] 5.1 Na ficha, editar EPC do Radar e comissão do produto e confirmar que um não altera o outro
- [x] 5.2 Importar CSV continua só no Radar; o Painel e a ficha não mostram essa ação
- [x] 5.3 Executar um SOP de afiliado em `/sops` grava `personaUsada` nulo; um SOP de onboarding ainda grava o slug
