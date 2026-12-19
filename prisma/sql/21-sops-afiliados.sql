-- 21-sops-afiliados.sql — SOPs do papel de afiliado
--
-- Rodar DEPOIS de 20-afiliados-visao-gerencial.sql (precisa de Sop.gatilho,
-- SopPasso.campoVinculado e do valor AFILIADOS em CategoriaSop):
--   psql -U romulo_db_user -d personal_db -f prisma/sql/21-sops-afiliados.sql
--
-- Banco novo: insere o catálogo revisado (change sops-afiliados-boas-praticas):
-- SOPs 1, 2, 4 e 5 na versão 2.1.0; SOP 3 na 2.2.0; 6–9 e as rotinas na
-- 1.2.0, em RASCUNHO.
--
-- Banco que JÁ tem gatilho nestes SOPs NÃO é regravado aqui. A revisão do
-- texto, da versão e dos passos — sem mexer em gatilho, status nem em
-- ExecucaoSop — está em prisma/sql/23-sops-afiliados-boas-praticas.sql.
-- Banco que já rodou o 23 antigo (marcador sops-afiliados-boas-praticas) e
-- ainda está em 2.1.0 / 1.1.0 nos SOPs 3 e 6–12 precisa do
-- prisma/sql/25-sops-afiliados-operacao.sql.
--
-- Idempotente: um SOP que já tem gatilho é mantido. Cada criação ou
-- reorganização de SOP sem gatilho registra uma linha em SopHistorico.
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

SELECT pg_temp.aplicar_sop(
  ARRAY['1. Escolha dos produtos'],
  '1. Escolha dos produtos', 'AFILIADOS',
  'Pontos a analisar para escolher os produtos a testar (oferta em Garimpo).',
  'fase:GARIMPO', '2.1.0',
  'Catálogo sops-afiliados-boas-praticas na criação (2.1.0). Banco que já tem gatilho é atualizado pelo script 23.',
  $j$[
    {
        "t": "Valor de comissão",
        "d": "A partir de US$ {{limiar:afiliados.comissaoMinimaUsd}}. Valor pesa no desempate. Comissões muito altas (acima de US$ 170–180) exigem caixa maior para validar o teto de teste e costumam indicar ofertas de vida mais curta.",
        "c": "oferta.comissaoValor"
    },
    {
        "t": "Verificar se páginas estão funcionando",
        "d": "Verificar se possui TSL/DTC funcional. VSL não serve como página final direta de fundo de funil (caso seja o único link disponível, exige página ponte robusta/advertorial educativo)."
    },
    {
        "t": "Verificar se afiliação é imediata ou depende de aprovação",
        "d": "Se depender de aprovação, avaliar se vale a pena as exigências e restrições contratuais."
    },
    {
        "t": "Organizar produtos escolhidos para comparar e escolher",
        "d": "Separar nas ferramentas de garimpo e mover a oferta para Análise no Creator Engine.",
        "f": "Creator Engine"
    },
    {
        "t": "Definir tipo de campanha e palavras-chave para buscar dados de leilão no planejador",
        "d": "Usar IA para organizar (Gemini com notebook arquitetura da liberdade). Registrar volume no Radar (piso de teste: {{limiar:teste.pisoVolumeBuscaMensal}}/mês), cruzando com o Google Trends caso o Planejador ainda não mostre volume de produtos recém-escalados.",
        "f": "Gemini"
    },
    {
        "t": "Verificar no Google Imagens se o produto tem fundo de funil viável",
        "d": "Simular a busca no país-alvo: imagens aleatórias = falso fundo de funil (homônimos). Aproveitar e mapear os termos mais buscados e variações para negativação.",
        "f": "Usearchfrom"
    }
]$j$::jsonb
);

