SET search_path TO creator_engine;
SELECT nome, "scoreCalculado", "completudeDados", "cpcMedioEsperado", "volumeBuscaMensal"
FROM "OfertaDecisao"
WHERE nome ILIKE 'AquaFusion%'
   OR nome = 'BloodPril'
   OR nome ILIKE 'Camhandy%'
   OR nome ILIKE 'Lulutox%'
   OR nome = 'Ergo Pillow'
ORDER BY nome;
