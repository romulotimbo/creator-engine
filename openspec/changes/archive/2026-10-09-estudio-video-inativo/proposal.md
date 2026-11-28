## Why

O worker de render (`creator-engine-render`) ficou seis dias no ar na VPS, com Chromium e FFmpeg como filhos de um `npm` em PID 1 e `/dev/shm` de 64 MB. Processos zumbi e CPU sustentada acionaram o limite de 30% do host e tornaram as aplicações inviáveis. O estúdio não está em uso e não volta tão cedo. O container já foi parado à mão; o próximo deploy na `main` o sobe de novo, porque o workflow lista esse serviço.

## What Changes

- O deploy de produção deixa de iniciar `creator-engine-render`. O container permanece parado e um `docker compose up` comum não o religa.
- A sidebar deixa de listar "Estúdio de Vídeo". O item sai do menu; não fica entrada desabilitada, cinza ou sem link.
- O código permanece no repositório para reuso: worker Remotion, rotas `/api/estudio/*`, tela `/estudio`, schema `JobRender`, `Dockerfile.render` e o build da imagem no CI.
- **Fora desta change:** endurecer Chromium (init, shm, concorrência, timeout). Isso só entra numa reativação futura, antes de o worker voltar a subir.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `esteira-estilizacao-video`: Em produção o worker dedicado não roda. A navegação principal não oferece o estúdio. Ingestão, fila, pós-processamento e a tela continuam no código, sem serem agendados no host.

## Impact

- **Deploy:** `.github/workflows/deploy.yml` — `creator-engine-render` sai da lista `services`. A imagem `-render` continua sendo construída e publicada, para a reativação não partir do zero.
- **Compose:** `docker-compose.prod.yml` — o serviço `creator-engine-render` ganha profile e não entra no `up` padrão. Volume `estudio-data` e o código do worker ficam definidos.
- **UI:** `src/components/layout/sidebar.tsx` — remoção do item e do ícone que só ele usa. A rota `/estudio` e as APIs continuam no bundle da app; sem o worker, enfileirar um job não cria processo de Chrome na VPS.
- **Preservado:** `remotion/`, `src/app/(dashboard)/estudio/`, `src/app/api/estudio/`, `src/lib/estudio/`, `Dockerfile.render`, modelos Prisma da esteira.
- **Operação:** o container já está `exited` na VPS. Esta change impede que o deploy seguinte o recrie em execução. Não há migração de dados nem exclusão de `JobRender`.
