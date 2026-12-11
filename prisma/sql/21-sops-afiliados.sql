-- 21-sops-afiliados.sql — SOPs do papel de afiliado (change afiliados-visao-gerencial, F4)
--
-- Rodar DEPOIS de 20-afiliados-visao-gerencial.sql (precisa de Sop.gatilho,
-- SopPasso.campoVinculado e do valor AFILIADOS em CategoriaSop):
--   psql -U romulo_db_user -d personal_db -f prisma/sql/21-sops-afiliados.sql
--
-- O que faz:
--   * Reorganiza os 5 SOPs existentes (casados por título): numeração, categoria
--     AFILIADOS, gatilho, campos vinculados, critérios como {{limiar:chave}}.
--   * "Destravar campanha Google Ads" vira "5. Destravar campanha (sem tração)"
--     (passos 0–5 + verificação de aprovação) e nasce "7. Otimização por segmento"
--     (antigos passos 6–9).
--   * Cria em RASCUNHO: 6. Reteste, 8. Escalar, 9. Pausar/Encerrar e as rotinas
--     diária/semanal/mensal — base metodológica do mentor (Google Ads afiliados);
--     revisar antes de passar para ATIVO.
--
-- Idempotente e conservador: um SOP que JÁ tem gatilho é considerado reorganizado
-- (ou editado por você depois) e NÃO é tocado de novo. Cada alteração registra
-- uma linha em SopHistorico. Execuções antigas (ExecucaoSop) ficam intactas e
-- guardam a versão seguida.
SET search_path TO creator_engine;

CREATE OR REPLACE FUNCTION pg_temp.aplicar_sop(
  p_titulos_match TEXT[],
  p_titulo        TEXT,
  p_categoria     TEXT,
  p_descricao     TEXT,
  p_gatilho       TEXT,
  p_versao        TEXT,
  p_mudanca       TEXT,
  p_passos        JSONB
) RETURNS VOID AS $fn$
DECLARE
  v_id      TEXT;
  v_gatilho TEXT;
  v_passo   JSONB;
  v_ordem   INT := 0;
BEGIN
  SELECT id, gatilho INTO v_id, v_gatilho
    FROM "Sop"
   WHERE titulo = ANY(p_titulos_match || p_titulo)
   ORDER BY (titulo = p_titulo) DESC, "createdAt"
   LIMIT 1;

  IF v_id IS NOT NULL AND v_gatilho IS NOT NULL THEN
    RAISE NOTICE 'SOP "%" já reorganizado — mantido como está', p_titulo;
    RETURN;
  END IF;

  IF v_id IS NULL THEN
    v_id := 'sop' || substr(md5(random()::text || clock_timestamp()::text), 1, 22);
    INSERT INTO "Sop" (id, titulo, categoria, versao, status, descricao, gatilho, "createdAt", "updatedAt")
    VALUES (v_id, p_titulo, p_categoria::"CategoriaSop", p_versao, 'RASCUNHO', p_descricao, p_gatilho, now(), now());
    RAISE NOTICE 'SOP "%" criado (rascunho)', p_titulo;
  ELSE
    UPDATE "Sop"
       SET titulo = p_titulo, categoria = p_categoria::"CategoriaSop", versao = p_versao,
           descricao = p_descricao, gatilho = p_gatilho, "updatedAt" = now()
     WHERE id = v_id;
    DELETE FROM "SopPasso" WHERE "sopId" = v_id;
    RAISE NOTICE 'SOP "%" reorganizado', p_titulo;
  END IF;

  FOR v_passo IN SELECT * FROM jsonb_array_elements(p_passos) LOOP
    INSERT INTO "SopPasso" (id, "sopId", ordem, titulo, descricao, ferramenta, "campoVinculado")
    VALUES (
      'sps' || substr(md5(random()::text || clock_timestamp()::text || v_ordem::text), 1, 22),
      v_id, v_ordem, v_passo->>'t', v_passo->>'d', v_passo->>'f', v_passo->>'c'
    );
    v_ordem := v_ordem + 1;
  END LOOP;

  INSERT INTO "SopHistorico" (id, "sopId", versao, mudanca, data)
  VALUES ('soh' || substr(md5(random()::text || clock_timestamp()::text), 1, 22), v_id, p_versao, p_mudanca, now());
