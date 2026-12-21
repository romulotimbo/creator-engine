## Context

A ficha já persiste os quatro índices (`IndiceCampanha` + linha append-only). A escrita atual é manual, autenticada por sessão. O snapshot n8n (`POST /api/afiliados/ingestao/ads-snapshot`, contrato 1.0.0) grava `CampanhaSnapshot`, compliance, termos e `change_event`. O Zod 1.0.0 descarta campo extra: keywords no payload atual sumiriam sem erro.

O coletor vive na VPS (`aCeAdsCollect26`), fora deste repositório. Daily = D-1; Weekly = backfill. Métrica de índice é acumulado vitalício, não o dia.

Decisões fechadas em 21/12/2026: espelhar a campanha inteira; status e lance vêm do Ads; coleta prevalece; `validado`/`negativado` só manuais; critério sumido só vira `EXCLUIDO`; converter BRL→USD na ficha; mesmo cano para os quatro eixos; lance = % do `bid_modifier`; público = audiência e demografia.

## Goals / Non-Goals

**Goals:**
- Snapshot 1.0.0 com os quatro eixos, sem quebrar o coletor atual.
- Espelho append-only `COLETA` na campanha casada.
- Ficha em USD, flags manuais, ações de cadastro só enquanto a campanha não casou com o Ads.
- Saúde dos dados ignora linha `COLETA`.

**Non-Goals:**
- Mutate no Google Ads.
- Trocar `SegmentoCampanhaSnapshot` / regra de segmento.
- Unir gênero+idade numa linha.
- Recurso novo de token ou rota.
- Contar coleta como “olhei a campanha”.

## Decisions

### 1. Estender 1.0.0 com blocos opcionais
Manter `schema_version: "1.0.0"`. Blocos `keywords[]`, `devices[]`, `locations[]`, `audiences[]` opcionais. Coletor antigo continua válido; índices ficam `Não coletado`.
**Alternativa descartada:** `1.1.0` obrigatório — quebraria o job atual no dia do deploy do app, antes do n8n.

### 2. Recurso por eixo, lista vazia ≠ ausente
`resources_collected` ganha `keyword_view`, `device`, `location_view`, `audience_view`, `gender_view`, `age_range_view`, `income_range_view`, `parental_status_view`. Ausente: não mexe no eixo. Presente e `[]`: espelho vazio, vigentes viram `EXCLUIDO`.
**Alternativa descartada:** inferir coleta pela presença da chave JSON — payload parcial apagaria o espelho.

### 3. Janela vitalícia até `window.end_date`
n8n consulta métricas dos eixos de uma data bem anterior (ou `ALL_TIME` equivalente) até D-1. `daily_metrics[]` segue D-1.
**Alternativa descartada:** gravar D-1 no vigente — a ficha pede acumulado desde o início.

### 4. Casamento e agregação
Campanha: mesmo casamento do snapshot (id, depois nome). Keyword: `(texto trim, match EXACT/PHRASE/BROAD → EXATA/FRASE/AMPLA)`, case-insensitive no texto. Dispositivo: `MOBILE→SMARTPHONE`, `TABLET→TABLET`, `DESKTOP→COMPUTADOR`; `CONNECTED_TV`/`OTHER` ficam de fora. Local: nome do `geo_target_constant`. Público: `{família} · {nome}`.
Mesmo critério em vários grupos: soma métricas; status `ATIVO` > `PAUSADO` > `EXCLUIDO`; lance do grupo com mais impressões.
**Alternativa descartada:** identidade por grupo — a ficha e o comparativo são por campanha.

### 5. Lance = `bid_modifier`
`ajusteLancePct = (bid_modifier - 1) × 100`; nulo → `0`; `0` → `-100`. Vale para os quatro eixos, inclusive keyword (Search costuma vir `0%`). CPC da tabela continua `average_cpc` realizado.
**Alternativa descartada:** mostrar `cpc_bid_micros` na coluna Lance — a coluna é percentual; o CPC realizado já tem coluna própria.

### 6. Demografia observada + quatro views
Público coleta audiências de grupo e de campanha, mais gênero, idade, renda e parental, inclusive faixas que o Ads reporta sem targeting restrito. Rótulo de família evita colisão de nome.
**Alternativa descartada:** só critério com modificador explícito — a ficha deixaria de espelhar o relatório de demografia do Ads.

