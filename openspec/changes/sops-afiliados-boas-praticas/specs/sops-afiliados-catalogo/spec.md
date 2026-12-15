## ADDED Requirements

### Requirement: Aplicação idempotente do catálogo
Aplicar o catálogo SHALL atualizar o SOP de afiliados já existente pelo título canônico, SHALL NOT criar um segundo SOP com o mesmo título e SHALL NOT apagar `ExecucaoSop`. Num SOP que já existe, `status` e `gatilho` SHALL permanecer. Se o título não existir, o sistema SHALL criar o SOP em `RASCUNHO` com a categoria `AFILIADOS` e o gatilho deste catálogo. A descrição gravada SHALL conservar o token `{{limiar:chave}}` literal. Números escritos na prosa (110%, 50–60%, 100%, 50% a 70%) SHALL NOT virar limiar novo. Passo sem descrição neste catálogo SHALL ter descrição nula.

#### Scenario: Segunda aplicação
- **WHEN** o catálogo é aplicado outra vez depois de gravado
- **THEN** continua existindo um único SOP com o título `5. Destravar campanha (sem tração)` e as execuções anteriores permanecem

#### Scenario: Token de limiar fica literal
- **WHEN** o passo "Valor de comissão" do SOP 1 é lido do banco
- **THEN** a descrição contém `{{limiar:afiliados.comissaoMinimaUsd}}`

### Requirement: SOP 1 Escolha dos produtos
O SOP de título `1. Escolha dos produtos` SHALL ter versão `2.1.0`, gatilho `fase:GARIMPO` e descrição `Pontos a analisar para escolher os produtos a testar (oferta em Garimpo).` Os passos, nesta ordem, SHALL ser:

1. Título `Valor de comissão`. Descrição `A partir de US$ {{limiar:afiliados.comissaoMinimaUsd}}. Valor pesa no desempate. Comissões muito altas (acima de US$ 170–180) exigem caixa maior para validar o teto de teste e costumam indicar ofertas de vida mais curta.` Campo `oferta.comissaoValor`.
2. Título `Verificar se páginas estão funcionando`. Descrição `Verificar se possui TSL/DTC funcional. VSL não serve como página final direta de fundo de funil (caso seja o único link disponível, exige página ponte robusta/advertorial educativo).`
3. Título `Verificar se afiliação é imediata ou depende de aprovação`. Descrição `Se depender de aprovação, avaliar se vale a pena as exigências e restrições contratuais.`
4. Título `Organizar produtos escolhidos para comparar e escolher`. Descrição `Separar nas ferramentas de garimpo e mover a oferta para Análise no Creator Engine.` Ferramenta `Creator Engine`.
5. Título `Definir tipo de campanha e palavras-chave para buscar dados de leilão no planejador`. Descrição `Usar IA para organizar (Gemini com notebook arquitetura da liberdade). Registrar volume no Radar (piso de teste: {{limiar:teste.pisoVolumeBuscaMensal}}/mês), cruzando com o Google Trends caso o Planejador ainda não mostre volume de produtos recém-escalados.` Ferramenta `Gemini`.
6. Título `Verificar no Google Imagens se o produto tem fundo de funil viável`. Descrição `Simular a busca no país-alvo: imagens aleatórias = falso fundo de funil (homônimos). Aproveitar e mapear os termos mais buscados e variações para negativação.` Ferramenta `Usearchfrom`.

#### Scenario: Comissão deixa de tratar CPA alto como atalho de vida curta
- **WHEN** o catálogo do SOP 1 está gravado
- **THEN** o passo "Valor de comissão" diz que comissão acima de US$ 170–180 exige caixa maior para validar o teto de teste

### Requirement: SOP 2 Escolha da estratégia e Documentação
O SOP de título `2. Escolha da estratégia e Documentação` SHALL ter versão `2.1.0`, gatilho `fase:ANALISE` e descrição `Depois de escolhido o produto, documentar métricas e definir o tipo de página ponte (oferta em Análise).` Os passos, nesta ordem, SHALL ser:

1. Título `Criar documentação do histórico do produto`. Sem descrição. Ferramenta `Claude`.
2. Título `Análise no NotebookLM para a estratégia por tipo de produto`. Descrição `Comparar com a análise do Claude.` Ferramenta `notebooklm`.
3. Título `Métricas: Tendência`. Descrição `Tendência de tráfego dos últimos 30 dias que subsidiou a decisão.` Campo `oferta.tendenciaTrafego30d`.
4. Título `Métricas: Volume de buscas`. Descrição `Volume mensal de busca do termo principal (Planejador, filtro inglês/país-alvo).` Campo `oferta.volumeBuscaMensal`.
5. Título `Métricas: CPC`. Descrição `CPC médio esperado dos principais termos (o CPC do planejador é só estimativa de leilão; validar na planilha PET).` Campo `oferta.cpcMedioEsperado`.
6. Título `Métricas: Breakeven`. Descrição `CPA de breakeven: noção de custo de conversão e valor limite para o teste.` Ferramenta `Flow Spy`. Campo `oferta.cpaAlvoBreakeven`.
7. Título `Métricas: Orçamento de teste`. Descrição `Orçamento alocado ao teste. CPA alvo inicial = {{limiar:teste.cpaInicialPctComissao}} % da comissão (padrão 50% a 70%); estratégia de incremento e orçamento diário em valor quebrado.` Campo `oferta.budgetTesteAlocado`.
8. Título `Marca permitida (brand bidding)?`. Descrição `Conferir as regras da plataforma (No Branding Bidding / No Bottom of Funnel). Na dúvida, e-mail ao suporte do produtor. Registrar o resultado no Radar (marca permitida).`
9. Título `Estratégia de oferta: marca permitida + busca estável ou em queda`. Descrição `Fundo de funil puro: pop-up de cookie (fuga zero). Exceção: para tráfego na Europa (GDPR), evitar pop-up invasivo de cookie e usar verificação de idade/país ou página estruturada.`
10. Título `Estratégia de oferta: marca permitida + oferta em forte pico de escala (ou destino apenas VSL)`. Descrição `Página robusta / TSL ou advertorial educativo para responder dúvidas e quebrar objeções antes do clique.`
11. Título `Estratégia de oferta: marca proibida (No Brand Bidding)`. Descrição `Meio de funil (buscas pela dor, solução, mecanismo ou ativos): página robusta / advertorial educativo completo, sem citar a marca nos anúncios/domínio, com IA Max desativada e nome da marca negativado.`
12. Título `Estratégia de oferta: marca permitida + CPC da marca inviável ou busca por leilão barato`. Descrição `Fundo de funil Review / UGC ([produto] review, works, scam): página de review completa (desde que o produtor não proíba anúncios negativos).`
13. Título `Estrutura de campanha: mapear termos de busca`. Descrição `Começar sempre em correspondência de frase (testando variações em maiúscula e minúscula); evitar correspondência ampla. Reservar correspondência exata + frase apenas para campanhas em Maximizar Cliques.`
14. Título `Estrutura de campanha: mapear termos negativos`. Descrição `Base: affiliate, affiliates, amazon, walmart + termos do falso fundo de funil. Se houver restrição de marca (No Brand Bidding), incluir obrigatoriamente todas as variações da marca (exata, frase e ampla) antes de ativar.`
15. Título `Estrutura de campanha: sitelinks`. Descrição `Só documentar; não adicionar na criação — aumenta a superfície para reprovação. Entram 24h–48h após a campanha qualificar.`
16. Título `Estrutura de campanha: anúncios`. Descrição `Títulos (até 30 caracteres) e descrições (até 90 caracteres) alinhados à página de destino, sem promessas médicas proibidas e sem fixar posições.`

