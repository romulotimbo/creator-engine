# Creator Engine — CLAUDE.md

Sistema operacional para criação e gestão de personas digitais em Instagram, TikTok, YouTube e FanVue.
Desenvolvido por Rômulo — projeto local, deploy futuro em VPS (romulohub.cloud).

> **Arquitetura em dois níveis:**
> - **Creator Engine (nível superior):** ferramentas, templates, SOPs, prompts globais, analytics cross-persona — reutilizáveis entre todas as personas.
> - **PersonaForge (módulo interno):** gestão operacional de cada persona específica — contas, roteiros, calendário, funil, financeiro, imagens, credenciais.
>
> O que antes se chamava "PersonaForge" é agora o módulo PF dentro do Creator Engine.
> **Renomeação concluída:** `package.json` (`name: "creator-engine"`), `layout.tsx`, `sidebar.tsx` e tela de login já refletem "Creator Engine".

---

## Infraestrutura / Hospedagem (VPS romulohub.cloud)

Deploy em VPS com 4 containers Docker gerenciados pelo Traefik:

| Container | Função | URL |
|---|---|---|
| `creator-engine-api` | Esta aplicação (Next.js). O **plano de ataque** atual vira página subordinada. | `https://romulohub.cloud/creator-engine/` |
| `postgres` | `pgvector/pgvector:pg17` — relacional + vetorial | interno |
| `hermes-agent` | Agente LLM (não tocar). Consulta/grava direto no Postgres. | `https://hermes.romulohub.cloud/` |
| `traefik` | Reverse proxy / gestão de URLs | `:80/:443` |

**Subpath:** a app é servida sob `/creator-engine` → `next.config.ts` usa `basePath: "/creator-engine"` (sobrescreva com `BASE_PATH=""` para dev na raiz). `NEXTAUTH_URL` deve incluir o subpath.

**Banco — separação por schema (1 database, vários schemas):**
- Database `personal_db`, usuário `romulo_db_user`
- `public` → apps **pessoais** (inclui `creator_engine_state` = plano de ataque atual)
- `creator_engine` → apps de **negócio** (esta aplicação — `?schema=creator_engine` na `DATABASE_URL`)
- `rag` → base **vetorial** (pgvector) para LLM/RAG futuro (landing page)

Escolha de schemas (não databases separados) é deliberada: o `hermes-agent` acessa `creator_engine.*` via cross-schema nativo do Postgres na mesma conexão.

**Scripts SQL (`prisma/sql/`)** — rodar manualmente em banco existente (`init-db.sql` só roda em volume novo):
- `00-init-schemas.sql` — cria schemas `creator_engine` e `rag` (idempotente). Extensão `vector` fica comentada (exige superuser).
- `01-copy-plano-de-ataque.sql` — **copia** `public.creator_engine_state` → `creator_engine` (`CREATE TABLE LIKE INCLUDING ALL` + `INSERT`). A tabela original fica **intacta** (hermes/checklist seguem funcionando); a cópia é para migrar a app oportunamente. Idempotente.

```bash
psql -U romulo_db_user -d personal_db -f prisma/sql/00-init-schemas.sql
psql -U romulo_db_user -d personal_db -f prisma/sql/01-copy-plano-de-ataque.sql
```

A cópia `creator_engine.creator_engine_state` ainda **não está modelada** no `schema.prisma` (placeholder comentado). Não rodar `prisma db push --accept-data-loss` antes de introspeccioná-la.

---

## Stack

- **Next.js 16.2.9** com App Router (`src/app/`) e TypeScript
- **Prisma 6** + **PostgreSQL** (Docker no VPS; local via .env.local)
- **NextAuth v5** (`next-auth@^5.0.0-beta.28`) com Credentials provider + JWT strategy + `@auth/prisma-adapter`
- **Tailwind CSS v4** via `@tailwindcss/postcss`
- **Radix UI** para componentes headless
- **Recharts** para gráficos
- **date-fns** com locale pt-BR
- **Zod** para validação
- **bcryptjs** para hashing de senhas
- **AES-256-GCM** via Node.js crypto para credenciais criptografadas no banco

---

## Estrutura de Arquivos

```
src/
├── app/
│   ├── (auth)/
│   │   ├── layout.tsx              # Layout de tela cheia centralizada
│   │   └── login/page.tsx          # Tela de login (client component)
│   ├── (dashboard)/
│   │   ├── layout.tsx              # Auth guard + sidebar + main container
│   │   ├── page.tsx                # Dashboard global (server component)
│   │   ├── personas/
│   │   │   ├── page.tsx            # Lista de personas
│   │   │   ├── nova/page.tsx       # Formulário de criação
│   │   │   └── [slug]/
│   │   │       ├── page.tsx        # Hub da persona (stats, contas, info)
│   │   │       ├── roteiros/       # Lista de posts/roteiros
│   │   │       ├── calendario/     # Calendário da persona
│   │   │       ├── metricas/       # Snapshots de seguidores por conta (histórico + gráfico)
│   │   │       ├── funil/          # Funil de monetização + checklist
│   │   │       ├── imagens/        # Galeria de imagens geradas por IA
│   │   │       └── credenciais/    # Credenciais criptografadas
│   │   ├── financeiro/page.tsx     # Receitas e custos globais
│   │   ├── discovery/page.tsx      # Hub de ideias e experimentos
│   │   └── calendario/page.tsx     # Calendário global de posts
│   ├── api/
│   │   ├── auth/[...nextauth]/route.ts
│   │   ├── personas/route.ts       # GET (lista) + POST (cria)
│   │   ├── personas/[slug]/route.ts # GET + PUT + DELETE
│   │   ├── posts/route.ts          # GET (filtros: personaId, status, tipo) + POST
│   │   ├── financeiro/route.ts     # GET (resumo) + POST (receita ou custo)
│   │   ├── discovery/route.ts      # GET + POST
│   │   └── metricas/route.ts       # GET (lista) + POST (snapshot upsert)
│   │   └── metricas/[id]/route.ts  # PUT + DELETE snapshot
│   ├── layout.tsx                  # Root layout (Inter font, dark bg)
│   └── globals.css                 # CSS variables do tema escuro
├── components/
│   ├── layout/sidebar.tsx          # Sidebar fixa com navegação (client component)
│   ├── dashboard/
│   │   ├── stats.tsx               # Cards de métricas globais
│   │   └── personas-table.tsx      # Tabela de personas com contas e progresso
│   └── personas/
│       └── persona-card.tsx        # Card de persona para grid
├── lib/
│   ├── db.ts                       # Singleton do Prisma client
│   ├── auth.ts                     # Configuração NextAuth v5
│   ├── encryption.ts               # encrypt/decrypt AES-256-GCM
│   ├── metricas.ts                 # parse date, upsert dia, sync seguidoresAtual
│   └── utils.ts                    # cn(), formatDate(), formatCurrency(), slugify(), constantes
├── types/
│   └── index.ts                    # Re-exports Prisma + tipos compostos
prisma/
├── schema.prisma                   # Schema completo (ver seção abaixo)
└── seed.ts                         # Seed: usuário admin + persona veesemfiltro
```

