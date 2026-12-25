## 1. Recorte do chip Políticas Ads

- [x] 1.1 Em `src/lib/afiliados/painel.ts`, extrair `campanhaEntraPoliticasAds({ status, adsPrimaryStatus, adsAdCompliance })`: verdadeiro só se `status` for `TESTANDO` ou `ESCALANDO` e (`adsPrimaryStatus` `LIMITED`/`NOT_ELIGIBLE` ou `approved_limited_count` > 0 ou `disapproved_count` > 0)
- [x] 1.2 No loader, montar `saude.politicas` com esse predicado; o detalhe da UI permanece igual
- [x] 1.3 Testes Vitest em `painel.test.ts`: `PAUSADO` + `approved_limited_count = 1` fica de fora; `ENCERRADO` + `disapproved_count = 1` fica de fora; `TESTANDO` + limited entra; `ESCALANDO` + `LIMITED` entra; voltar a `TESTANDO` com limited reacende

## 2. Verificação

- [x] 2.1 `npm test` no recorte de `painel.test.ts` e `npx tsc --noEmit`
- [ ] 2.2 Conferir no Painel de produção, depois do deploy: chip Políticas Ads deixa de listar `Hume Care GLP1-MediaScalers-US-122026`; campanha `TESTANDO` limitada continua no detalhe
- [x] 2.3 Atualizar o `CLAUDE.md` (Saúde dos dados) com o recorte `TESTANDO`/`ESCALANDO` do chip Políticas Ads