END;
$fn$ LANGUAGE plpgsql;

BEGIN;

-- ─── 1. Escolha dos produtos ────────────────────────────────────────────────
SELECT pg_temp.aplicar_sop(
  ARRAY['1. Escolha dos produtos'],
  '1. Escolha dos produtos', 'AFILIADOS',
  'Pontos a analisar para escolher os produtos a testar (oferta em Garimpo).',
  'fase:GARIMPO', '2.0.0',
  'Reorganização afiliados-visao-gerencial: categoria AFILIADOS, gatilho fase:GARIMPO, comissão vinculada à oferta e critério em limiar.',
  $j$[
    {"t":"Valor de comissão","d":"A partir de US$ {{limiar:afiliados.comissaoMinimaUsd}}. Valor pesa no desempate. CPA acima de US$170–180 costuma indicar oferta de vida curta.","c":"oferta.comissaoValor"},
    {"t":"Verificar se páginas estão funcionando","d":"Verificar se possui TSL/DTC funcional. VSL não serve como página final de fundo de funil."},
    {"t":"Verificar se afiliação é imediata ou depende de aprovação","d":"Se depender de aprovação, avaliar se vale a pena as exigências."},
    {"t":"Organizar produtos escolhidos para comparar e escolher","d":"Separar nas ferramentas de garimpo e mover a oferta para Análise no Creator Engine.","f":"Creator Engine"},
    {"t":"Definir tipo de campanha e palavras-chave para buscar dados de leilão no planejador","d":"Usar IA para organizar (Gemini com notebook arquitetura da liberdade). Registrar volume no Radar (piso de teste: {{limiar:teste.pisoVolumeBuscaMensal}}/mês).","f":"Gemini"},
    {"t":"Verificar no Google Imagens se o produto tem fundo de funil viável","d":"Simular a busca no país-alvo: imagens aleatórias = falso fundo de funil. Aproveitar e buscar os termos mais buscados.","f":"Usearchfrom"}
  ]$j$::jsonb
);

-- ─── 2. Escolha da estratégia e Documentação ────────────────────────────────
SELECT pg_temp.aplicar_sop(
  ARRAY['2. Escolha da estratégia e Documentação'],
  '2. Escolha da estratégia e Documentação', 'AFILIADOS',
  'Depois de escolhido o produto, documentar métricas e definir o tipo de página ponte (oferta em Análise).',
  'fase:ANALISE', '2.0.0',
  'Reorganização afiliados-visao-gerencial: métricas vinculadas aos campos da oferta; árvore de estratégia de página mantida; passos de estrutura viram checkbox.',
  $j$[
    {"t":"Criar documentação do histórico do produto","f":"Claude"},
    {"t":"Análise no NotebookLM para a estratégia por tipo de produto","d":"Comparar com a análise do Claude.","f":"notebooklm"},
    {"t":"Métricas: Tendência","d":"Tendência de tráfego dos últimos 30 dias que subsidiou a decisão.","c":"oferta.tendenciaTrafego30d"},
    {"t":"Métricas: Volume de buscas","d":"Volume mensal de busca do termo principal (Planejador, filtro inglês/país-alvo).","c":"oferta.volumeBuscaMensal"},
    {"t":"Métricas: CPC","d":"CPC médio esperado dos principais termos (o CPC do planejador é só estimativa de leilão).","c":"oferta.cpcMedioEsperado"},
    {"t":"Métricas: Breakeven","d":"CPA de breakeven: noção de custo de conversão e valor limite para o teste.","f":"Flow Spy","c":"oferta.cpaAlvoBreakeven"},
    {"t":"Métricas: Orçamento de teste","d":"Orçamento alocado ao teste. CPA alvo inicial = {{limiar:teste.cpaInicialPctComissao}} % da comissão; estratégia de incremento e orçamento diário.","c":"oferta.budgetTesteAlocado"},
    {"t":"Marca permitida (brand bidding)?","d":"Conferir as regras da plataforma (No Branding Bidding). Na dúvida, e-mail ao suporte do produtor. Registrar o resultado no Radar (marca permitida)."},
    {"t":"Estratégia de oferta: marca permitida + busca estável ou em queda","d":"Fundo de funil puro: pop-up de cookie (fuga zero)."},
    {"t":"Estratégia de oferta: marca permitida + oferta em forte pico de escala","d":"Página robusta / TSL."},
    {"t":"Estratégia de oferta: marca proibida OU CPC da marca inviável","d":"Estratégia de review: página de review completa."},
    {"t":"Estratégia de oferta: baixo orçamento e busca por leilão barato","d":"Estratégia de review: página de review completa."},
    {"t":"Estrutura de campanha: mapear termos de busca","d":"Começar em correspondência de frase; evitar ampla."},
    {"t":"Estrutura de campanha: mapear termos negativos","d":"Base: affiliate, affiliates, amazon, walmart + termos do falso fundo de funil."},
    {"t":"Estrutura de campanha: sitelinks","d":"Só documentar; não adicionar na criação — aumenta a superfície para reprovação. Entram após a campanha qualificar."},
    {"t":"Estrutura de campanha: anúncios","d":"Títulos (30 caracteres) e descrições (até 90 caracteres)."}
  ]$j$::jsonb
);