---

## Tema Visual (Dark Mode)

Variáveis CSS em `globals.css`:

| Variável | Valor | Uso |
|---|---|---|
| `--background` | `#0a0a0f` | Fundo geral |
| `--card` | `#111118` | Cards e painéis |
| `--border` | `#1e1e2e` | Bordas |
| `--border-subtle` | `#2d2d3f` | Inputs e bordas secundárias |
| `--primary` | `#7c3aed` | Roxo primário (botões, links) |
| `--accent` | `#4a0e8f` | Roxo escuro (hover) |
| `--text` | `#e2e8f0` | Texto principal |
| `--text-muted` | `#94a3b8` | Texto secundário |
| `--text-faint` | `#64748b` | Labels e placeholders |

Regra: componentes usam inline styles com esses valores (sem classes Tailwind de cor, pois Tailwind v4 não tem compiler local).

---

## Banco de Dados — Modelos Principais

### Personas e Status
- `Persona` — entidade central (slug único, nomeArtistico, nicho, aparencia, personalidade, backstory, incongruenciaCentral, disclosureIa)
- `PersonaStatus` enum: `ATIVA | TESTE | SHADOW_BAN | SUSPENSA | BANIDA`
- `PersonaStatusLog` — histórico de transições de status

### Plataformas
- `ContaPlataforma` — conta por plataforma (Instagram, TikTok, YouTube, FanVue, Facebook)
- `MetricaHistorica` — snapshots de seguidores, engajamento e receita diária

### Posts / Roteiros
- `Post` — 15 campos de conteúdo + promptIa + status + dataPublicacao + ordem
- `TipoPost` enum: `IMAGEM | REEL | STORY | ENSAIO | CARROSSEL`
- `PilarConteudo` enum: `IDENTIDADE | LIFESTYLE | SENSUALIDADE | BASTIDORES`
- `StatusPost` enum: `PENDENTE | APROVADO | AGENDADO | PUBLICADO | REJEITADO`

### Monetização e Financeiro
- `FunilMonetizacao` — landing page, link afiliado, faixas de preço
- `ChecklistItem` — itens de setup por bloco
- `Receita` / `Custo` — transações financeiras por persona (ou globais)

### Operacional
- `Credencial` — credenciais criptografadas (AES-256) por persona (`global=false`, `personaId`) ou globais/ferramentas (`global=true`, `ferramentaId` opcional → `Ferramenta`)
- `FluxoImagem` / `ImagemGerada` — registro de workflows de geração de imagem por IA
- `DiscoveryEntry` — ideias, experimentos, tendências e aprendizados
- `PlanoSemanal` / `KpiSemana` — planejamento e metas semanais por persona

### Auth (NextAuth v5)
- `User`, `Account`, `Session`, `VerificationToken`

---

## Configuração do Ambiente

### Variáveis necessárias (`.env.local`)

```env
DATABASE_URL="postgresql://romulo_db_user:SENHA@localhost:5432/personal_db?schema=creator_engine"
AUTH_SECRET="gere-com-openssl-rand-base64-32"
NEXTAUTH_URL="http://localhost:3000/creator-engine"
ENCRYPTION_KEY="gere-com-openssl-rand-hex-32"
# BASE_PATH=""   # use "" para rodar na raiz em dev (sem o subpath /creator-engine)
```

### Primeiros passos após clonar

```bash
npm install                  # dependências já instaladas, mas rodar se necessário
npx prisma db push           # cria schema no banco (sem migrations formais)
npx prisma generate          # gera o Prisma client
npm run db:seed              # cria admin@creator-engine.local / creatorengine123 + veesemfiltro
npm run dev                  # http://localhost:3000/creator-engine (ou raiz com BASE_PATH="")
```

### Scripts disponíveis

```bash
npm run dev          # desenvolvimento com hot reload
npm run build        # build de produção
npm run db:push      # sincroniza schema → banco (dev)
npm run db:migrate   # migrations formais (produção)
npm run db:generate  # regenera Prisma client após mudar schema
npm run db:studio    # abre Prisma Studio (UI do banco)
npm run db:seed      # popula dados iniciais
```

---

## Persona Inicial: veesemfiltro

Persona de exemplo já no seed:
- **Slug:** `veesemfiltro`
- **Nicho:** Lifestyle alternativo / afiliados / conteúdo adulto
- **Aparência:** Mulher branca, 25-30 anos, cabelo pixie curto, tatuagens visíveis (braços, pescoço), estética edgy/alternativa
- **Personalidade:** Forte, direta, provocativa, confiante. Tom irreverente, às vezes irônico
- **Incongruência central:** Estética alternativa/tatuada vs. posicionamento conservador
- **Contas no seed:** Instagram e TikTok (@veesemfiltro), meta de 5.000 seguidores cada
- **Disclosure IA:** ativo

