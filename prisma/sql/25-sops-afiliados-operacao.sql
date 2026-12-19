-- 25-sops-afiliados-operacao.sql — revisão operacional dos SOPs 3 e 6–12
--
-- Rodar DEPOIS de prisma/sql/23-sops-afiliados-boas-praticas.sql, no banco que
-- já aplicou o 23 antigo (marcador sops-afiliados-boas-praticas, versões
-- 2.1.0 / 1.1.0). O 23 não regrava quem já tem esse marcador.
--   psql -U romulo_db_user -d personal_db -f prisma/sql/25-sops-afiliados-operacao.sql
--
-- O que faz, só nestes oito títulos:
--   * SOP 3 vai para 2.2.0; SOPs 6–9 e as três rotinas vão para 1.2.0.
--   * Atualiza descrição e passos. Conserva status e gatilho. Não apaga ExecucaoSop.
--   * Passo com a mesma quantidade e ordem 0..n-1 é atualizado no lugar.
--   * Rotinas diária e semanal recriam os passos (a lista cresce e a ordem
--     muda de significado). Checklist em andamento desses SOPs deixa de casar.
--   * Título ausente nasce em RASCUNHO, com o gatilho do catálogo.
--
-- Idempotente: segunda execução pula o SOP se o histórico já tem o marcador
-- sops-afiliados-operacao-2026-12, ou se a versão já é a alvo (21/23
-- atualizados já gravaram o mesmo texto).
SET search_path TO creator_engine;

CREATE OR REPLACE FUNCTION pg_temp.inserir_passos(p_sop_id TEXT, p_passos JSONB) RETURNS VOID AS $fn$
DECLARE
  v_passo JSONB;
  v_ordem INT := 0;
BEGIN
  FOR v_passo IN SELECT * FROM jsonb_array_elements(p_passos) LOOP
    INSERT INTO "SopPasso" (id, "sopId", ordem, titulo, descricao, ferramenta, "campoVinculado")
    VALUES (
      'sps' || substr(md5(random()::text || clock_timestamp()::text || v_ordem::text), 1, 22),
      p_sop_id, v_ordem, v_passo->>'t', v_passo->>'d', v_passo->>'f', v_passo->>'c'
    );
    v_ordem := v_ordem + 1;
  END LOOP;
END;
$fn$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION pg_temp.revisar_sop(
  p_titulo    TEXT,
  p_descricao TEXT,
  p_gatilho   TEXT,
  p_versao    TEXT,
  p_recriar   BOOLEAN,
  p_passos    JSONB
) RETURNS VOID AS $fn$
DECLARE
  v_id      TEXT;
  v_versao  TEXT;
  v_n       INT;
  v_min     INT;
  v_max     INT;
  v_novo    INT;
  v_passo   JSONB;
  v_ordem   INT;
  v_mudanca TEXT := 'Revisão sops-afiliados-operacao-2026-12: landing (domínio Nutra, rodapé, Default Landing Page), checkout, auditoria pré-re-crawl e rotinas diária/semanal/mensal.';
BEGIN
  SELECT id, versao INTO v_id, v_versao
    FROM "Sop"
   WHERE titulo = p_titulo
   ORDER BY "createdAt"
   LIMIT 1;

  IF v_id IS NOT NULL AND (
    v_versao = p_versao
    OR EXISTS (
      SELECT 1 FROM "SopHistorico"
       WHERE "sopId" = v_id AND mudanca LIKE '%sops-afiliados-operacao-2026-12%'
    )
  ) THEN
    RAISE NOTICE 'SOP "%" já na revisão operacional — mantido como está', p_titulo;
    RETURN;
  END IF;

  IF v_id IS NULL THEN
    v_id := 'sop' || substr(md5(random()::text || clock_timestamp()::text), 1, 22);
    INSERT INTO "Sop" (id, titulo, categoria, versao, status, descricao, gatilho, "createdAt", "updatedAt")
    VALUES (v_id, p_titulo, 'AFILIADOS', p_versao, 'RASCUNHO', p_descricao, p_gatilho, now(), now());
    PERFORM pg_temp.inserir_passos(v_id, p_passos);
    RAISE NOTICE 'SOP "%" criado (rascunho)', p_titulo;
  ELSE
    UPDATE "Sop"
       SET descricao = p_descricao, versao = p_versao, "updatedAt" = now()
     WHERE id = v_id;

    SELECT count(*)::int, min(ordem), max(ordem)
      INTO v_n, v_min, v_max
      FROM "SopPasso"
     WHERE "sopId" = v_id;
    v_novo := jsonb_array_length(p_passos);

    IF p_recriar OR v_n IS DISTINCT FROM v_novo OR v_min IS DISTINCT FROM 0 OR v_max IS DISTINCT FROM (v_novo - 1) THEN
      DELETE FROM "SopPasso" WHERE "sopId" = v_id;
      PERFORM pg_temp.inserir_passos(v_id, p_passos);
    ELSE
      v_ordem := 0;
      FOR v_passo IN SELECT * FROM jsonb_array_elements(p_passos) LOOP
        UPDATE "SopPasso"
           SET titulo = v_passo->>'t',
               descricao = v_passo->>'d',
               ferramenta = v_passo->>'f',
               "campoVinculado" = v_passo->>'c'
         WHERE "sopId" = v_id AND ordem = v_ordem;
        v_ordem := v_ordem + 1;
      END LOOP;
    END IF;
    RAISE NOTICE 'SOP "%" revisado', p_titulo;
  END IF;

  INSERT INTO "SopHistorico" (id, "sopId", versao, mudanca, data)
  VALUES (
    'soh' || substr(md5(random()::text || clock_timestamp()::text), 1, 22),
    v_id, p_versao, v_mudanca, now()
  );