-- ─── 3. Criação da Landing Page e configuração ──────────────────────────────
SELECT pg_temp.aplicar_sop(
  ARRAY['3. Criação da Landing Page e configuração'],
  '3. Criação da Landing Page e configuração', 'AFILIADOS',
  'Colocar a página do produto em produção conforme os parâmetros definidos (oferta Aprovada).',
  'fase:APROVADA', '2.0.0',
  'Reorganização afiliados-visao-gerencial: domínio e URL da landing vinculados.',
  $j$[
    {"t":"Reunir assets do produto"},
    {"t":"Criar DNS na Hostinger","d":"Domínio em inglês. Domínio genérico: nome do produto no início do caminho da URL.","f":"Hostinger","c":"oferta.domainUsed"},
    {"t":"Criar landing page conforme parâmetros","d":"Atenção ao copy e às regras. Botão de afiliado em cada dobra.","f":"Cursor","c":"produto.linkLanding"},
    {"t":"Revisão do copy","d":"Confirmar adequação às políticas do Google Ads e veracidade das informações conforme a página oficial do produto."},
    {"t":"Criação da tag do Google"}
  ]$j$::jsonb
);

-- ─── 4. Estrutura de Campanha ───────────────────────────────────────────────
SELECT pg_temp.aplicar_sop(
  ARRAY['4. Estrutura de Campanha'],
  '4. Estrutura de Campanha', 'AFILIADOS',
  'Configuração de campanha nova no Google Ads (mínimo esforço viável).',
  'evento:CAMPANHA_NOVA', '2.0.0',
  'Reorganização afiliados-visao-gerencial: categoria AFILIADOS, gatilho de campanha nova, CPA em limiar, postback com subid = id da campanha.',
  $j$[
    {"t":"Tipo de campanha","d":"Vendas → Rede de pesquisa. Nada de Performance Max/Display."},
    {"t":"Redes","d":"Desmarcar Display e Parceiros de Pesquisa (vêm marcadas por padrão)."},
    {"t":"Estratégia de lance","d":"Conversões com CPA desejado = {{limiar:teste.cpaInicialPctComissao}} % da comissão (valor decidido no SOP 2). Nunca CPA bombado."},
    {"t":"Locais","d":"EUA + Canadá + Austrália (Reino Unido/Nova Zelândia opcionais). Seguir os países aceitos pela oferta."},
    {"t":"Idiomas","d":"Todos."},
    {"t":"IA Max","d":"Desativado (principalmente em conta nova/sem conversões)."},
    {"t":"Ad groups","d":"Criar estruturas diferentes para testes e comparações quando necessário."},
    {"t":"URL final"},
    {"t":"Criação de anúncio","d":"Estrutura básica para evitar reprovação, conforme documentação. Primeiro título com Official Site."},
    {"t":"Criação e configuração de postback","d":"subid = id da Campanha no Creator Engine (é ele que liga a venda à campanha). Conferir a venda de teste em Vendas."}
  ]$j$::jsonb
);