---

## Decisões Técnicas Importantes

1. **NextAuth v5 com JWT** — sem sessions no banco (somente Credentials). O `PrismaAdapter` está configurado mas `strategy: "jwt"` evita criar linhas em `Session`.

2. **AES-256-GCM para credenciais** — a `Credencial.valorEnc` armazena `iv:tag:data` como hex string. Nunca salvar credenciais em plaintext. A chave vem de `ENCRYPTION_KEY` (64 chars hex = 32 bytes).

3. **Sem classes de cor Tailwind** — Tailwind v4 sem compiler não gera utilidades de cor customizadas. Usar CSS variables via inline styles ou `var(--primary)` no CSS.

4. **Server Components por padrão** — pages são async server components que buscam dados diretamente via `db.*`. Apenas sidebar e login são `"use client"`.

5. **Slug como identificador de persona** — URLs usam slug (ex: `/personas/veesemfiltro`), não ID. O slug é único e imutável após criação.

6. **Formatação pt-BR** — `formatDate()` usa `date-fns/ptBR`, `formatCurrency()` usa `Intl.NumberFormat('pt-BR', {currency: 'BRL'})`.

7. **Dois fluxos de calendário** — `/personas/[slug]/calendario` = grid mensal + bandeja "Sem data" com **drag-and-drop** (fluxo operacional principal). `/calendario` (global) = tabela cross-persona + modal "Agendar post" (wizard persona → conta → roteiro → data). Chips no calendário persona usam `color-mix(in oklch, var(--token) …)` — nunca concatenar sufixo hex em `var(--*)`.

---

## O Que Ainda Falta Implementar

### Fase 0 — Setup (FAZER PRIMEIRO em cada sessão nova)
- [x] ~~Banco de dev local~~ — `docker-compose.dev.yml` (pgvector/pgvector:pg17). Sobe com `docker compose -f docker-compose.dev.yml up -d`; scripts em `prisma/sql/` criam os schemas no init.
- [x] ~~Criar `.env`~~ — arquivo único (Next + Prisma CLI + seed), `DATABASE_URL` com `?schema=creator_engine`, segredos gerados, `BASE_PATH=""` para dev na raiz.
- [x] ~~Rodar `db push && db:seed && dev`~~ — schema aplicado, seed `admin@creator-engine.local` / `creatorengine123`, app em `http://localhost:3000`.
- [x] ~~Renomear "PersonaForge" → "Creator Engine"~~ — feito em `layout.tsx`, `sidebar.tsx`, `package.json`, login, schema, `.env.example`
- [x] ~~**Plano de ataque**~~ — `/plano-de-ataque` com model `PlanoAtaqueItem` e checklist editável

### Fase 1 — PersonaForge (alta prioridade)
- [x] ~~**Formulário de persona com contas**~~ — `/personas/nova`: cria `Persona` + `ContaPlataforma` em transação única (nested create). Valida RN-02 (FanVue exige disclosure) e unicidade de plataforma. ✅ verificado contra o banco.
- [x] ~~**Modal CRUD de posts**~~ — `/personas/[slug]/roteiros`: modal cria/edita/exclui posts com todos os 15+ campos; endpoint `/api/posts/[id]` (PUT/DELETE); RN-04 (BANIDA não agenda) e aviso RN-02 no promptIa. ✅ ciclo verificado no banco.
- [x] ~~**Aprovação de post**~~ — dropdown de status inline na tabela de roteiros, confirmação ao publicar; PUT seta `dataStatus` e auto-preenche `dataPublicacao` em PUBLICADO. ✅ verificado.
- [x] ~~**Importação de XLSX**~~ — `/api/posts/import` (ExcelJS): parseia as 4 abas de conteúdo (cabeçalho linha 3), mapeia colunas A–R → campos do `Post`, createMany em transação com modo append/replace. Botão na UI de roteiros. ✅ 521 posts da planilha importados para veesemfiltro.
- [x] ~~**Calendário interativo mensal**~~ — `/personas/[slug]/calendario`: grid mensal (date-fns, semana seg-dom), navegação de mês, chips coloridos por status, **drag-drop** para reagendar (PUT dataPublicacao otimista) + bandeja de roteiros sem data. ✅ contrato verificado.
- [x] ~~**Gráficos Recharts no dashboard**~~ — hub da persona: linha de crescimento de seguidores (uma linha por plataforma, via MetricaHistorica) + barras receita×custo por mês, com estados vazios. ✅ agregação verificada com amostra.
- [x] ~~**Modal add receita/custo**~~ — `/financeiro`: botões + Receita / + Custo abrem modal validado (Zod no server, coerção valor/data); custo global (personaId null); `router.refresh()` recalcula P&L. ✅ verificado.
- [x] ~~**Plano semanal**~~ — `/personas/[slug]/plano`: cards por semana ISO, modal cria/edita sprint com KPIs dinâmicos (início/meta/atual) e barra de progresso; rotas `/api/planos` e `/api/planos/[id]` (replace de KPIs em transação); unicidade por semana. ✅ verificado.

### Fase 2 — Creator Engine (novos módulos — schema novo necessário)

Os módulos abaixo **não estão no `schema.prisma` atual**. Adicionar antes de implementar as UIs:

#### CE-01: Ferramentas
- [x] ~~Adicionar modelos `Ferramenta`, `CategoriaFerramenta`, `StatusAssinatura` ao schema~~ — feito + `db push`. ✅ smoke test (enums, String[], Json).
- [x] ~~Rota `/ferramentas` com CRUD e dashboard de assinaturas~~ — CRUD via modal (`/api/ferramentas` + `[id]`), dashboard com custo mensal agregado (ativas+trial), contagem e **alertas de renovação ≤7 dias**; sidebar com seção Creator Engine. ✅ agregação verificada; 6 ferramentas reais semeadas.
- [x] ~~**Credenciais globais em Ferramentas**~~ — seção em `/ferramentas` via `CredenciaisPanel` (`global=true`); campo `servico` (ex.: IPRoyal); vínculo opcional `ferramentaId`; API `/api/credenciais`; page resiliente se migration pendente.
- [x] ~~**QA pré-deploy**~~ — Vitest (`npm test`), Playwright smoke (`E2E_SMOKE=1 npm run test:e2e`), `scripts/smoke-local.sh`, CI GitHub Actions.

#### CE-02: Templates de Conteúdo
- [x] ~~Adicionar modelos `TemplateConteudo`, `VariavelTemplate`, `ExemploTemplate` ao schema~~ — feito + `db push`.
- [x] ~~Rota `/templates` com editor e sistema de variáveis (`{{nome_persona}}`, `{{nicho}}`)~~ — CRUD via modal (`/api/templates` + `[id]`), variáveis auto-detectadas do conteúdo (descrição/valor padrão), filtros por categoria; botão **"Usar template"** instancia para persona (pré-preenche nome/nicho, preview ao vivo, registra `ExemploTemplate` + incrementa `usos`) via `/api/templates/[id]/usar`. ✅ verificado.

#### CE-03: SOPs
- [x] ~~Adicionar modelos `Sop`, `SopPasso`, `SopHistorico`, `ExecucaoSop` ao schema~~ — feito + `db push` (ChecklistSop fundido em SopPasso). ✅
- [x] ~~Rota `/sops` com execução guiada step-by-step e histórico~~ — CRUD via modal (`/api/sops` + `[id]`) com passos ordenáveis e ferramenta por passo; **execução guiada** com checklist + progresso + atribuição a persona (`/api/sops/[id]/executar` grava `ExecucaoSop`); changelog versionado (`SopHistorico`). ✅ verificado.

#### CE-04: Prompts Globais
- [x] ~~Adicionar modelos `PromptGlobal`, `CategoriaPrompt`, `PromptExemplo` ao schema~~ — feito + `db push` (Task 9). ✅ smoke test.
- [x] ~~Rota `/prompts` com galeria, filtros e validação de lista negra (RN-02)~~ — CRUD via modal (`/api/prompts` + `[id]`), galeria com thumbnails de `PromptExemplo`, filtros por categoria/ferramenta, parâmetros JSON, alerta RN-02 (lista negra centralizada em `utils`, reusada no modal de posts). ✅ verificado.
- [x] ~~Importar `promptIa` dos `Post` existentes para a biblioteca global~~ — `POST /api/prompts/import` + botão em `/prompts`

#### CE-05: Analytics Cross-Persona
- [x] ~~Rota `/analytics` com gráficos comparativos de seguidores, ROI por persona, ranking de pilares~~ — linha comparativa por persona (MetricaHistorica), tabela de ROI (receita/custo) ordenada, ranking de pilares (barras). ✅ agregação verificada.
- [x] ~~Alertas automáticos: persona sem post há 7+ dias, conta sem métrica há 3+ dias~~ — cards de alerta no topo do `/analytics`. ✅ verificado.

### Baixa Prioridade
- [x] ~~**Credenciais com reveal**~~ — `/personas/[slug]/credenciais`: CRUD com valor criptografado AES-256-GCM (`/api/credenciais` + `[id]`); **reveal exige senha mestra** (re-auth bcrypt da senha da conta, `/api/credenciais/[id]/reveal`); **audit log** (`CredencialLog`, sobrevive à exclusão via SetNull) registra CRIADA/REVELADA/EDITADA/EXCLUIDA/REVELACAO_NEGADA. ✅ verificado. **TOTP** como 2º fator quando MFA ativo (`/perfil`).
- [x] ~~**Status Log**~~ — histórico visual de mudanças de status da persona no hub
- [x] ~~**Export para Excel**~~ — exportar roteiros filtrados para `.xlsx` (`/api/posts/export`)
- [x] ~~**MFA/TOTP**~~ — setup em `/perfil`, exigido no login e reveal de credenciais

---

## Sidebar — Estrutura de Navegação

```
Creator Engine
├── Dashboard Global        /               IMPLEMENTADO
├── Personas (PersonaForge) /personas       IMPLEMENTADO
├── Afiliados               /afiliados      IMPLEMENTADO (3 abas)
│   ├── Painel · Hoje       /afiliados                 (saúde, placar USD, fila do dia, ativas, radar)
│   │                       /afiliados/fila, /nao-reconciliados ("ver tudo" a partir do Painel)
│   ├── Ofertas             /afiliados/ofertas         (Novas | Ativas | Paradas; ficha /ofertas/[id])
│   │                       /afiliados/radar, /produtos, /campanhas (seguem por URL)
│   └── Configuração        /afiliados/configuracao    (contas de tráfego + limiares)
├── Calendário              /calendario     IMPLEMENTADO
├── Financeiro              /financeiro     IMPLEMENTADO
├── Discovery               /discovery      IMPLEMENTADO
── [ Creator Engine ] ─────────────────────────────────
├── Ferramentas             /ferramentas    IMPLEMENTADO
├── Templates               /templates      IMPLEMENTADO
├── SOPs                    /sops           IMPLEMENTADO
├── Prompts Globais         /prompts        IMPLEMENTADO
└── Analytics Global        /analytics      IMPLEMENTADO
```

Estúdio de Vídeo: código mantido no repositório, fora desta sidebar e fora do deploy de produção.

### Estúdio de Vídeo (esteira de estilização — Remotion)