END;
$fn$ LANGUAGE plpgsql;

BEGIN;

SELECT pg_temp.revisar_sop(
  '3. Criação da Landing Page e configuração',
  'Colocar a página do produto em produção conforme os parâmetros definidos (oferta Aprovada).',
  'fase:APROVADA',
  '2.2.0',
  FALSE,
  $j$[
    {
        "t": "Reunir assets do produto"
    },
    {
        "t": "Criar DNS na Hostinger",
        "d": "Domínio genérico em inglês (nunca usar o nome da marca no domínio ou subdomínio). Em Nutra, distribuir ofertas em domínios raiz independentes (evitar concentrar subdomínios sob o mesmo domínio raiz). Colocar o nome do produto apenas no caminho da URL quando permitido.",
        "f": "Hostinger",
        "c": "oferta.domainUsed"
    },
    {
        "t": "Criar landing page conforme parâmetros",
        "d": "Layout fuga zero (sem menus ou links externos), Advertising Disclosure no topo, páginas reais no rodapé (privacidade, termos e contato), atenção ao copy e às regras (clonagem permitida apenas em Econ, nunca em Nutra). Botão de afiliado em cada dobra com rastreamento de SubID, usando sempre o link Default Landing Page (nunca rotate) — de preferência via redirecionamento do próprio tracker para trocar o destino rapidamente caso a oferta pause.",
        "f": "Cursor",
        "c": "produto.linkLanding"
    },
    {
        "t": "Revisão do copy",
        "d": "Confirmar adequação às políticas do Google Ads, ausência de promessas médicas de cura/tratamento e veracidade das informações conforme a página oficial do produto."
    },
    {
        "t": "Criação da tag do Google"
    }
]$j$::jsonb
);

SELECT pg_temp.revisar_sop(
  '6. Reteste',
  'Oferta que já vendeu e parou, ou que empatou: decidir se testa mais uma comissão, reduz CPA ou desiste. Tempo não importa — custo × retorno importa.',
  'regra:reteste',
  '1.2.0',
  FALSE,
  $j$[
    {
        "t": "Confirmar que os cliques eram qualificados",
        "d": "Termos de pesquisa: clique em termo errado não conta como teste. Se o teste foi contaminado, aplicar dupla negativação e recomeçar a contagem."
    },
    {
        "t": "Ler o histórico de vendas da campanha",
        "d": "1 a 3 vendas ainda é cedo para julgar: testar mais 1 comissão antes de decidir."
    },
    {
        "t": "Conferir a tendência do produto",
        "d": "Trends/Planejador. Estável ou crescendo + empatando: testar mais 1–2 comissões. Caindo: reduzir o CPA em 5–10% e aproveitar a cauda."
    },
    {
        "t": "Definir o fôlego do reteste",
        "d": "Teto de {{limiar:folego.tetoInicialUsd}} USD sem caixa formado; {{limiar:folego.tetoCaixaFormadoUsd}} USD com caixa formado."
    },
    {
        "t": "Verificar link de afiliado até o checkout e grupo de comissão",
        "d": "Clicar no próprio botão da LP em aba anônima até a tela final de checkout. Confirmar que é o link Default Landing Page (nunca rotate), que preços/pacotes/garantia batem com a LP e anúncios, e validar afiliação/SubID quando a plataforma permitir (ex.: ClickBank → Link Tools/decode para checar nickname e vendedor). Conferir no painel se a comissão não foi rebaixada (grupos de comissão / brand bidding)."
    },
    {
        "t": "Aplicar e registrar o ajuste",
        "d": "Registrar o ajuste (CPA/orçamento) na campanha para a Fila medir o efeito."
    },
    {
        "t": "Considerar outra conta",
        "d": "Mesma campanha em outra conta pode performar muito diferente. Preferir espalhar entre 3–5 produtos a insistir no mesmo em várias contas."
    }
]$j$::jsonb
);

