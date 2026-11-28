## 1. Worker fora do deploy

- [x] 1.1 Em `docker-compose.prod.yml`, colocar `creator-engine-render` no profile `estudio`, sem apagar o serviço, o volume `estudio-data` nem os limites já aplicados
- [x] 1.2 Em `.github/workflows/deploy.yml`, tirar `creator-engine-render` de `services` e manter a imagem `-render` no array `images`

## 2. Menu

- [x] 2.1 Remover `{ href: "/estudio", label: "Estúdio de Vídeo" }` de `CE_NAV` em `src/components/layout/sidebar.tsx` e o import `Clapperboard` se ficar sem uso
- [x] 2.2 Não deixar item desabilitado, cinza ou sem `href` no lugar

## 3. Preservar o módulo e registrar o estado

- [x] 3.1 Confirmar que `remotion/src/worker`, `src/app/(dashboard)/estudio`, `src/app/api/estudio`, `src/lib/estudio`, `Dockerfile.render` e o modelo `JobRender` no Prisma continuam no tree
- [x] 3.2 Em `CLAUDE.md`, marcar o estúdio como fora da sidebar e fora do deploy de produção, com o código mantido; não reescrever a seção técnica da esteira

## 4. Verificação

- [x] 4.1 Busca no repo: a sidebar não referencia `/estudio`; o workflow não lista `creator-engine-render` em `services`; o serviço no compose tem profile `estudio`
- [x] 4.2 Abrir a navegação da app e confirmar que "Estúdio de Vídeo" não aparece, nem desabilitado