Aplica branding/legenda a vídeos brutos (produzidos fora da esteira) por um roteiro
parametrizado, com a identidade **Tactical Rebel** da persona veesemfiltro.

- **Ferramenta:** Remotion (workspace isolada em `remotion/`, fora do bundle Next).
- **Identidade:** `docs/Guia_Linha_Editorial_Tactical_Rebel.md` → tokens em `brand/tokens.ts` (fonte única).
- **Contrato do roteiro:** timeline JSON validada por Zod em `src/lib/estudio/timeline.ts` (do seg X ao seg Y: texto + estilo + animação + asset/tag). Adapter segundos→frames + testes em `timeline.test.ts`.
- **Fluxo:** ingestão por diretório/upload (`FonteVideo`) → roteiro (`RoteiroEstilizacao`) → job (`JobRender`, fila no Postgres) → worker `creator-engine-render` (Remotion + FFmpeg/ExifTool) grava em `/data/estudio/output`.
- **Modelos novos:** `FonteVideo`, `AssetEstilizacao`, `TemplateVideo`, `RoteiroEstilizacao`, `JobRender` (+ enums `FormatoVideo`, `StatusJobRender`). `personaId`/`postId` são referências soltas (sem relação formal) — gancho para publicação futura (n8n/Instagram), **não implementada**.
- **API:** `/api/estudio/*` (fontes, fontes/scan, assets, templates, roteiros, jobs).
- **SQL prod:** `prisma/sql/02-estudio-video.sql` (idempotente, para banco existente).

### Afiliados — Ciclo de Teste e Escala

Fecha o ciclo ingestão → teste → escala do módulo Afiliados: `VendaAfiliado` (comissão
confirmada pela rede) é a fonte de verdade de ROI que decide — não mais
`CampanhaSnapshot.receitaConfirmada` (Ads), que vira só auditoria/referência.

- **Ingestão agnóstica de fonte:** `POST /api/afiliados/ingestao` (Ads Scripts, CSV, séries
  de demanda), despacho por `tipo` (`CAMPANHA_DIARIO`/`SEGMENTO`/`SERIE_TERMO`), materializa
  calendário (dia sem métrica = zero). Linha que não casa por
  `(googleAdsCustomerId, nomeCampanhaGoogleAds)` vira `CampanhaNaoReconciliada` — sem
  auto-criar `Campanha`. Token dedicado `AFILIADOS_INGEST_TOKEN` (header `X-Ingest-Token`),
  distinto de `N8N_PUBLISH_TOKEN`.
- **Ingestão Google Ads (n8n → API):** `POST /api/afiliados/ingestao/ads-snapshot`, mesmo token
  `AFILIADOS_INGEST_TOKEN` / header `X-Ingest-Token`, contrato `schema_version: "1.0.0"`.
  O coletor é o n8n da VPS (`https://n8n.romulohub.cloud/`, v2.28.6) falando **direto** com a
  Google Ads API (`googleAds:searchStream`, `GOOGLE_ADS_API_VERSION=v26`). Não usa AdLoop,
  não usa o nó nativo Google Ads do n8n 2.28 (ainda aponta para a API v21, desligada) e não
  faz `mutate`. `source.provider` = `google_ads_api`. A fonte interna do chip continua
  `n8n_adloop` e o rótulo da UI ainda diz `Sync n8n/AdLoop`. Casa campanha por
  `googleAdsCampaignId` e depois pelo nome; nunca auto-cria. Grava gasto na moeda original;
  o Painel e o teto convertem BRL→USD pela PTAX de venda (BCB) na leitura, usando
  `ContaTrafego.currencyCode` (a conta vence `Campanha.moeda`). Sem cotação, o
  trecho em BRL fica de fora do total e a Saúde avisa. A ingestão alinha
  `Campanha.moeda` ao `currency_code` Ads mesmo quando o campo já estava preenchido. Workflows: Collect+POST
  `aCeAdsCollect26` (ativo), Daily D-1 `aCeAdsDaily2026` (cron `0 7 * * *`, timezone
  `America/Sao_Paulo`, ativo), Weekly Backfill `aCeAdsWeekly26` (domingo `0 8 * * 0`,
  janela D-7..D-1, ativo), Manual `aCeAdsManual26` (inativo). Daily e Weekly ainda não
  tinham execução em 2026-12-20. `checkout_conversions` vem sempre `null` (não há ação de
  checkout; Purchase/postback não entra nesse campo). `sync_ok: false` não materializa zero.
  Recurso ausente em `resources_collected` degrada para `Não coletado`. Chip Sync sai do
  verde após `afiliados.syncAtrasoHoras` (26h), `partial_success` ou falha.
  Índices da ficha (palavra-chave, dispositivo, local, público) entram no mesmo
  snapshot 1.0.0 em blocos opcionais `keywords[]` / `devices[]` / `locations[]` /
  `audiences[]`, com métricas vitalícias até `window.end_date`. Recursos:
  `keyword_view`, `device`, `location_view`, `audience_view`, `gender_view`,
  `age_range_view`, `income_range_view`, `parental_status_view`. Recurso ausente
  não mexe naquele eixo; lista vazia marca vigentes `EXCLUIDO`. Deploy do app
  antes de atualizar o `aCeAdsCollect26`: coletor antigo continua válido e os
  índices ficam intactos. SQL prod:
  `prisma/sql/26-afiliados-painel-hoje-adloop.sql` (schema + expirar itens antigos de
  `teste.tetoComissao` / `teste.alertaFaixaAlta`). Teto de teste = 100% da comissão em USD.
  Contas coletadas: `GOOGLE_ADS_CUSTOMER_IDS=8424308084,2543050570,8983053415`, MCC
  `GOOGLE_ADS_LOGIN_CUSTOMER_ID=4678254098`. Cada `ContaTrafego` GOOGLE precisa de
  `googleAdsCustomerId` preenchido, senão o snapshot não casa.
  Primeira carga em produção: 2026-12-20 13:57 America/Sao_Paulo, workflow Manual, `run_id`
  `2026-12-20T13:57:53-03:00_n8n_googleads_manual`, janela 2026-12-13..19, status `success`,
  3 contas ok, 16 snapshots, 10 materializados, 0 não-reconciliados, 313 changes novos.
  Quatro campanhas casaram por id (PinealXT, Hume Health, Hume Care, RetinaClear).
  Contas GOOGLE sem `googleAdsCustomerId` (`allowpermanentother@gmail.com`,
  `balestrinjulien`) são contingência ainda sem Google Ads vinculado.
  Campanha pausada ou encerrada sem `googleAdsCampaignId` pode permanecer assim.
  Advanced Amino: testes antigos `ENCERRADO` na Pawlax; reteste
  `advanced-amino-clickbank-US,CA,AU,UK-122026` (`TESTANDO`) na `nutracheck`
  (`8983053415`), produto associado às duas contas. O `googleAdsCampaignId` do
  reteste entra na próxima coleta em que o Ads devolver métrica com esse nome.