SELECT pg_temp.revisar_sop(
  '7. Otimização por segmento',
  'Campanha com conversões: ajustar lance por país, dispositivo e público com base em custo por conversão — nunca em CPC isolado.',
  'regra:escala.otimizacaoSegmento',
  '1.2.0',
  FALSE,
  $j$[
    {
        "t": "Análise de performance, taxa de avanço e termômetro de teste",
        "d": "Métricas primárias (venda/lucro/ROI) primeiro; secundárias (CPC médio na planilha PET, CTR, impressões) só como bússola. Em teste, conferir se há pelo menos 1 checkout ao atingir ~50–60% da comissão (sinal indicativo fraco, não prova definitiva). Se não houver sinal de checkout, checar no tracker a taxa de avanço da LP (cliques em CTA / visitas únicas; referência saudável ≥ 40%) e evitar hiper-reagir a alertas de bots/cliques inválidos sem antes revisar os termos de pesquisa. Exigir mínimo de {{limiar:segmento.volumeMinimoConversoes}} conversões por segmento antes de cortar fatias."
    },
    {
        "t": "Análise de localização",
        "d": "CPA, ROI e CPC médio por país. Aumentar o ajuste de lance (+10% a +30%) nos países eficientes e diminuir (ou excluir) onde o custo esgotou a comissão sem retorno."
    },
    {
        "t": "Otimização de dispositivos",
        "d": "Análise de eficiência, não de custo: cliques caros no computador podem reverter em lucro maior que no smartphone. Ajustar lances conforme o CPA real."
    },
    {
        "t": "Ajuste de público-alvo e renda",
        "d": "Mesma análise dos dispositivos baseada em dados reais, com a regra obrigatória de nunca excluir o público \"Desconhecido\" (concentra usuários de iPhone/alta renda com bloqueio de rastreamento)."
    }
]$j$::jsonb
);

SELECT pg_temp.revisar_sop(
  '8. Escalar campanha',
  'Campanha validada: subir orçamento/CPA de forma gradual. A régua é o mês inteiro, não o dia.',
  'fase:ESCALA,regra:escala.gatilho,regra:escala.ajuste5a10,regra:escala.recuo',
  '1.2.0',
  FALSE,
  $j$[
    {
        "t": "Confirmar o gatilho de escala com vendas aprovadas",
        "d": "Pelo menos {{limiar:escala.volumeMinimoVendas}} vendas aprovadas e ROI acima de {{limiar:escala.roiMinimoFolga}} (fração). Decidir pelo ROI confirmado, não pelo projetado."
    },
    {
        "t": "Subir orçamento e CPA gradualmente",
        "d": "Incrementos de 5–10% a cada 24h (respeitando o teto de ~110% da comissão para o CPA). Nunca CPA bombado — encarece o CPC médio da conta de forma permanente."
    },
    {
        "t": "Ativar o upload de conversão offline",
        "d": "Conferir que as vendas aprovadas estão subindo para o Google Ads (Configuração → Limiares: conversaoOffline.ativoPorFase)."
    },
    {
        "t": "Adicionar recursos à campanha qualificada (auditoria pré-re-crawl)",
        "d": "Antes de inserir sitelinks ou novos recursos (que disparam re-crawl imediato do Google), confirmar que a oferta segue ativa, que os links de saída abrem a página correta e que as páginas do rodapé (privacidade, termos, contato) funcionam. Usar sitelinks com parâmetros ?src=SL1, SL2… (nunca âncoras #), sem a palavra \"official\" e sem o nome da marca quando proibida, além de snippets estruturados, frases de destaque, imagens e logo. Recusar recomendações do Google que abrem a entrega (correspondência ampla, parceiros de pesquisa), mantendo a pontuação de otimização acima de ~55–60%."
    },
    {
        "t": "Avaliar duplicação/separação de campanhas",
        "d": "Produto de alto volume: campanha só EUA + campanha demais países. Variar levemente o CPA entre duplicatas."
    },
    {
        "t": "Acompanhar o recuo",
        "d": "Se o ROI cair após um ajuste, a Fila sugere recuar. Dias negativos isolados são normais; olhe a semana e o mês."
    },
    {
        "t": "Registrar ajustes",
        "d": "Todo ajuste de orçamento/CPA registrado na campanha (base da mensuração mensal). Evitar empilhar várias alterações no mesmo dia."
    }
]$j$::jsonb
);

