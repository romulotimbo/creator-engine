## 1. Contrato do snapshot

- [x] 1.1 Estender o Zod 1.0.0 em `src/lib/afiliados/ingestao-adloop.ts` com `keywords[]`, `devices[]`, `locations[]` e `audiences[]` opcionais; item inválido → parse falha
- [x] 1.2 Fixture 1.0.0 atual continua parseando; fixture nova com os quatro eixos parseia; keyword sem `match_type` falha
- [x] 1.3 Mapear `bid_modifier` → `ajusteLancePct` (`nulo→0`, `1.2→20`, `0→-100`) e match Ads → `EXATA`/`FRASE`/`AMPLA`, com testes puros
- [x] 1.4 Mapear device Ads → `SMARTPHONE`/`TABLET`/`COMPUTADOR` e ignorar `CONNECTED_TV`/`OTHER`; rótulo de público `{família} · {nome}`

## 2. Processador do espelho

- [x] 2.1 Depois de casar a campanha e só com `sync_ok: true`, processar cada eixo cujo recurso está em `resources_collected`
- [x] 2.2 Criar identidade ausente (flags falsas), casar keyword case-insensitive, inserir linha `COLETA` com status Ads, lance % e métricas na moeda da conta
- [x] 2.3 Não alterar `validadoVisualmente` nem `negativado`; não importar keyword `negative = true`
- [x] 2.4 Recurso ausente não mexe no eixo; lista vazia marca vigentes `EXCLUIDO` copiando lance/métricas
- [x] 2.5 Critério sumido ou `REMOVED` → linha `COLETA` `EXCLUIDO`; identidade permanece
- [x] 2.6 Agregar o mesmo critério em vários grupos (soma métricas, status, lance do grupo com mais impressões)
- [x] 2.7 Foto idêntica à vigente não insere linha; `sync_ok: false` não mexe em índice
- [x] 2.8 Testes do processador: cria keyword, atualiza métrica, preserva flag, recurso ausente, lista vazia, timeout, agregação, reenvio idêntico
- [x] 2.9 Confirmar que o snapshot 1.0.0 sem eixos continua passando nos testes atuais de ingestão AdLoop

## 3. Ficha, USD e ações manuais

- [x] 3.1 Loader da ficha converte CPC, vendas e custo BRL→USD pela PTAX de `reference_date` da última coleta; sem PTAX, não exibe BRL como dólar e avisa
- [x] 3.2 ROI de local/público permanece razão na mesma moeda
- [x] 3.3 Copy dos índices: lance, status e métricas vêm do Ads (somente leitura); flags continuam manuais
- [x] 3.4 Campanha com `googleAdsCampaignId`: esconder Adicionar / Registrar / Excluir dos índices; manter PATCH das flags
- [x] 3.5 Campanha sem `googleAdsCampaignId`: manter cadastro manual atual
- [x] 3.6 Comparativo continua alinhando vigentes por `(tipo, chave, correspondencia)` com os rótulos novos de público

## 4. Saúde dos dados

- [x] 4.1 `atividadeMaisRecente` / loader do Painel consideram só `IndiceCampanhaLinha.origem = MANUAL`
- [x] 4.2 Teste: linha `COLETA` de hoje não tira campanha do alerta se o snapshot está velho

## 5. n8n, docs e verificação

- [x] 5.1 Documentar no `CLAUDE.md` e em `docs/VPS-ROMULOHUB.md` os recursos novos, a janela vitalícia e a ordem app → n8n
- [x] 5.2 Atualizar `CONTEXT.md`: lance/status do índice passam a espelhar o Ads; público com família; coleta ≠ Termo
- [x] 5.3 Atualizar o workflow `aCeAdsCollect26` na VPS com as consultas dos quatro eixos; Daily/Weekly/Manual seguem o mesmo Collect+POST
- [ ] 5.4 Disparo Manual numa campanha casada: ficha mostra keywords/dispositivos/locais/públicos com métricas acumuladas; flags intactas
- [x] 5.5 `npm test` no recorte de ingestão, índices, ficha e painel