- **Bandeja de não-reconciliados:** UI `/afiliados/nao-reconciliados` (pendentes:
  `resolvidoEm` nulo). Vincular (`POST /api/afiliados/nao-reconciliados/[id]/reconciliar`)
  processa a linha bruta como se tivesse casado (`CAMPANHA_DIARIO`/`SEGMENTO`) e marca
  `resolvidoEm` + `resolvidoCampanhaId` — não apaga o registro. `GET` lista a bandeja.
- **`CampanhaSnapshot.gasto` é sempre o gasto do período** que termina em `dataSnapshot`:
  diário na ingestão automática; desde a leitura anterior na entrada manual da ficha
  (`/campanhas/[id]/snapshots`) e no import CSV, que informam o **acumulado** — guardado em
  `CampanhaSnapshot.gastoAcumulado` (null nas linhas da ingestão). O delta é derivado na
  escrita (`src/lib/afiliados/gasto-acumulado.ts`); acumulado que diminui → 422. Logo
  `Campanha.gastoTotalAcumulado` (soma dos períodos) = último acumulado informado, e o
  rollup do produto soma o gasto total das campanhas. SQL prod:
  `prisma/sql/24a-diagnostico-gasto-acumulado.sql` (conferir) e depois
  `prisma/sql/24-gasto-acumulado-manual.sql` (coluna + backfill + recálculo dos rollups),
  antes do merge na `main`.
- **Limiares de decisão:** `LimiarGlobal` (chave+JSON global) com override em
  `ProdutoAfiliado.limiaresOverride` — chaves documentadas em `src/lib/afiliados/limiares.ts`.
- **Fila de decisão:** `ItemFila` (`src/lib/afiliados/fila.ts`). Tela `/afiliados/fila` e a
  Fila de Decisão do Dia no Painel têm ações. Estados `ABERTO`/`ADIADO`/`APLICADO`/`DISPENSADO`/`EXPIRADO`; dedup por
  `(regra, tipoAlvo, alvoId)` enquanto não-terminal; prioridade vem da regra, nunca da fila.
  Operador: **confirmar** (→ `APLICADO`; opcionalmente cria `AjusteCampanha` origem `FILA`;
  se `regra=escala.gatilho` promove `TESTANDO`→`ESCALANDO`), **adiar**, **dispensar**.
  Embed somente-leitura na ficha da campanha; no Radar, só o indicador de
  `radar.curvaAscendente`. API: `GET /api/afiliados/fila`, `PATCH /api/afiliados/fila/[id]`.
- **Regras codificadas** em `src/lib/afiliados/regras/` (teste, reteste, escala, mensuração
  mensal/ritmo/recuo, segmento geo×dispositivo, curva ascendente do Radar) — dispatcher central
  `regras/index.ts:avaliarRegrasCampanha`, chamado a cada escrita relevante de
  `CampanhaSnapshot`/`VendaAfiliado`/`AjusteCampanha`.
- **Upload de conversão offline:** `GET /api/afiliados/conversoes-offline/csv` (token
  `AFILIADOS_OFFLINE_TOKEN`, header `X-Offline-Token`) — CSV pronto para
  `AdsApp.bulkUploads().newCsvUpload().forOfflineConversions()`; só venda `APROVADA` sobe,
  nunca checkout.
- **Postback duplo da landing (padrão de produto novo):** a URL da rede aponta
  só para o `*-postback` da LP. A landing sobe a conversão ao Google Ads e
  encaminha a mesma venda a `GET /api/afiliados/postback` com
  `produto=<ProdutoAfiliado.slug>`, `txid`, `payout` e `key`. Receptor genérico
  em `src/lib/afiliados/postback-generico.ts`; produto resolvido pelo slug,
  nunca por `googleAdsCustomerId` nem pelo domínio. Grava `VendaAfiliado`
  (`origem=WEBHOOK`, `status=APROVADA`, `plataformaAfil` do produto,
  `statusUploadAds=ENVIADA`) idempotente por `(plataformaAfil, txid)`.
  `campaign` casa `Campanha.googleAdsCampaignId` do mesmo produto; sem
  casamento a venda entra sem campanha e a oferta mesmo assim soma a comissão.
  Reenvio do mesmo `txid` continua 200 sem segunda venda; se a venda ainda
  estiver sem `campanhaId` e o reenvio trouxer `campaign` casável, o receptor
  atribui e recalcula rollup/regras, sem sobrescrever atribuição já gravada.
  O `script.js` da LP grava `sub3` a partir de `gad_campaignid`/`campaignid`;
  a URL de postback da rede ecoa `{sub3}`; o `*-postback` persiste e encaminha
  `campaign`. Env da landing: `CREATOR_ENGINE_POSTBACK_URL`, `CREATOR_ENGINE_POSTBACK_TOKEN`,
  `CREATOR_ENGINE_PRODUTO_SLUG`. Falha do CE não muda o HTTP da rede. Guia:
  `docs/postback-duplo-landing.md`. Produto novo nasce com postback duplo e
  **não** ganha rota nova no Creator Engine.