SELECT pg_temp.revisar_sop(
  '9. Pausar / Encerrar oferta',
  'Teste estourou o teto sem venda ou o ROI mensal caiu abaixo do mínimo: tirar do ar com registro, sem perder o aprendizado.',
  'regra:teste.tetoComissao,regra:escala.mensuracaoMensal,fase:PAUSADA',
  '1.2.0',
  FALSE,
  $j$[
    {
        "t": "Confirmar o critério com dados",
        "d": "Teste: gasto qualificado atingiu 100% do teto da comissão sem venda (ou passou de 60% sem nenhum checkout e sem perspectiva). Escala: ROI mensal abaixo de {{limiar:escala.roiMinimoMensal}} (fração). Se a pausa vier de corte de comissão ou oferta pausada na plataforma, pular direto para o passo 3."
    },
    {
        "t": "Descartar teste contaminado",
        "d": "Se os cliques foram em termos errados, o teste não vale: corrigir negativos (dupla negativação) e retestar em vez de pausar."
    },
    {
        "t": "Pausar/excluir no Google Ads e limpar a hospedagem",
        "d": "Se a oferta foi pausada na plataforma, pausar (ou excluir) a campanha no Google Ads ANTES de fazer qualquer edição em anúncios ou extensões — editar dispara re-crawl imediato e um link em fallback automático (ex.: cassino/SmartLink ou página em branco) pode bloquear o domínio inteiro. Em oferta encerrada definitivamente, remover também a página/rota da hospedagem. O Creator Engine não escreve no Google Ads — ação manual."
    },
    {
        "t": "Refletir o status no Creator Engine",
        "d": "Pausar as campanhas aqui (o produto pausa sozinho quando nenhuma fica no ar). Encerrar só quando não pretende voltar."
    },
    {
        "t": "Conferir divergência de gasto",
        "d": "Nos dias seguintes, o Painel mostra campanha pausada com gasto. Se aparecer, a campanha continua ativa no Ads."
    },
    {
        "t": "Registrar o aprendizado",
        "d": "Motivo da pausa e o que testar diferente. Oferta em queda pode reviver: deixar a revisão agendada no Radar."
    }
]$j$::jsonb
);

SELECT pg_temp.revisar_sop(
  'Rotina diária do afiliado',
  'Checklist enxuto do dia (poucos minutos): proteger contra bloqueios e quebras graves, manter dados confiáveis e executar apenas o que realmente pede olho diário.',
  'rotina:DIARIA',
  '1.2.0',
  TRUE,
  $j$[
    {
        "t": "Conferir e-mails e notificações das plataformas (ANTES de editar no Ads)",
        "d": "Checar avisos de pausa de oferta, mudança de regra contratual (brand bidding) ou entrada em grupo de comissão reduzida (o e-mail costuma parecer um e-mail de aprovação). Em caso de pausa ou corte, acionar o SOP 9 antes de mexer em anúncios ou extensões."
    },
    {
        "t": "Zerar o bloco Saúde do Painel e checar status no Ads",
        "d": "Não-reconciliados, divergência de gasto, snapshots atrasados, vendas sem campanha. Em paralelo, confirmar visualmente que contas/anúncios ativos seguem Qualificados, sem alerta de verificação de anunciante e sem pendência de pagamento."
    },
    {
        "t": "Lançar e atualizar vendas",
        "d": "Novas vendas e mudanças de status (pendente → aprovada/cancelada/estornada)."
    },
    {
        "t": "Termos de pesquisa das campanhas em teste (Dupla Negativação)",
        "d": "Obrigatório diariamente nos primeiros 7 dias de cada campanha nova (ou logo após alteração relevante/escala); campanhas antigas e estáveis podem seguir no ritmo semanal. Em campanhas No Brand Bidding, confirmar vazamento zero da marca/submarcas. Validar termos estranhos no Google Imagens/Usearchfrom e aplicar dupla negativação (na aba Termos de pesquisa + manualmente como radical/palavra isolada em Palavras-chave negativas, sem negativar o nome do produto). Em Review, manter dúvidas legítimas (works, scam, ingredients); em Maximizar Cliques, negativar curiosos. Se houve gasto em termo errado, marcar como teste contaminado."
    },
    {
        "t": "Conferência rápida da régua, Fila de decisão e roteamento",
        "d": "Bater o olho em gasto vs. termômetro (~50–60%) / teto de corte (100% da comissão) nas campanhas em teste; em escala, olhar janela acumulada (não um dia isolado). Confirmar, adiar ou dispensar itens da Fila e registrar cada ajuste evitando empilhar várias edições no mesmo dia. Rotear saída única: sem impressões → SOP 5; vendeu e parou/empatou → SOP 6; volume de conversões → SOP 7/8; teto/pausa/corte → SOP 9."
    }
]$j$::jsonb
);