-- ─── 5. Destravar campanha (sem tração) ─────────────────────────────────────
SELECT pg_temp.aplicar_sop(
  ARRAY['Destravar campanha Google Ads'],
  '5. Destravar campanha (sem tração)', 'AFILIADOS',
  'Campanha em teste sem impressões/cliques. Aplicar um estímulo por vez, nunca todos no mesmo dia.',
  'regra:teste.semTracao', '2.0.0',
  'Split afiliados-visao-gerencial: passos 0–5 do antigo Destravar + verificação de aprovação; passos 6–9 foram para o SOP 7. Gatilho: regra teste.semTracao.',
  $j$[
    {"t":"Verificar status de aprovação dos anúncios e da conta","d":"Anúncio reprovado/limitado, verificação de anunciante ou pagamento pendente travam a entrega antes de qualquer lance."},
    {"t":"Campanha e estratégia","d":"Confirmar rede de pesquisa (sem Display/Parceiros) e CPA desejado em {{limiar:teste.cpaInicialPctComissao}} % da comissão."},
    {"t":"Análise de termos","d":"Conferir termos e negativar (dupla negativação) os que induzem a busca falsa. Conferir os negativos padrão (amazon, walmart, affiliate etc.)."},
    {"t":"Melhoria no anúncio","d":"Criação de títulos, descrições e sitelinks."},
    {"t":"Ajuste gradativo de lances e orçamento","d":"Sem impressões/cliques: aumentar CPA e orçamento em {{limiar:teste.semTracao.incrementoPct}} % a cada 24 horas até começar a rodar. Teto ~110% da comissão; no breakeven, parar de subir e trocar a estratégia de página ou encerrar."},
    {"t":"Verificação de padrões diferentes de páginas","d":"Começar com pop-up (rápida, costuma dar resposta) e criar página robusta depois para comparar índices de qualidade."},
    {"t":"Dar estímulos novos na conta do Ads","d":"Duplicar grupos de anúncios e campanhas variando levemente o CPA (1–2 duplicações por dia). Se nada mudar em 1–2 semanas, testar em outra conta."}
  ]$j$::jsonb
);

-- ─── 6. Reteste ─────────────────────────────────────────────────────────────
SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  '6. Reteste', 'AFILIADOS',
  'Oferta que já vendeu e parou, ou que empatou: decidir se testa mais uma comissão, reduz CPA ou desiste. Tempo não importa — custo × retorno importa.',
  'regra:reteste', '1.0.0',
  'Criado em rascunho (afiliados-visao-gerencial) com base na metodologia do mentor (seção 12: quanto investir e quando parar).',
  $j$[
    {"t":"Confirmar que os cliques eram qualificados","d":"Termos de pesquisa: clique em termo errado não conta como teste. Se o teste foi contaminado, negativar e recomeçar a contagem."},
    {"t":"Ler o histórico de vendas da campanha","d":"1 a 3 vendas ainda é cedo para julgar: testar mais 1 comissão antes de decidir."},
    {"t":"Conferir a tendência do produto","d":"Trends/Planejador. Estável ou crescendo + empatando: testar mais 1–2 comissões. Caindo: reduzir o CPA em 5–10% e aproveitar a cauda."},
    {"t":"Definir o fôlego do reteste","d":"Teto de {{limiar:folego.tetoInicialUsd}} USD sem caixa formado; {{limiar:folego.tetoCaixaFormadoUsd}} USD com caixa formado."},
    {"t":"Verificar link de afiliado e grupo de comissão","d":"Clicar no próprio link; conferir na plataforma se a comissão não foi rebaixada (brand bidding)."},
    {"t":"Aplicar e registrar o ajuste","d":"Registrar o ajuste (CPA/orçamento) na campanha para a Fila medir o efeito."},
    {"t":"Considerar outra conta","d":"Mesma campanha em outra conta pode performar muito diferente. Preferir espalhar entre 3–5 produtos a insistir no mesmo em várias contas."}
  ]$j$::jsonb
);