- **Postback MediaScalers/Everflow (fallback Katori):** `GET /api/afiliados/postback/mediascalers`
  autenticado pelo query param `key` (`AFILIADOS_POSTBACK_TOKEN`), distinto dos
  tokens de ingestão e de conversão offline. A Everflow dispara GET e não manda
  header. Grava `VendaAfiliado` (`origem=WEBHOOK`, `status=APROVADA`,
  `plataformaAfil=MEDIASCALERS`, `statusUploadAds=ENVIADA`) idempotente por
  `txid`. Conta fixa `googleAdsCustomerId=2543050570`. `campaign` casa
  `Campanha.googleAdsCampaignId`; sem casamento a venda entra sem campanha.
  Reenvio com `campaign` casável atribui venda MediaScalers ainda sem
  `campanhaId`, sem duplicar a linha e sem sobrescrever atribuição existente.
  URL do segundo postback (Specific na oferta Katori, Conversion; o da landing
  não muda):
  `https://romulohub.cloud/creator-engine/api/afiliados/postback/mediascalers?gclid={sub1}&txid={transaction_id}&payout={payout_amount}&currency=USD&cta={sub2}&campaign={sub3}&key=TOKEN`
  — usar `{payout_amount}`, nunca `{payout}`. Reenvio da venda de 20/12/2026
  exige `data=2026-12-20T22:03:00Z`. A landing da Katori também encaminha ao
  receptor genérico; o mesmo `txid` não duplica. Atribuição automática nas
  vendas futuras depende do `script.js` gravar `sub3`, da rede ecoar `{sub3}`
  e da landing encaminhar `campaign`; o Google já envia `gad_campaignid`.
  Vínculo manual continua na tela de vendas da conta e na aba Vendas da oferta.
- **Rotas M2M sem Authelia na borda:** `/api/afiliados/ingestao`,
  `/api/afiliados/conversoes-offline/*` e `/api/afiliados/postback/*` têm router
  Traefik próprio em `docker-compose.prod.yml`
  (`creator-engine-afiliados-ingestao`, `creator-engine-afiliados-offline` e
  `creator-engine-afiliados-postback`, mesmo padrão de
  `creator-engine-publicacao`) — sem isso, Authelia intercepta a chamada antes
  de chegar no app e o token da aplicação nunca é avaliado. Qualquer endpoint
  M2M novo (chamado sem sessão de browser) precisa do mesmo tratamento.
- **SQL prod:** `prisma/sql/16-ciclo-teste-escala.sql` (idempotente, para banco existente).
- **Specs:** `openspec/specs/afiliados-ingestao`, `afiliados-fila-decisao`,
  `afiliados-regras-teste-escala` e correlatas. Change arquivada em
  `openspec/changes/archive/2026-09-05-afiliados-ciclo-teste-escala/`
  (decisões originais em `.scratch/afiliados-ciclo-oportunidade-escala/issues/`).

### Afiliados — Visão gerencial (change `afiliados-visao-gerencial`)

- **Navegação em 3 abas:** Painel | Ofertas | Configuração. Telas antigas (Radar, Catálogo,
  Fila, Não-reconciliados, ficha de campanha) continuam por URL. A lista de contas saiu de
  `/afiliados` para `/afiliados/configuracao`.
- **Painel · Hoje** (`src/lib/afiliados/painel.ts`): 5 seções — Saúde em chips, Placar USD
  (Ontem / 7d / Mês; 30d/90d só análise), Fila do dia + Rotina Diária, Ofertas Ativas
  (barra gasto÷comissão, checkouts, entrega, 7D, trava 24h), Radar retrátil. ROI confirmado ×
  projetado (projetado = APROVADA + PENDENTE × taxa de aprovação da plataforma, 90d, fallback
  `afiliados.taxaAprovacaoPadrao`); regras da Fila decidem só pelo confirmado. Totais em USD
  via PTAX. `nomeCurto` editável na ficha.
- **Oferta (UI)** = `OfertaDecisao` + `ProdutoAfiliado` + campanhas; fase derivada em
  `src/lib/afiliados/oferta-fase.ts` (nunca gravada). Lista em `src/lib/afiliados/ofertas.ts`.
- **Cápsula da oferta** (change `afiliados-oferta-capsula`): `ofertas/[id]/layout.tsx` monta cabeçalho,
  ações, números (oferta + campanha aberta, com a parte do gasto) e abas (`?aba=`); dados via
  `carregarCapsulaOferta` (`React.cache`, `oferta-capsula-loader.ts`). A campanha abre **dentro** da
  oferta em `/afiliados/ofertas/[id]/campanhas/[campanhaId]` (trilho + seletor entre campanhas);
  `[id]` = `OfertaDecisao` ou, sem Radar, o produto (`urls.ts:ofertaIdDoProduto`). URL errada →
  redirect para a canônica; `/afiliados/campanhas/[id]` só redireciona. Montar links com `urlCampanha()`.
- **Ciclo de status** (`src/lib/afiliados/pausa-produto.ts`): última campanha fora do ar pausa o
  produto (`pausaOrigem=AUTOMATICA`); reativar campanha reativa produto só se a pausa foi
  automática (manual → 422). `ProdutoStatusLog` registra tudo.