#### Scenario: Marca proibida não cai em review
- **WHEN** o catálogo do SOP 2 está gravado
- **THEN** o passo de marca proibida descreve meio de funil com marca negativada, e o passo de review exige marca permitida com CPC inviável ou leilão barato

#### Scenario: Pop-up na Europa
- **WHEN** o catálogo do SOP 2 está gravado
- **THEN** o passo de busca estável ou em queda cita a exceção de GDPR para pop-up de cookie

### Requirement: SOP 3 Criação da Landing Page e configuração
O SOP de título `3. Criação da Landing Page e configuração` SHALL ter versão `2.1.0`, gatilho `fase:APROVADA` e descrição `Colocar a página do produto em produção conforme os parâmetros definidos (oferta Aprovada).` Os passos, nesta ordem, SHALL ser:

1. Título `Reunir assets do produto`. Sem descrição.
2. Título `Criar DNS na Hostinger`. Descrição `Domínio genérico em inglês (nunca usar o nome da marca no domínio ou subdomínio). Colocar o nome do produto apenas no caminho da URL quando permitido.` Ferramenta `Hostinger`. Campo `oferta.domainUsed`.
3. Título `Criar landing page conforme parâmetros`. Descrição `Layout fuga zero (sem menus ou links externos), Advertising Disclosure no topo, atenção ao copy e às regras (clonagem permitida apenas em Econ, nunca em Nutra). Botão de afiliado em cada dobra com rastreamento de SubID.` Ferramenta `Cursor`. Campo `produto.linkLanding`.
4. Título `Revisão do copy`. Descrição `Confirmar adequação às políticas do Google Ads, ausência de promessas médicas de cura/tratamento e veracidade das informações conforme a página oficial do produto.`
5. Título `Criação da tag do Google`. Sem descrição.

#### Scenario: Domínio sem a marca
- **WHEN** o catálogo do SOP 3 está gravado
- **THEN** o passo de DNS diz para não usar o nome da marca no domínio ou subdomínio

### Requirement: SOP 4 Estrutura de Campanha
O SOP de título `4. Estrutura de Campanha` SHALL ter versão `2.1.0`, gatilho `evento:CAMPANHA_NOVA` e descrição `Configuração de campanha nova no Google Ads (mínimo esforço viável).` Os passos, nesta ordem, SHALL ser:

1. Título `Tipo de campanha`. Descrição `Vendas → Rede de pesquisa pura. Nada de Performance Max, Geração de Demanda ou Display.`
2. Título `Redes`. Descrição `Desmarcar Display e Parceiros de Pesquisa (vêm marcadas por padrão).`
3. Título `Estratégia de lance`. Descrição `Conversões com CPA desejado = {{limiar:teste.cpaInicialPctComissao}} % da comissão (valor decidido no SOP 2). Nunca deixar sem teto e nunca usar CPA bombado.`
4. Título `Locais`. Descrição `EUA + Canadá + Austrália (Reino Unido/Nova Zelândia opcionais), marcando a opção "Presença". Seguir os países aceitos pela oferta.`
5. Título `Idiomas`. Descrição `Todos.`
6. Título `IA Max`. Descrição `Desativado (e Expansão de URL desativada), principalmente em conta nova ou com restrição de marca.`
7. Título `Ad groups`. Descrição `Criar estruturas diferentes para testes e comparações quando necessário, usando palavras-chave em correspondência de frase.`
8. Título `URL final`. Descrição `Inserir URL da landing page com os parâmetros de UTM do rastreador.`
9. Título `Criação de anúncio`. Descrição `Estrutura básica para evitar reprovação, conforme documentação, sem fixar posições de títulos. Usar "Official Site" apenas em fundo de funil quando permitido pelo produtor (nunca em meio de funil ou review).`
10. Título `Criação e configuração de postback`. Descrição `subid = id da Campanha no Creator Engine (é ele que liga a venda à campanha). Conferir a venda de teste em Vendas antes de ativar.`

