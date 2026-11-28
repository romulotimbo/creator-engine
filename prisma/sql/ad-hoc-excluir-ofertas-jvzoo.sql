-- Exclui do Radar de Decisão de Ofertas (OfertaDecisao) todos os produtos/ofertas
-- da rede JVZoo. Reproduz exatamente o que o botão "Excluir esta oferta do Radar"
-- faz na UI (DELETE /api/afiliados/radar/[id] -> db.ofertaDecisao.delete),
-- só que em lote.
--
-- Cascade automático (FK já modelada no schema.prisma, onDelete: Cascade):
--   DecisionLogOferta, TermsVersion, Termo, DomainUsageLog -> apagados junto.
-- SetNull automático: ProdutoAfiliado.ofertaDecisaoId (produtos já gerados a
--   partir da oferta NÃO são apagados, só desvinculados — igual à UI).
-- Não coberto por FK (mesma limitação da API): ItemFila.alvoId aponta pra
--   OfertaDecisao só por convenção (sem FK) — pode sobrar item de fila órfão
--   apontando pra um id que não existe mais. Rode o DELETE final abaixo se
--   quiser limpar isso também.
--
-- Uso:
--   psql -U romulo_db_user -d personal_db -f prisma/sql/ad-hoc-excluir-ofertas-jvzoo.sql

SET search_path TO creator_engine;

-- 1) PREVIEW — rode isto primeiro e confira a lista antes de destravar o DELETE abaixo.
SELECT o.id, o.nome, o."statusDecisao", o.plataformas, n.nome AS rede
FROM "OfertaDecisao" o
LEFT JOIN "Network" n ON n.id = o."networkId"
WHERE (n.nome ILIKE '%jvzoo%')
   OR EXISTS (
     SELECT 1 FROM unnest(o.plataformas) p WHERE p ILIKE '%jvzoo%'
   );

-- 2) Produtos que ficariam órfãos (só desvinculados, não apagados) — conferir também.
SELECT pa.id, pa.nome, pa.slug, pa."ofertaDecisaoId"
FROM "ProdutoAfiliado" pa
JOIN "OfertaDecisao" o ON o.id = pa."ofertaDecisaoId"
LEFT JOIN "Network" n ON n.id = o."networkId"
WHERE (n.nome ILIKE '%jvzoo%')
   OR EXISTS (
     SELECT 1 FROM unnest(o.plataformas) p WHERE p ILIKE '%jvzoo%'
   );

-- 3) DELETE efetivo — descomente o BEGIN/COMMIT (ou rode como está se seu client
--    já envolve em transação) depois de validar os SELECTs acima.
-- BEGIN;

DELETE FROM "OfertaDecisao" o
USING (
  SELECT o2.id
  FROM "OfertaDecisao" o2
  LEFT JOIN "Network" n ON n.id = o2."networkId"
  WHERE (n.nome ILIKE '%jvzoo%')
     OR EXISTS (
       SELECT 1 FROM unnest(o2.plataformas) p WHERE p ILIKE '%jvzoo%'
     )
) alvo
WHERE o.id = alvo.id;

-- Opcional: limpar itens de fila órfãos que apontavam pras ofertas apagadas
-- (a API tampouco faz isso hoje, mas evita lixo em ItemFila).
-- DELETE FROM "ItemFila" WHERE "tipoAlvo" = 'OFERTA' AND "alvoId" NOT IN (SELECT id FROM "OfertaDecisao");

-- COMMIT;
