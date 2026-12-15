## 1. API

- [x] 1.1 `DELETE` em `src/app/api/afiliados/campanhas/[id]/indices/[indiceId]/route.ts`: sessão, `findFirst` por `id` + `campanhaId`, 404 se não achar, 422 se `tipo` não for `PALAVRA_CHAVE`, `db.indiceCampanha.delete` (linhas caem no cascade). Sem cliente Google Ads
- [x] 1.2 Em `src/lib/afiliados/indices-api.test.ts`, cobrir: palavra-chave some (delete chamado), segundo delete 404, `DISPOSITIVO`/`LOCAL`/`PUBLICO` 422 sem delete, índice de outra campanha 404, sem sessão 401

## 2. Ficha

- [x] 2.1 Em `CampanhaIndicesPanel`, ação Excluir só no bloco Palavras-chave (tabela e cartões), ao lado de Registrar. `confirm` nomeia texto e correspondência e avisa que as linhas saem junto. Cancelar não chama a API
- [x] 2.2 Confirmar chama o `DELETE` e recarrega a lista. Erro da API aparece no painel. Dispositivo, local e público seguem sem a ação

## 3. Glossário

- [x] 3.1 Em `CONTEXT.md`, na entrada Palavra-chave (índice de campanha), registrar que excluir a identidade apaga as linhas e libera a chave natural, e que isso é distinto da linha com status `EXCLUIDO`

## 4. Verificação

- [x] 4.1 Rodar `src/lib/afiliados/indices-api.test.ts`
- [x] 4.2 Na ficha da campanha, excluir uma palavra-chave de teste, cancelar uma vez (a linha permanece) e confirmar outra (some da lista); dispositivo continua sem Excluir
