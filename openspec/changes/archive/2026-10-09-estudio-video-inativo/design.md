## Context

O estúdio de vídeo renderiza pelo container `creator-engine-render` (Remotion 4.0.486, Chromium headless, FFmpeg). O `CMD` é `npm run worker`, então o PID 1 é o npm. O compose aplica 1,5 CPU e 2 GB (`NanoCpus` / `Memory` confirmados no `docker inspect`), com `/dev/shm` no padrão de 64 MB e sem `init`. O container ficou de 3 a 9 de outubro de 2026 sem restart e sem OOM (`RestartCount: 0`, `OOMKilled: false`). Nesse formato o Chromium deixa filhos `<defunct>` e segura CPU; o host cortou a VPS para 30%.

O container foi parado com `docker stop` (`unless-stopped`, então um reboot do daemon não o sobe). O workflow de deploy passa `services: "creator-engine-api creator-engine-render"`. O próximo push na `main` recria o worker em execução se essa lista não mudar.

A funcionalidade não está em uso. O código (worker, tela, API, schema, Dockerfile) deve continuar no repositório.

## Goals / Non-Goals

**Goals:**

- Produção não executa o worker. Deploy e `docker compose up` sem profile não o iniciam.
- A sidebar não mostra "Estúdio de Vídeo", nem como item desabilitado.
- Worker, rotas, tela, schema e imagem continuam no repo, prontos para uma change de reativação.

**Non-Goals:**

- Apagar `remotion/`, `src/app/(dashboard)/estudio/`, `src/app/api/estudio/`, `src/lib/estudio/`, modelos Prisma ou `Dockerfile.render`.
- Endurecer o Chromium nesta change (init, `shm_size`, `concurrency: 1`, timeout, reaper de job `RENDERIZANDO`).
- Bloquear a URL `/estudio` ou as APIs. Sem o worker, a tela não cria processo de Chrome no host. A imagem da app não traz FFmpeg nem Chromium; o `ffprobe` do scan falha na hora e cai no fallback.
- Limpar jobs, volume `creator-engine-estudio-data` ou o teto de 30% no painel do provedor.

## Decisions

### 1. Dois travamentos para o worker não subir

O serviço `creator-engine-render` ganha `profiles: ["estudio"]` e sai da lista `services` do deploy.

As duas peças cobrem jeitos diferentes de subir a stack. No Compose v2, profile de fora fica de fora do `up` implícito. Serviço nomeado na linha de comando sobe mesmo com profile — por isso o workflow não pode continuar passando o nome. A imagem `-render` segue no array `images`: o CI publica o artefato e a VPS não o executa.

Alternativa recusada: comentar o serviço no compose. Esconde o contrato e dificulta a reativação. Alternativa recusada: `deploy.replicas: 0`. Depende de modo swarm e some no meio dos limites de CPU que já estão no bloco `deploy`.

### 2. O menu perde o item; a rota fica no bundle

`CE_NAV` em `sidebar.tsx` deixa de ter `/estudio`. O ícone `Clapperboard` sai do import se ficar sem uso. Não há estado `disabled`, `aria-disabled` nem linha cinza.

A página e as APIs permanecem. Reativar a navegação é devolver uma entrada no array. Uma flag `ESTUDIO_ENABLED` foi recusada: o risco está no processo do worker, não na rota Next, e a flag seria outro interruptor para esquecer.

### 3. Reativação futura não é "tirar o profile"

Antes de voltar a listar o serviço no deploy, uma change própria trata o que o inspect mostrou: `init: true` (reaper e SIGTERM no grupo), `shm_size` acima de 64 MB, `concurrency: 1` no `renderMedia`, timeout, e job preso em `RENDERIZANDO` no boot. Subir o container atual reproduz o incidente.

### 4. Documentação de navegação

`CLAUDE.md` descreve "Estúdio de Vídeo /estudio IMPLEMENTADO" na sidebar. Essa linha passa a dizer que o módulo está no código e fora do menu e do deploy, para a próxima sessão não recolocar o item.

## Risks / Trade-offs

- [Rollback do deploy recoloca o serviço em `services` e sobe o Chrome de novo] → Rollback seguro desta change é só da sidebar. Reverter o compose/workflow reintroduz o incidente. O container parado é o estado desejado até a change de reativação.
- [`docker start creator-engine-render` ou `compose --profile estudio up` liga o worker antigo] → O profile é opt-in de propósito. A change não remove a imagem nem o container já criado; documenta que start manual é a reativação e, hoje, é insegura.
- [URL direta `/estudio` ainda enfileira `JobRender`] → Sem worker, o job fica em `FILA` e não vira processo. Na reativação, a fila acumulada seria processada na hora. Antes de religar, esvaziar ou marcar esses jobs como `ERRO`.
- [CI continua buildando a imagem de render] → Minutos de pipeline sem processo na VPS. Mantido para o reuse não depender de reconstruir o Dockerfile do zero.
- [Teto de 30% do host continua depois do stop] → Fora do alcance desta change. O provedor é quem solta o limite.

## Migration Plan

1. Garantir na VPS que `creator-engine-render` segue `exited` até o deploy desta change. Não dar `docker start`.
2. Merge na `main`. O deploy sobe só `creator-engine-api` e não nomeia o render.
3. Conferir `docker ps -a --filter name=creator-engine-render`: status `exited`, `RestartCount` sem ciclo novo.
4. Abrir a app e confirmar que a sidebar não tem "Estúdio de Vídeo".

Rollback da sidebar: restaurar o item. Rollback do worker: não restaurar `services` nem remover o profile enquanto o endurecimento do Chromium não existir.

## Open Questions

Nenhuma. A URL direta permanecer acessível é decisão, não pendência.