SELECT pg_temp.revisar_sop(
  'Rotina semanal do afiliado',
  'Revisão da semana: pipeline de novas ofertas, auditoria profunda das campanhas estáveis (links, LP, comissões e configurações do Ads) e qualidade das vendas.',
  'rotina:SEMANAL',
  '1.2.0',
  TRUE,
  $j$[
    {
        "t": "Revisar o topo do Garimpo",
        "d": "Ofertas com maior score e revisões vencidas no Radar; manter 3–5 produtos em teste ao mesmo tempo (\"fatiar leilões\")."
    },
    {
        "t": "Revisar termos com revisão vencida",
        "d": "Termos de demanda com próxima revisão vencida (nextReviewAt)."
    },
    {
        "t": "Auditoria de campanhas estáveis: LP, links, afiliação e comissões",
        "d": "Para cada campanha rodando (antecipar na hora se houver cliques sem checkout ou queda brusca de vendas): abrir a LP e checar carregamento, layout, Advertising Disclosure e ausência de links de fuga; no tracker, olhar taxa de avanço (referência ≥ 40%), evitando poluir a métrica com cliques próprios repetidos e sem hiper-reagir a alertas de bots/cliques inválidos. Clicar no botão da LP em aba anônima até o checkout final: confirmar link Default Landing Page (nunca rotate), congruência de preços/pacotes/garantia com anúncios e LP (zero clickbait) e validar afiliação/SubID (ex.: ClickBank → decode). Checar taxa de aprovação por plataforma, afiliação ativa, regras de brand bidding e grupos de comissão (ex.: ClickBank → Configurações do fornecedor → Meu site → Grupos de comissão; lembrar que nem toda oferta aparece nessa lista)."
    },
    {
        "t": "Higiene de configurações e recomendações do Google Ads",
        "d": "Confirmar que Rede de Display, Parceiros de Pesquisa, AI Max e Expansão de URL continuam desativados, correspondências intactas e orçamento/CPA dentro do planejado. Dispensar recomendações automáticas que abrem a entrega (correspondência ampla, parceiros) e conferir se eventos de conversão/postback seguem entrando normalmente."
    },
    {
        "t": "Locais, dispositivos, público e tendência sob gatilho",
        "d": "Aplicar SOP 7 nas campanhas com conversões suficientes. Consultar Google Trends / Planejador apenas nas campanhas que estagnaram ou tiveram queda brusca de entrega/demanda."
    }
]$j$::jsonb
);

SELECT pg_temp.revisar_sop(
  'Rotina mensal do afiliado',
  'Fechamento do mês: retorno confirmado e decisão de continuar ou recuar.',
  'rotina:MENSAL',
  '1.2.0',
  FALSE,
  $j$[
    {
        "t": "Fechamento do mês",
        "d": "Gasto × comissão confirmada por oferta; lançar custos e receitas no Financeiro."
    },
    {
        "t": "Mensuração mensal das campanhas em escala",
        "d": "ROI mensal contra {{limiar:escala.roiMinimoMensal}} (fração); itens da Fila escala.mensuracaoMensal."
    },
    {
        "t": "Revisar limiares",
        "d": "Configuração → Limiares: ajustar com base no mês (taxa de aprovação, tetos de fôlego)."
    },
    {
        "t": "Auditoria consolidada de grupos de comissão e limpeza de hospedagem",
        "d": "Conferir em todas as plataformas se alguma comissão foi rebaixada sem aviso (grupos de comissão / brand bidding) e confirmar que não restaram páginas ou rotas de ofertas encerradas publicadas nos domínios ativos."
    }
]$j$::jsonb
);

COMMIT;