SELECT pg_temp.aplicar_sop(
  ARRAY['2. Escolha da estratégia e Documentação'],
  '2. Escolha da estratégia e Documentação', 'AFILIADOS',
  'Depois de escolhido o produto, documentar métricas e definir o tipo de página ponte (oferta em Análise).',
  'fase:ANALISE', '2.1.0',
  'Catálogo sops-afiliados-boas-praticas na criação (2.1.0). Banco que já tem gatilho é atualizado pelo script 23.',
  $j$[
    {
        "t": "Criar documentação do histórico do produto",
        "f": "Claude"
    },
    {
        "t": "Análise no NotebookLM para a estratégia por tipo de produto",
        "d": "Comparar com a análise do Claude.",
        "f": "notebooklm"
    },
    {
        "t": "Métricas: Tendência",
        "d": "Tendência de tráfego dos últimos 30 dias que subsidiou a decisão.",
        "c": "oferta.tendenciaTrafego30d"
    },
    {
        "t": "Métricas: Volume de buscas",
        "d": "Volume mensal de busca do termo principal (Planejador, filtro inglês/país-alvo).",
        "c": "oferta.volumeBuscaMensal"
    },
    {
        "t": "Métricas: CPC",
        "d": "CPC médio esperado dos principais termos (o CPC do planejador é só estimativa de leilão; validar na planilha PET).",
        "c": "oferta.cpcMedioEsperado"
    },
    {
        "t": "Métricas: Breakeven",
        "d": "CPA de breakeven: noção de custo de conversão e valor limite para o teste.",
        "f": "Flow Spy",
        "c": "oferta.cpaAlvoBreakeven"
    },
    {
        "t": "Métricas: Orçamento de teste",
        "d": "Orçamento alocado ao teste. CPA alvo inicial = {{limiar:teste.cpaInicialPctComissao}} % da comissão (padrão 50% a 70%); estratégia de incremento e orçamento diário em valor quebrado.",
        "c": "oferta.budgetTesteAlocado"
    },
    {
        "t": "Marca permitida (brand bidding)?",
        "d": "Conferir as regras da plataforma (No Branding Bidding / No Bottom of Funnel). Na dúvida, e-mail ao suporte do produtor. Registrar o resultado no Radar (marca permitida)."
    },
    {
        "t": "Estratégia de oferta: marca permitida + busca estável ou em queda",
        "d": "Fundo de funil puro: pop-up de cookie (fuga zero). Exceção: para tráfego na Europa (GDPR), evitar pop-up invasivo de cookie e usar verificação de idade/país ou página estruturada."
    },
    {
        "t": "Estratégia de oferta: marca permitida + oferta em forte pico de escala (ou destino apenas VSL)",
        "d": "Página robusta / TSL ou advertorial educativo para responder dúvidas e quebrar objeções antes do clique."
    },
    {
        "t": "Estratégia de oferta: marca proibida (No Brand Bidding)",
        "d": "Meio de funil (buscas pela dor, solução, mecanismo ou ativos): página robusta / advertorial educativo completo, sem citar a marca nos anúncios/domínio, com IA Max desativada e nome da marca negativado."
    },
    {
        "t": "Estratégia de oferta: marca permitida + CPC da marca inviável ou busca por leilão barato",
        "d": "Fundo de funil Review / UGC ([produto] review, works, scam): página de review completa (desde que o produtor não proíba anúncios negativos)."
    },
    {
        "t": "Estrutura de campanha: mapear termos de busca",
        "d": "Começar sempre em correspondência de frase (testando variações em maiúscula e minúscula); evitar correspondência ampla. Reservar correspondência exata + frase apenas para campanhas em Maximizar Cliques."
    },
    {
        "t": "Estrutura de campanha: mapear termos negativos",
        "d": "Base: affiliate, affiliates, amazon, walmart + termos do falso fundo de funil. Se houver restrição de marca (No Brand Bidding), incluir obrigatoriamente todas as variações da marca (exata, frase e ampla) antes de ativar."
    },
    {
        "t": "Estrutura de campanha: sitelinks",
        "d": "Só documentar; não adicionar na criação — aumenta a superfície para reprovação. Entram 24h–48h após a campanha qualificar."
    },
    {
        "t": "Estrutura de campanha: anúncios",
        "d": "Títulos (até 30 caracteres) e descrições (até 90 caracteres) alinhados à página de destino, sem promessas médicas proibidas e sem fixar posições."
    }
]$j$::jsonb
);