#### Scenario: Official Site só com brand bidding
- **WHEN** o catálogo do SOP 4 está gravado
- **THEN** o passo "Criação de anúncio" restringe "Official Site" a fundo de funil permitido pelo produtor e proíbe fixar posição de título

### Requirement: SOP 5 Destravar campanha
O SOP de título `5. Destravar campanha (sem tração)` SHALL ter versão `2.1.0`, gatilho `regra:teste.semTracao` e descrição `Campanha publicada e Qualificada, mas parada com zero ou pouquíssimas impressões. Aplicar um estímulo por vez a cada 24h, nunca todos no mesmo dia.` SHALL ter exatamente cinco passos, nesta ordem:

1. Título `Verificar status de aprovação dos anúncios e da conta`. Descrição `Anúncio reprovado/limitado, verificação de anunciante ou pagamento pendente travam a entrega antes de qualquer lance.`
2. Título `Conferência básica de redes e configurações (Dia 1)`. Descrição `Confirmar na coluna da campanha se aparece apenas o ícone da lupa (Rede de Pesquisa pura) e garantir que Rede de Display, Parceiros de Pesquisa e IA Max estejam desativados, com CPA desejado em {{limiar:teste.cpaInicialPctComissao}} % da comissão.`
3. Título `Ajuste gradativo de CPA e orçamento (Dias 1 a 7)`. Descrição `Sem impressões/cliques: aumentar CPA desejado e orçamento diário em {{limiar:teste.semTracao.incrementoPct}} % a cada 24 horas até começar a rodar. Respeitar o teto de ~110% da comissão (proibido usar "CPA bombado", que inflaciona o CPC da conta).`
4. Título `Duplicação controlada de grupos ou campanhas (Após 4 a 7 dias sem rodar)`. Descrição `Copiar e colar o grupo de anúncios variando levemente o CPA entre eles (ex.: 70% e 80%) ou duplicar a campanha inteira ajustando levemente o valor (máximo 1–2 duplicações por dia, nunca grupos e campanhas ao mesmo tempo).`
5. Título `Troca de conta, diversificação e migração para Maximizar Cliques (Após 1 a 2 semanas)`. Descrição `Testar a estrutura em outra conta de anúncios e priorizar rodar 3–5 produtos diferentes ("fatiar leilões") em vez de forçar um único produto em várias contas. Em contas novas, manter ativa uma campanha de aquecimento simples (ex.: "receita de bolo", Maximizar Cliques sem teto, de US$ 1/dia reduzindo até US$ 0,10/dia, sem nunca pausar). Como último recurso (~8 dias sem entrega), migrar para Maximizar Cliques com limite de CPC máximo definido — reestruturando palavras em Frase e Exata e carregando a lista prévia de negativas antes de rodar.`

Nenhum passo deste SOP SHALL citar sitelink, dupla negativação, índice de qualidade ou troca de estratégia de página.

#### Scenario: Destrave em cinco estímulos
- **WHEN** o catálogo do SOP 5 está gravado
- **THEN** existem exatamente cinco passos, o terceiro se chama `Ajuste gradativo de CPA e orçamento (Dias 1 a 7)`, e nenhum passo menciona sitelink nem índice de qualidade

### Requirement: SOP 6 Reteste
O SOP de título `6. Reteste` SHALL ter versão `1.1.0`, gatilho `regra:reteste` e descrição `Oferta que já vendeu e parou, ou que empatou: decidir se testa mais uma comissão, reduz CPA ou desiste. Tempo não importa — custo × retorno importa.` Se o SOP já existia em rascunho, SHALL continuar em rascunho. Os passos, nesta ordem, SHALL ser:

1. Título `Confirmar que os cliques eram qualificados`. Descrição `Termos de pesquisa: clique em termo errado não conta como teste. Se o teste foi contaminado, aplicar dupla negativação e recomeçar a contagem.`
2. Título `Ler o histórico de vendas da campanha`. Descrição `1 a 3 vendas ainda é cedo para julgar: testar mais 1 comissão antes de decidir.`
3. Título `Conferir a tendência do produto`. Descrição `Trends/Planejador. Estável ou crescendo + empatando: testar mais 1–2 comissões. Caindo: reduzir o CPA em 5–10% e aproveitar a cauda.`
4. Título `Definir o fôlego do reteste`. Descrição `Teto de {{limiar:folego.tetoInicialUsd}} USD sem caixa formado; {{limiar:folego.tetoCaixaFormadoUsd}} USD com caixa formado.`
5. Título `Verificar link de afiliado e grupo de comissão`. Descrição `Clicar no próprio link até o checkout; conferir na plataforma se a comissão não foi rebaixada (brand bidding).`
6. Título `Aplicar e registrar o ajuste`. Descrição `Registrar o ajuste (CPA/orçamento) na campanha para a Fila medir o efeito.`
7. Título `Considerar outra conta`. Descrição `Mesma campanha em outra conta pode performar muito diferente. Preferir espalhar entre 3–5 produtos a insistir no mesmo em várias contas.`

#### Scenario: Reteste confere o link até o checkout
- **WHEN** o catálogo do SOP 6 está gravado
- **THEN** o passo do link de afiliado manda clicar até o checkout

### Requirement: SOP 7 Otimização por segmento
O SOP de título `7. Otimização por segmento` SHALL ter versão `1.1.0`, gatilho `regra:escala.otimizacaoSegmento` e descrição `Campanha com conversões: ajustar lance por país, dispositivo e público com base em custo por conversão — nunca em CPC isolado.` Se o SOP já existia em rascunho, SHALL continuar em rascunho. Os passos, nesta ordem, SHALL ser:

1. Título `Análise de performance e termômetro de teste`. Descrição `Métricas primárias (venda/lucro/ROI) primeiro; secundárias (CPC médio na planilha PET, CTR, impressões) só como bússola. Conferir se há pelo menos 1 checkout ao atingir ~50–60% da comissão e mínimo de {{limiar:segmento.volumeMinimoConversoes}} conversões por segmento antes de cortar fatias.`
2. Título `Análise de localização`. Descrição `CPA, ROI e CPC médio por país. Aumentar o ajuste de lance (+10% a +30%) nos países eficientes e diminuir (ou excluir) onde o custo esgotou a comissão sem retorno.`
3. Título `Otimização de dispositivos`. Descrição `Análise de eficiência, não de custo: cliques caros no computador podem reverter em lucro maior que no smartphone. Ajustar lances conforme o CPA real.`
4. Título `Ajuste de público-alvo e renda`. Descrição `Mesma análise dos dispositivos baseada em dados reais, com a regra obrigatória de nunca excluir o público "Desconhecido" (concentra usuários de iPhone/alta renda com bloqueio de rastreamento).`

#### Scenario: Termômetro antes de cortar segmento
- **WHEN** o catálogo do SOP 7 está gravado
- **THEN** o primeiro passo cita checkout por volta de 50–60% da comissão e proíbe excluir o público Desconhecido no passo de público

### Requirement: SOP 8 Escalar campanha
O SOP de título `8. Escalar campanha` SHALL ter versão `1.1.0`, gatilho `fase:ESCALA,regra:escala.gatilho,regra:escala.ajuste5a10,regra:escala.recuo` e descrição `Campanha validada: subir orçamento/CPA de forma gradual. A régua é o mês inteiro, não o dia.` Se o SOP já existia em rascunho, SHALL continuar em rascunho. Os passos, nesta ordem, SHALL ser:

1. Título `Confirmar o gatilho de escala com vendas aprovadas`. Descrição `Pelo menos {{limiar:escala.volumeMinimoVendas}} vendas aprovadas e ROI acima de {{limiar:escala.roiMinimoFolga}} (fração). Decidir pelo ROI confirmado, não pelo projetado.`
2. Título `Subir orçamento e CPA gradualmente`. Descrição `Incrementos de 5–10% a cada 24h (respeitando o teto de ~110% da comissão para o CPA). Nunca CPA bombado — encarece o CPC médio da conta de forma permanente.`
3. Título `Ativar o upload de conversão offline`. Descrição `Conferir que as vendas aprovadas estão subindo para o Google Ads (Configuração → Limiares: conversaoOffline.ativoPorFase).`
4. Título `Adicionar recursos à campanha qualificada`. Descrição `Sitelinks (?src=SL1, SL2… ou âncoras #), snippets estruturados, frases de destaque, imagens e logo. Recusar recomendações do Google que abrem a entrega (correspondência ampla, parceiros de pesquisa), mantendo a pontuação de otimização acima de ~55–60%.`
5. Título `Avaliar duplicação/separação de campanhas`. Descrição `Produto de alto volume: campanha só EUA + campanha demais países. Variar levemente o CPA entre duplicatas.`
6. Título `Acompanhar o recuo`. Descrição `Se o ROI cair após um ajuste, a Fila sugere recuar. Dias negativos isolados são normais; olhe a semana e o mês.`
7. Título `Registrar ajustes`. Descrição `Todo ajuste de orçamento/CPA registrado na campanha (base da mensuração mensal).`

#### Scenario: Escala respeita o teto de CPA
- **WHEN** o catálogo do SOP 8 está gravado
- **THEN** o passo de subir orçamento e CPA cita o teto de ~110% da comissão

### Requirement: SOP 9 Pausar ou encerrar oferta
O SOP de título `9. Pausar / Encerrar oferta` SHALL ter versão `1.1.0`, gatilho `regra:teste.tetoComissao,regra:escala.mensuracaoMensal,fase:PAUSADA` e descrição `Teste estourou o teto sem venda ou o ROI mensal caiu abaixo do mínimo: tirar do ar com registro, sem perder o aprendizado.` Se o SOP já existia em rascunho, SHALL continuar em rascunho. Os passos, nesta ordem, SHALL ser:

1. Título `Confirmar o critério com dados`. Descrição `Teste: gasto qualificado atingiu 100% do teto da comissão sem venda (ou passou de 60% sem nenhum checkout e sem perspectiva). Escala: ROI mensal abaixo de {{limiar:escala.roiMinimoMensal}} (fração).`
2. Título `Descartar teste contaminado`. Descrição `Se os cliques foram em termos errados, o teste não vale: corrigir negativos (dupla negativação) e retestar em vez de pausar.`
3. Título `Pausar no Google Ads`. Descrição `Pausar campanhas (e grupos) no Ads. O Creator Engine não escreve no Google Ads — ação manual.`
4. Título `Refletir o status no Creator Engine`. Descrição `Pausar as campanhas aqui (o produto pausa sozinho quando nenhuma fica no ar). Encerrar só quando não pretende voltar.`
5. Título `Conferir divergência de gasto`. Descrição `Nos dias seguintes, o Painel mostra campanha pausada com gasto. Se aparecer, a campanha continua ativa no Ads.`
6. Título `Registrar o aprendizado`. Descrição `Motivo da pausa e o que testar diferente. Oferta em queda pode reviver: deixar a revisão agendada no Radar.`

#### Scenario: Corte do teste em 100% ou em 60% sem checkout
- **WHEN** o catálogo do SOP 9 está gravado
- **THEN** o passo de critério cita 100% do teto sem venda e 60% sem checkout

### Requirement: Rotina diária do afiliado
O SOP de título `Rotina diária do afiliado` SHALL ter versão `1.1.0`, gatilho `rotina:DIARIA` e descrição `Checklist curto do dia: dados confiáveis, vendas em dia e decisões abertas.` O título SHALL NOT ganhar prefixo numérico. Se o SOP já existia em rascunho, SHALL continuar em rascunho. Os passos, nesta ordem, SHALL ser:

1. Título `Zerar o bloco Saúde do Painel`. Descrição `Não-reconciliados, divergência de gasto, snapshots atrasados, vendas sem campanha.`
2. Título `Lançar e atualizar vendas`. Descrição `Novas vendas e mudanças de status (pendente → aprovada/cancelada/estornada).`
3. Título `Termos de pesquisa das campanhas rodando (Dupla Negativação)`. Descrição `Conferir buscas reais, validar termos estranhos no Google Imagens/Search From e negativar na aba Termos de pesquisa + manualmente como radical/palavra isolada em Palavras-chave negativas (nunca negativar o nome do produto). Em campanhas de Review, manter dúvidas legítimas (works, scam, ingredients); em Maximizar Cliques, negativar curiosos.`
4. Título `Resolver a Fila de decisão`. Descrição `Confirmar, adiar ou dispensar cada item; registrar os ajustes aplicados no Ads.`

#### Scenario: Negativação diária distingue Review de Maximizar Cliques
- **WHEN** o catálogo da rotina diária está gravado
- **THEN** o passo de termos manda manter works, scam e ingredients em Review e negativar curiosos em Maximizar Cliques

### Requirement: Rotina semanal do afiliado
O SOP de título `Rotina semanal do afiliado` SHALL ter versão `1.1.0`, gatilho `rotina:SEMANAL` e descrição `Revisão da semana: pipeline de novas ofertas e qualidade das vendas.` O título SHALL NOT ganhar prefixo numérico. Se o SOP já existia em rascunho, SHALL continuar em rascunho. Os passos, nesta ordem, SHALL ser:

1. Título `Revisar o topo do Garimpo`. Descrição `Ofertas com maior score e revisões vencidas no Radar; manter 3–5 produtos em teste ao mesmo tempo ("fatiar leilões").`
2. Título `Revisar termos com revisão vencida`. Descrição `Termos de demanda com próxima revisão vencida (nextReviewAt).`
3. Título `Conferir a taxa de aprovação por plataforma e links ativos`. Descrição `Taxa usada no ROI projetado; queda forte pede investigação (estornos, comissão rebaixada). Clicar nos links de afiliado das campanhas ativas até o checkout e revisar congruência dos anúncios.`
4. Título `Locais, dispositivos e público das campanhas com venda`. Descrição `Checklist de segmento (SOP 7) quando houver conversões suficientes.`

#### Scenario: Semana inclui o clique até o checkout
- **WHEN** o catálogo da rotina semanal está gravado
- **THEN** o passo de taxa de aprovação manda abrir o link de afiliado até o checkout

### Requirement: Rotina mensal do afiliado
O SOP de título `Rotina mensal do afiliado` SHALL ter versão `1.1.0`, gatilho `rotina:MENSAL` e descrição `Fechamento do mês: retorno confirmado e decisão de continuar ou recuar.` O título SHALL NOT ganhar prefixo numérico. Se o SOP já existia em rascunho, SHALL continuar em rascunho. Os passos, nesta ordem, SHALL ser:

1. Título `Fechamento do mês`. Descrição `Gasto × comissão confirmada por oferta; lançar custos e receitas no Financeiro.`
2. Título `Mensuração mensal das campanhas em escala`. Descrição `ROI mensal contra {{limiar:escala.roiMinimoMensal}} (fração); itens da Fila escala.mensuracaoMensal.`
3. Título `Revisar limiares`. Descrição `Configuração → Limiares: ajustar com base no mês (taxa de aprovação, tetos de fôlego).`
4. Título `Conferir grupos de comissão nas plataformas`. Descrição `Comissão rebaixada sem aviso derruba o ROI.`

#### Scenario: Mês continua fechando por ROI confirmado
- **WHEN** o catálogo da rotina mensal está gravado
- **THEN** o passo de mensuração compara o ROI mensal a `{{limiar:escala.roiMinimoMensal}}`