-- ─── 7. Otimização por segmento ─────────────────────────────────────────────
SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  '7. Otimização por segmento', 'AFILIADOS',
  'Campanha com conversões: ajustar lance por país, dispositivo e público com base em custo por conversão — nunca em CPC isolado.',
  'regra:escala.otimizacaoSegmento', '1.0.0',
  'Criado no split do antigo Destravar campanha (passos 6–9). Gatilho: regra escala.otimizacaoSegmento.',
  $j$[
    {"t":"Análise de performance","d":"Métricas primárias (venda/lucro/ROI) primeiro; secundárias (CPC médio, CTR, impressões) só como bússola. Mínimo de {{limiar:segmento.volumeMinimoConversoes}} conversões por segmento."},
    {"t":"Análise de localização","d":"CPA, ROI e CPC médio por país. Aumentar o ajuste de lance (10% a 40%) nos países eficientes e diminuir onde o custo esgotou a comissão."},
    {"t":"Otimização de dispositivos","d":"Análise de eficiência, não de custo: cliques caros podem reverter em lucro maior."},
    {"t":"Ajuste de público-alvo e renda","d":"Mesma análise dos dispositivos, com o cuidado de não excluir o público desconhecido."}
  ]$j$::jsonb
);

-- ─── 8. Escalar campanha ────────────────────────────────────────────────────
SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  '8. Escalar campanha', 'AFILIADOS',
  'Campanha validada: subir orçamento/CPA de forma gradual. A régua é o mês inteiro, não o dia.',
  'fase:ESCALA,regra:escala.gatilho,regra:escala.ajuste5a10,regra:escala.recuo', '1.0.0',
  'Criado em rascunho (afiliados-visao-gerencial) com base na metodologia do mentor (seções 7, 8 e 12).',
  $j$[
    {"t":"Confirmar o gatilho de escala com vendas aprovadas","d":"Pelo menos {{limiar:escala.volumeMinimoVendas}} vendas aprovadas e ROI acima de {{limiar:escala.roiMinimoFolga}} (fração). Decidir pelo ROI confirmado, não pelo projetado."},
    {"t":"Subir orçamento e CPA gradualmente","d":"Incrementos de 5–10% a cada 24h. Nunca CPA bombado — encarece o CPC médio da conta de forma permanente."},
    {"t":"Ativar o upload de conversão offline","d":"Conferir que as vendas aprovadas estão subindo para o Google Ads (Configuração → Limiares: conversaoOffline.ativoPorFase)."},
    {"t":"Adicionar recursos à campanha qualificada","d":"Sitelinks (?src=SL1, SL2…), snippets, imagens e logo. Recusar recomendações do Google que abrem a entrega (ampla, parceiros)."},
    {"t":"Avaliar duplicação/separação de campanhas","d":"Produto de alto volume: campanha só EUA + campanha demais países. Variar levemente o CPA entre duplicatas."},
    {"t":"Acompanhar o recuo","d":"Se o ROI cair após um ajuste, a Fila sugere recuar. Dias negativos isolados são normais; olhe a semana e o mês."},
    {"t":"Registrar ajustes","d":"Todo ajuste de orçamento/CPA registrado na campanha (base da mensuração mensal)."}
  ]$j$::jsonb
);