SELECT pg_temp.aplicar_sop(
  ARRAY['3. Criação da Landing Page e configuração'],
  '3. Criação da Landing Page e configuração', 'AFILIADOS',
  'Colocar a página do produto em produção conforme os parâmetros definidos (oferta Aprovada).',
  'fase:APROVADA', '2.2.0',
  'Catálogo sops-afiliados-operacao-2026-12 na criação (2.2.0). Banco que já rodou o 23 é atualizado pelo script 25.',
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

SELECT pg_temp.aplicar_sop(
  ARRAY['4. Estrutura de Campanha'],
  '4. Estrutura de Campanha', 'AFILIADOS',
  'Configuração de campanha nova no Google Ads (mínimo esforço viável).',
  'evento:CAMPANHA_NOVA', '2.1.0',
  'Catálogo sops-afiliados-boas-praticas na criação (2.1.0). Banco que já tem gatilho é atualizado pelo script 23.',
  $j$[
    {
        "t": "Tipo de campanha",
        "d": "Vendas → Rede de pesquisa pura. Nada de Performance Max, Geração de Demanda ou Display."
    },
    {
        "t": "Redes",
        "d": "Desmarcar Display e Parceiros de Pesquisa (vêm marcadas por padrão)."
    },
    {
        "t": "Estratégia de lance",
        "d": "Conversões com CPA desejado = {{limiar:teste.cpaInicialPctComissao}} % da comissão (valor decidido no SOP 2). Nunca deixar sem teto e nunca usar CPA bombado."
    },
    {
        "t": "Locais",
        "d": "EUA + Canadá + Austrália (Reino Unido/Nova Zelândia opcionais), marcando a opção \"Presença\". Seguir os países aceitos pela oferta."
    },
    {
        "t": "Idiomas",
        "d": "Todos."
    },
    {
        "t": "IA Max",
        "d": "Desativado (e Expansão de URL desativada), principalmente em conta nova ou com restrição de marca."
    },
    {
        "t": "Ad groups",
        "d": "Criar estruturas diferentes para testes e comparações quando necessário, usando palavras-chave em correspondência de frase."
    },
    {
        "t": "URL final",
        "d": "Inserir URL da landing page com os parâmetros de UTM do rastreador."
    },
    {
        "t": "Criação de anúncio",
        "d": "Estrutura básica para evitar reprovação, conforme documentação, sem fixar posições de títulos. Usar \"Official Site\" apenas em fundo de funil quando permitido pelo produtor (nunca em meio de funil ou review)."
    },
    {
        "t": "Criação e configuração de postback",
        "d": "subid = id da Campanha no Creator Engine (é ele que liga a venda à campanha). Conferir a venda de teste em Vendas antes de ativar."
    }
]$j$::jsonb
);

SELECT pg_temp.aplicar_sop(
  ARRAY['Destravar campanha Google Ads'],
  '5. Destravar campanha (sem tração)', 'AFILIADOS',
  'Campanha publicada e Qualificada, mas parada com zero ou pouquíssimas impressões. Aplicar um estímulo por vez a cada 24h, nunca todos no mesmo dia.',
  'regra:teste.semTracao', '2.1.0',
  'Catálogo sops-afiliados-boas-praticas na criação (2.1.0). Banco que já tem gatilho é atualizado pelo script 23.',
  $j$[
    {
        "t": "Verificar status de aprovação dos anúncios e da conta",
        "d": "Anúncio reprovado/limitado, verificação de anunciante ou pagamento pendente travam a entrega antes de qualquer lance."
    },
    {
        "t": "Conferência básica de redes e configurações (Dia 1)",
        "d": "Confirmar na coluna da campanha se aparece apenas o ícone da lupa (Rede de Pesquisa pura) e garantir que Rede de Display, Parceiros de Pesquisa e IA Max estejam desativados, com CPA desejado em {{limiar:teste.cpaInicialPctComissao}} % da comissão."
    },
    {
        "t": "Ajuste gradativo de CPA e orçamento (Dias 1 a 7)",
        "d": "Sem impressões/cliques: aumentar CPA desejado e orçamento diário em {{limiar:teste.semTracao.incrementoPct}} % a cada 24 horas até começar a rodar. Respeitar o teto de ~110% da comissão (proibido usar \"CPA bombado\", que inflaciona o CPC da conta)."
    },
    {
        "t": "Duplicação controlada de grupos ou campanhas (Após 4 a 7 dias sem rodar)",
        "d": "Copiar e colar o grupo de anúncios variando levemente o CPA entre eles (ex.: 70% e 80%) ou duplicar a campanha inteira ajustando levemente o valor (máximo 1–2 duplicações por dia, nunca grupos e campanhas ao mesmo tempo)."
    },
    {
        "t": "Troca de conta, diversificação e migração para Maximizar Cliques (Após 1 a 2 semanas)",
        "d": "Testar a estrutura em outra conta de anúncios e priorizar rodar 3–5 produtos diferentes (\"fatiar leilões\") em vez de forçar um único produto em várias contas. Em contas novas, manter ativa uma campanha de aquecimento simples (ex.: \"receita de bolo\", Maximizar Cliques sem teto, de US$ 1/dia reduzindo até US$ 0,10/dia, sem nunca pausar). Como último recurso (~8 dias sem entrega), migrar para Maximizar Cliques com limite de CPC máximo definido — reestruturando palavras em Frase e Exata e carregando a lista prévia de negativas antes de rodar."
    }
]$j$::jsonb
);

SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  '6. Reteste', 'AFILIADOS',
  'Oferta que já vendeu e parou, ou que empatou: decidir se testa mais uma comissão, reduz CPA ou desiste. Tempo não importa — custo × retorno importa.',
  'regra:reteste', '1.2.0',
  'Catálogo sops-afiliados-operacao-2026-12 na criação (1.2.0). Banco que já rodou o 23 é atualizado pelo script 25.',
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

SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  '7. Otimização por segmento', 'AFILIADOS',
  'Campanha com conversões: ajustar lance por país, dispositivo e público com base em custo por conversão — nunca em CPC isolado.',
  'regra:escala.otimizacaoSegmento', '1.2.0',
  'Catálogo sops-afiliados-operacao-2026-12 na criação (1.2.0). Banco que já rodou o 23 é atualizado pelo script 25.',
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

SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  '8. Escalar campanha', 'AFILIADOS',
  'Campanha validada: subir orçamento/CPA de forma gradual. A régua é o mês inteiro, não o dia.',
  'fase:ESCALA,regra:escala.gatilho,regra:escala.ajuste5a10,regra:escala.recuo', '1.2.0',
  'Catálogo sops-afiliados-operacao-2026-12 na criação (1.2.0). Banco que já rodou o 23 é atualizado pelo script 25.',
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

SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  '9. Pausar / Encerrar oferta', 'AFILIADOS',
  'Teste estourou o teto sem venda ou o ROI mensal caiu abaixo do mínimo: tirar do ar com registro, sem perder o aprendizado.',
  'regra:teste.tetoComissao,regra:escala.mensuracaoMensal,fase:PAUSADA', '1.2.0',
  'Catálogo sops-afiliados-operacao-2026-12 na criação (1.2.0). Banco que já rodou o 23 é atualizado pelo script 25.',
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

SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  'Rotina diária do afiliado', 'AFILIADOS',
  'Checklist enxuto do dia (poucos minutos): proteger contra bloqueios e quebras graves, manter dados confiáveis e executar apenas o que realmente pede olho diário.',
  'rotina:DIARIA', '1.2.0',
  'Catálogo sops-afiliados-operacao-2026-12 na criação (1.2.0). Banco que já rodou o 23 é atualizado pelo script 25.',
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

SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  'Rotina semanal do afiliado', 'AFILIADOS',
  'Revisão da semana: pipeline de novas ofertas, auditoria profunda das campanhas estáveis (links, LP, comissões e configurações do Ads) e qualidade das vendas.',
  'rotina:SEMANAL', '1.2.0',
  'Catálogo sops-afiliados-operacao-2026-12 na criação (1.2.0). Banco que já rodou o 23 é atualizado pelo script 25.',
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

SELECT pg_temp.aplicar_sop(
  ARRAY[]::TEXT[],
  'Rotina mensal do afiliado', 'AFILIADOS',
  'Fechamento do mês: retorno confirmado e decisão de continuar ou recuar.',
  'rotina:MENSAL', '1.2.0',
  'Catálogo sops-afiliados-operacao-2026-12 na criação (1.2.0). Banco que já rodou o 23 é atualizado pelo script 25.',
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
