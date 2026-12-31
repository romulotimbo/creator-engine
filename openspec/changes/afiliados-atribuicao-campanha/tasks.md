## 1. Receptor e vínculo no Creator Engine

- [x] 1.1 Receptor genérico: reenvio do mesmo `(plataformaAfil, txid)` continua 200 sem segunda venda; se `campanhaId` estiver nulo e `campaign` casar campanha do mesmo produto, atribuir, recalcular rollups e reavaliar regras; se já houver campanha, não sobrescrever
- [x] 1.2 Receptor `/mediascalers`: a mesma atribuição tardia, casando `googleAdsCampaignId` de campanha da conta Katori
- [x] 1.3 `PUT /api/vendas-afiliados/[id]`: recusar `campanhaId` de outro produto (422); campanha do mesmo produto grava, recalcula rollup e reavalia regras
- [x] 1.4 Testes: duplicata sem `campaign`; duplicata com `campaign` atribui órfã; duplicata não troca campanha já vinculada; PUT cruzando Melara→Katori recusa

## 2. Aba Vendas da oferta

- [x] 2.1 Em `/afiliados/ofertas/[id]?aba=vendas`, linha sem `campanhaId` mostra seletor só com campanhas daquela oferta; linha já atribuída mostra o nome da campanha
- [x] 2.2 Confirmar o seletor chama o `PUT` existente, atualiza o selo e recarrega os números da cápsula (e da campanha, se estiver aberta)
- [x] 2.3 Tela `/afiliados/[slug]/vendas` continua permitindo o vínculo

## 3. Contrato da landing

- [x] 3.1 Atualizar `docs/postback-duplo-landing.md` e `CLAUDE.md`: `script.js` grava `sub3` a partir de `gad_campaignid`/`campaignid`; URL de postback da rede ecoa `{sub3}`; `*-postback` persiste e encaminha `campaign`; smoke inclui encaminhamento com `campaign`
- [x] 3.2 Atualizar `docs/landing-ce-forward.py` para persistir `campaign` no pending e reenviá-lo no retry

## 4. Ajustar LPs e postbacks na VPS

- [x] 4.1 Inventariar cada LP no ar: se o `script.js` grava `sub3`, se o `app.py` lê `campaign`/`sub3`, se o SQLite persiste o valor, e qual URL de postback está cadastrada na rede
- [x] 4.2 Em cada LP com `*-postback`: script grava `sub3` quando faltar; `app.py` lê `campaign` ou `sub3`, persiste no SQLite e passa a `_ce_forward`; retry de `ce_pending` reenvia `campaign`
- [ ] 4.3 Atualizar a URL de postback em cada rede para ecoar o campaign id (`{sub3}` ou macro equivalente), sem mudar a URL da landing
- [ ] 4.4 Smoke por LP: payout 0 não grava; clique/encaminhamento com campaign id chega ao CE em `campaign`; falha do CE não muda o 200 da rede

## 5. Conferência

- [x] 5.1 `npm test` e `npx tsc --noEmit`
- [ ] 5.2 Na aba Vendas da Melara, vincular as duas linhas de US$ 54 à `Melara-smartadv-jp-dec-2026-LP1`; a campanha passa a mostrar comissão US$ 108 e o selo “sem campanha” some
- [ ] 5.3 Painel: chip “Vendas sem campanha” zera depois do vínculo; lista/cápsula da oferta continuam com comissão US$ 108