- **Regra `teste.semTracao`** (`regras/sem-tracao.ts`): 48h+, 2 dias sem impressão ou < 5 cliques.
- **SOPs com gatilho** (`src/lib/sops/`): `Sop.gatilho` (`fase:`, `regra:`, `evento:CAMPANHA_NOVA`,
  `rotina:`), `SopPasso.campoVinculado` (grava na oferta pela rota existente), descrição com
  `{{limiar:chave}}`. Execução na aba SOPs da ficha da oferta; recomendação, nunca bloqueio.
- **Limiares editáveis** em Configuração (`/api/afiliados/limiares`).
- **Saúde dos dados — "sem métrica há 2+ dias"** (change `afiliados-saude-sem-alteracao`): conta a
  atividade mais recente = maior entre o último `CampanhaSnapshot` e o dia (São Paulo) da última
  `IndiceCampanhaLinha.capturadaEm` (`painel.ts:atividadeMaisRecente`); índice conta só aqui, nunca
  nas regras. Botão **"Sem alteração"** por campanha (`POST /api/afiliados/campanhas/[id]/snapshots/sem-alteracao`,
  `snapshot.ts:registrarSemAlteracao`) grava o snapshot de hoje com o mesmo acumulado e
  gasto/impressões/cliques/conversões = 0; 409 se já há leitura do dia (nunca sobrescreve).
- **Saúde dos dados — Políticas Ads** (change `afiliados-politicas-ads-status-ativo`): o chip só
  lista campanha `TESTANDO`/`ESCALANDO` (`painel.ts:campanhaEntraPoliticasAds`). Entra com
  `adsPrimaryStatus` `LIMITED`/`NOT_ELIGIBLE` ou `approved_limited_count`/`disapproved_count` > 0.
  `PAUSADO`/`ENCERRADO` fica de fora mesmo com compliance limitado persistido. Recorte pelo status
  operacional do Creator Engine, não por `adsCampaignStatus`.
- **SQL prod (rodar no VPS antes do merge na `main`, nesta ordem):**
  `prisma/sql/20-afiliados-visao-gerencial.sql` (schema), `prisma/sql/21-sops-afiliados.sql`
  (reorganiza os 5 SOPs e cria 6–9 + rotinas em RASCUNHO; não toca SOP que já tem gatilho),
  `prisma/sql/23-sops-afiliados-boas-praticas.sql` (regrava o texto e a versão dos
  doze SOPs de afiliados; conserva gatilho, status e execuções) e
  `prisma/sql/25-sops-afiliados-operacao.sql` (banco que já rodou o 23 antigo:
  SOPs 3 e 6–12, versões 2.2.0 / 1.2.0; conserva gatilho, status e execuções) e
  `prisma/sql/26-afiliados-painel-hoje-adloop.sql` (schema snapshot Ads/PTAX/`nomeCurto` +
  expirar itens antigos de teto/faixa alta).
- **SQL prod (depois do deploy desta correção de moeda, antes do merge na `main`):**
  `prisma/sql/27-afiliados-moeda-gasto-conta.sql` (alinhar `Campanha.moeda` ao
  `currencyCode` da conta; expirar teto/faixa alta `ABERTO`/`ADIADO` de campanhas
  `TESTANDO` em conta BRL).
- **Specs:** `openspec/specs/afiliados-painel`, `afiliados-ciclo-status`, `afiliados-ofertas-unidade`, `sops-gatilho`. Change arquivada em `openspec/changes/archive/2026-12-11-afiliados-visao-gerencial/`.

---

## Deploy (VPS romulohub.cloud)

- **URL:** `https://romulohub.cloud/creator-engine/` (subpath via `basePath`, roteado pelo Traefik)
- **Deploy (padrão):** push na `main` → GitHub Actions (`.github/workflows/deploy.yml`) → imagens no GHCR → SSH atualiza `creator-engine-api`. **Não fazer deploy manual** no fluxo normal; ver `DEPLOY.md`.
- **Container da app:** `creator-engine-api` (Next.js)
- **Container de render:** `creator-engine-render` (`Dockerfile.render` — Remotion/Chromium + FFmpeg + ExifTool) permanece no repo e a imagem `-render` continua publicada, mas o serviço está fora do deploy de produção (profile `estudio`). Quando iniciado de forma explícita, consome a fila `JobRender` por polling; NÃO exposto pelo Traefik. Volume compartilhado `creator-engine-estudio-data` em `/data/estudio` (montado também na app para scan/upload). Limites de recurso no compose (evitar competir com api/hermes/postgres).
- **Banco:** container `postgres` (`pgvector/pgvector:pg17`), database `personal_db`, schema `creator_engine`
- **Reverse proxy:** Traefik (já existente) — gerencia URLs e TLS
- **Build:** feito no CI (imagens GHCR); runtime `npm start` (porta 3000 no container)
- **NextAuth atrás do Traefik:** `trustHost: true` em `src/lib/auth.ts` é **obrigatório** — sem ele o Auth.js lança `UntrustedHost` em produção (csrf/session 500, login quebrado). Já configurado.

```env
# Produção (host = nome do serviço docker "postgres")
DATABASE_URL="postgresql://romulo_db_user:SENHA@postgres:5432/personal_db?schema=creator_engine"
NEXTAUTH_URL="https://romulohub.cloud/creator-engine"
AUTH_SECRET="[gerar novo para produção]"
ENCRYPTION_KEY="[gerar novo para produção — diferente do desenvolvimento]"
AFILIADOS_POSTBACK_TOKEN="[gerar novo — distinto de INGEST e OFFLINE]"
```

---

## Referências

- **Documento de requisitos v2.0:** `CreatorEngine-Requisitos-v2.docx` (em Documents/Claude)
- **Documento de requisitos v1.0 (original):** `PersonaForge-Requisitos.docx` (em Documents/Claude)
- **Planilha de roteiros:** `veesemfiltro-roteiros-519posts.xlsx` (em Documents/Claude)
- **Vault Obsidian original:** `C:\Users\romul\Documents\PersonaForge\vault\PersonaForge`
