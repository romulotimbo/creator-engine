## Context

A ficha em `/afiliados/ofertas/[id]` lê o bloco Radar e o bloco Operação e não grava nenhum dos dois. **Editar no Radar** aponta para `/afiliados/radar`, a lista, sem abrir a oferta. **Editar produto / + Campanha** sai para `/afiliados/produtos/[id]`.

O formulário do Radar já existe (`ModalOfertaForm`) e grava em `PATCH /api/afiliados/radar/[id]`, com score, completude e o modal de observações. A ficha do produto (`ProdutoFicha`) grava em `PUT` do produto e também cria campanha. São dois registros: na Pineal XT a comissão do Radar é US$ 154,61 e a do produto é US$ 77,41.

O Radar antigo já tem as três abas no cabeçalho. O miolo empilha o widget de capital, o widget de estatística e `RadarTabela`. CSV, nova oferta e domínios problemáticos só nascem nessa página. A tabela de Ofertas já busca, ordena (vazios no fim) e guarda colunas no navegador. A do Radar tem toggle de colunas e filtros, sem essa busca e sem essa ordenação.

Em `/sops`, o modal de executar pré-seleciona a primeira persona. `personaUsada` já é opcional na API. A execução na ficha da oferta não envia persona. SOPs de onboarding e anti-ban ainda são por persona.

## Goals / Non-Goals

**Goals:**

- Gravar na ficha o que a ficha já mostra, pelo formulário e pela API que já existem.
- Deixar CSV, nova oferta e domínios no cabeçalho do Radar.
- Trazer a lista do Radar e a do Catálogo para o mesmo gesto de tabela das Ofertas.
- Tirar o widget de capital de cima da lista.
- Executar SOP `AFILIADOS` sem pedir persona.

**Non-Goals:**

- CSV, nova oferta ou domínios na ficha.
- Apagar Radar, Catálogo ou as URLs.
- Unificar comissão do Radar com comissão do produto.
- Dropar `ExecucaoSop.personaUsada` ou esconder persona nos SOPs que não são de afiliado.
- Escrever no Google Ads.
- Mudar a fase calculada nem o travamento de `statusDecisao` em `EM_EXECUCAO`.

## Decisions

### D1 — O modal do Radar abre na ficha

**Decisão:** O bloco Radar da ficha tem a ação Editar, que abre `ModalOfertaForm` com os dados desta `OfertaDecisao`. Sucesso recarrega a ficha. O botão que levava à lista do Radar sai. Oferta sem registro de Radar (produto órfão) não mostra essa ação.

**Alternativa:** Deep link `/afiliados/radar?editar={id}`. Continua trocando de página e de layout. Foi o caminho que o operador recusou.

### D2 — Operação edita o produto, não o Radar

**Decisão:** O bloco Operação edita só os campos que ele mostra (status, comissão, budget de teste, CPA breakeven, início do teste, domínio, landing, checkout, critérios de pausa e de escala), num modal, pelo mesmo `PUT` da ficha do produto. Não reaproveita o `ModalOfertaForm`. **+ Campanha** continua o fluxo que já existe e, ao criar, abre a ficha da campanha. A página `/afiliados/produtos/[id]` permanece para o resto (observações longas, contas).

**Alternativa:** Embutir `ProdutoFicha` inteira na oferta. A ficha vira a página do catálogo.

### D3 — Go! na ficha quando ainda não há produto

**Decisão:** O estado vazio que hoje manda converter no Radar abre `ModalMigrarCampanha` ali. O Go! na linha do Radar permanece.

**Alternativa:** Só no Radar. Mantém o desvio que a ficha já denuncia no texto.

### D4 — Capital vai para Configuração

**Decisão:** `CapitalAllocationWidget` e o modal de configurar o portfólio saem do Radar e entram em `/afiliados/configuracao`, junto das contas e dos limiares. O widget não entra no Painel: o Painel já é retorno, fila e saúde. As regras do alerta não mudam.

**Alternativa:** Deixar o widget no Radar, compacto. Continua empurrando a lista. Subir para o Painel mistura configuração de capital com a fila do dia.

### D5 — A tabela antiga ganha o gesto da tabela nova, não outra lista

**Decisão:** `RadarTabela` passa a buscar por nome, rede, vertical e geo, e a ordenar por qualquer coluna com vazios no fim, no mesmo comportamento de `OfertasTabela`. O conjunto de colunas e os filtros já especificados (completude, vertical, status, rede, revisão) ficam. A preferência de colunas continua no navegador. Clicar no nome abre `/afiliados/ofertas/{id}`. Excluir e Go! continuam ações da linha.

O Catálogo ganha busca, ordenação e seletor de colunas com uma preferência só (não há grupos de fase). O nome de produto que tem `ofertaDecisaoId` abre a ficha da oferta. Produto sem oferta abre a página do produto. A sub-lista de campanhas e o link para a ficha da campanha permanecem.

O widget de estatística do Radar fica uma faixa compacta acima da tabela, porque são contagens desta lista. Não é um segundo painel.

**Alternativa:** Trocar `RadarTabela` pela `OfertasTabela`. Perde Go!, exclusão, filtros de completude e as colunas que a spec do Radar já exige.

### D6 — Persona só fora de Afiliados

**Decisão:** No modal de `/sops`, categoria `AFILIADOS` não mostra o seletor e envia `personaUsada: null`. As outras categorias mantêm o seletor. A execução na ficha não muda: já não envia persona. A coluna fica para o histórico e para os outros SOPs.

**Alternativa:** Remover persona de todo SOP. Quebra onboarding e anti-ban, que ainda são por persona.

## Risks / Trade-offs

- [Dois formulários na mesma ficha] → O rótulo do bloco diz o que está sendo gravado. Comissão do Radar e comissão do produto não compartilham campo.
- [Modal do Radar na ficha precisa do mesmo payload da lista] → A ficha carrega a `OfertaDecisao` no formato que `ModalOfertaForm` já aceita, em vez de um segundo formulário.
- [Catálogo e Ofertas passam a abrir a mesma ficha] → O catálogo deixa de ser o único lugar do produto. A página do produto continua para o que a ficha não edita.
- [Execução antiga de SOP de afiliado com slug de persona] → O dado permanece. A tela nova não pede outro.

## Migration Plan

Só UI e um ajuste do cliente de `/sops`. Sem SQL. Rollback é reverter o commit.

## Open Questions

Nenhuma que bloqueie. O destino do widget de capital ficou em Configuração, como leitura de portfólio ao lado dos limiares.