-- ─── 9. Pausar / Encerrar oferta ────────────────────────────────────────────
SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  '9. Pausar / Encerrar oferta', 'AFILIADOS',
  'Teste estourou o teto sem venda ou o ROI mensal caiu abaixo do mínimo: tirar do ar com registro, sem perder o aprendizado.',
  'regra:teste.tetoComissao,regra:escala.mensuracaoMensal,fase:PAUSADA', '1.0.0',
  'Criado em rascunho (afiliados-visao-gerencial) com base na metodologia do mentor (seção 12).',
  $j$[
    {"t":"Confirmar o critério com dados","d":"Teste: gasto qualificado atingiu o teto da faixa de comissão sem venda/checkout suficiente. Escala: ROI mensal abaixo de {{limiar:escala.roiMinimoMensal}} (fração)."},
    {"t":"Descartar teste contaminado","d":"Se os cliques foram em termos errados, o teste não vale: corrigir negativos e retestar em vez de pausar."},
    {"t":"Pausar no Google Ads","d":"Pausar campanhas (e grupos) no Ads. O Creator Engine não escreve no Google Ads — ação manual."},
    {"t":"Refletir o status no Creator Engine","d":"Pausar as campanhas aqui (o produto pausa sozinho quando nenhuma fica no ar). Encerrar só quando não pretende voltar."},
    {"t":"Conferir divergência de gasto","d":"Nos dias seguintes, o Painel mostra campanha pausada com gasto. Se aparecer, a campanha continua ativa no Ads."},
    {"t":"Registrar o aprendizado","d":"Motivo da pausa e o que testar diferente. Oferta em queda pode reviver: deixar a revisão agendada no Radar."}
  ]$j$::jsonb
);

-- ─── Rotinas ────────────────────────────────────────────────────────────────
SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  'Rotina diária do afiliado', 'AFILIADOS',
  'Checklist curto do dia: dados confiáveis, vendas em dia e decisões abertas.',
  'rotina:DIARIA', '1.0.0',
  'Criado em rascunho (afiliados-visao-gerencial).',
  $j$[
    {"t":"Zerar o bloco Saúde do Painel","d":"Não-reconciliados, divergência de gasto, snapshots atrasados, vendas sem campanha."},
    {"t":"Lançar e atualizar vendas","d":"Novas vendas e mudanças de status (pendente → aprovada/cancelada/estornada)."},
    {"t":"Termos de pesquisa das campanhas em teste","d":"Negativar termos errados (dupla negativação)."},
    {"t":"Resolver a Fila de decisão","d":"Confirmar, adiar ou dispensar cada item; registrar os ajustes aplicados no Ads."}
  ]$j$::jsonb
);

SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  'Rotina semanal do afiliado', 'AFILIADOS',
  'Revisão da semana: pipeline de novas ofertas e qualidade das vendas.',
  'rotina:SEMANAL', '1.0.0',
  'Criado em rascunho (afiliados-visao-gerencial).',
  $j$[
    {"t":"Revisar o topo do Garimpo","d":"Ofertas com maior score e revisões vencidas no Radar; manter 3–5 produtos em teste ao mesmo tempo."},
    {"t":"Revisar termos com revisão vencida","d":"Termos de demanda com próxima revisão vencida (nextReviewAt)."},
    {"t":"Conferir a taxa de aprovação por plataforma","d":"Taxa usada no ROI projetado; queda forte pede investigação (estornos, comissão rebaixada)."},
    {"t":"Locais, dispositivos e público das campanhas com venda","d":"Checklist de segmento (SOP 7) quando houver conversões suficientes."}
  ]$j$::jsonb
);

SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  'Rotina mensal do afiliado', 'AFILIADOS',
  'Fechamento do mês: retorno confirmado e decisão de continuar ou recuar.',
  'rotina:MENSAL', '1.0.0',
  'Criado em rascunho (afiliados-visao-gerencial).',
  $j$[
    {"t":"Fechamento do mês","d":"Gasto × comissão confirmada por oferta; lançar custos e receitas no Financeiro."},
    {"t":"Mensuração mensal das campanhas em escala","d":"ROI mensal contra {{limiar:escala.roiMinimoMensal}} (fração); itens da Fila escala.mensuracaoMensal."},
    {"t":"Revisar limiares","d":"Configuração → Limiares: ajustar com base no mês (taxa de aprovação, tetos de fôlego)."},
    {"t":"Conferir grupos de comissão nas plataformas","d":"Comissão rebaixada sem aviso derruba o ROI."}
  ]$j$::jsonb
);

COMMIT;
