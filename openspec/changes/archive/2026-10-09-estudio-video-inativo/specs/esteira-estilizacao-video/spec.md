## MODIFIED Requirements

### Requirement: Processamento assíncrono do render pelo worker
O repositório SHALL manter o worker dedicado que processa jobs de forma assíncrona, sem bloquear a aplicação, transicionando o status de forma observável. Enquanto a esteira estiver inativa, o deploy de produção MUST NOT iniciar esse worker, e um `docker compose up` sem o profile `estudio` e sem nomear o serviço MUST NOT subi-lo. Nesse estado o host MUST NOT executar Chromium nem FFmpeg do estúdio.

#### Scenario: Ciclo de vida do job até pronto
- **WHEN** o worker é iniciado de forma explícita e captura um `JobRender` em `FILA`
- **THEN** o status transiciona para `RENDERIZANDO`, depois pós-processamento, e ao final para `PRONTO` com `outputPath` preenchido

#### Scenario: Falha de render marca erro sem travar a fila
- **WHEN** o render de um job falha com o worker em execução
- **THEN** o job recebe status `ERRO` com a mensagem da falha e o worker segue processando os próximos jobs

#### Scenario: Sem processamento concorrente do mesmo job
- **WHEN** há mais de um worker ou tentativa concorrente
- **THEN** cada `JobRender` é processado por no máximo um worker por vez (lock/skip locked)

#### Scenario: Deploy de produção deixa o worker parado
- **WHEN** o workflow de deploy da `main` conclui
- **THEN** o container `creator-engine-render` não é iniciado e permanece exited

#### Scenario: Compose sem profile não sobe o render
- **WHEN** a stack de produção sobe sem o profile `estudio` e sem o serviço `creator-engine-render` na linha de comando
- **THEN** o worker de render não entra em execução

## ADDED Requirements

### Requirement: Estúdio fora da navegação principal
A navegação principal MUST NOT listar o Estúdio de Vídeo. A ausência MUST valer para link ativo e para item desabilitado, cinza ou sem destino.

#### Scenario: Sidebar sem entrada do estúdio
- **WHEN** o usuário autenticado vê a sidebar
- **THEN** não existe item "Estúdio de Vídeo" nem placeholder desabilitado apontando para `/estudio`

### Requirement: Módulo de estúdio preservado no repositório
O repositório SHALL conservar o worker, a tela, as rotas de API, a biblioteca da esteira, o schema dos jobs e o Dockerfile do render. Esta inativação MUST NOT remover esses artefatos.

#### Scenario: Fontes do estúdio continuam presentes
- **WHEN** a change é aplicada
- **THEN** permanecem `remotion/src/worker`, `src/app/(dashboard)/estudio`, `src/app/api/estudio`, `src/lib/estudio` e `Dockerfile.render`

#### Scenario: Fila de render continua modelada
- **WHEN** o schema Prisma é lido
- **THEN** o modelo `JobRender` e os modelos de fonte, roteiro e template de vídeo da esteira continuam definidos