### 7. Append só quando a foto muda
Se status, lance e métricas da coleta forem iguais à vigente, a ingestão não insere linha. Reenvio do mesmo `run_id` / dia não infla o histórico.
**Alternativa descartada:** append incondicional a cada sync — vigente igual, histórico ruído.

### 8. Moeda na linha, USD na ficha
Gravar CPC, vendas e custo na moeda da conta. Ficha converte BRL pela PTAX de `window.reference_date` (última coleta). Sem PTAX: não mostrar BRL como dólar; aviso na ficha. ROI de local/público = `conversions_value / custo` na mesma moeda (razão, sem PTAX).
**Alternativa descartada:** gravar já em USD — o snapshot da campanha guarda moeda original; misturaria os dois livros.

### 9. UI: flags ficam; cadastro manual só sem id Ads
Campanha com `googleAdsCampaignId`: some Adicionar / Registrar / Excluir dos índices. Flags da keyword permanecem. Campanha ainda sem id Ads: cadastro manual segue, para o intervalo até o primeiro casamento.
**Alternativa descartada:** manter Registrar sempre — a coleta do dia seguinte apagaria o gesto na tela.

### 10. Saúde ignora `COLETA`
`atividadeMaisRecente` lê só linha `MANUAL`. Snapshot diário continua sendo a atividade automática.
**Alternativa descartada:** coleta renovar o índice todo dia — o alerta “sem métrica” nunca dispararia por falta de snapshot se a coleta de índice rodasse.

### 11. n8n fora do repo, mesmo Collect+POST
Consultas GAQL novas entram no `aCeAdsCollect26`. Falha de um eixo omite o recurso e segue o snapshot da campanha. Documentar em `CLAUDE.md` e `docs/VPS-ROMULOHUB.md`.

## Consultas (orientação ao coletor)

| Eixo | FROM | Identidade | Lance | Métricas |
|---|---|---|---|---|
| Keyword | `keyword_view` | `keyword.text` + `match_type` | `ad_group_criterion.bid_modifier` | acumulado até D-1 |
| Dispositivo | `campaign` + `segments.device` e `campaign_criterion` tipo DEVICE | device | `campaign_criterion.bid_modifier` | idem |
| Local | `location_view` | nome do geo target | `campaign_criterion.bid_modifier` | idem |
| Audiência | `ad_group_audience_view` / `campaign_audience_view` | `display_name` | `bid_modifier` | idem |
| Demografia | `gender_view`, `age_range_view`, `income_range_view`, `parental_status_view` | enum traduzido | `bid_modifier` | idem |

Keyword negativa (`negative = true`) fica de fora do espelho de palavra-chave.

## Risks / Trade-offs

- [Keyword Lance quase sempre 0% na Search] → combinado; CPC realizado permanece na coluna CPC.
- [Público antigo `masculino 45-54` vira EXCLUIDO] → espelho; linhas novas do Ads nascem ao lado.
- [PTAX única sobre acumulado vitalício] → aproximação; o Painel já aceita PTAX do dia do valor, aqui o valor não tem um dia só.
- [n8n e app em deploys distintos] → blocos opcionais; app novo + n8n velho = índices intactos.
- [Demografia observada aumenta a lista] → sanfona de palavras-chave já existe; público pode crescer e a ficha lista tudo.
- [Dois grupos com lances diferentes] → regra do grupo com mais impressões; histórico não guarda o outro grupo.

## Migration Plan

1. Deploy do app: contrato aceita blocos opcionais; processador só age se o recurso veio; ficha converte USD; Saúde ignora `COLETA`.
2. Atualizar `aCeAdsCollect26` na VPS e disparar Manual numa campanha casada; conferir vigentes na ficha.
3. Daily/Weekly passam a trazer os eixos no mesmo Collect+POST.
4. Rollback: reverter app; n8n antigo continua no 1.0.0 sem eixos. Linhas `COLETA` já gravadas permanecem como vigente até nova coleta ou registro manual em campanha sem id Ads.

## Open Questions

Nenhuma bloqueante. Renda e parental entram na demografia; faixas observadas entram mesmo sem lance explícito.
