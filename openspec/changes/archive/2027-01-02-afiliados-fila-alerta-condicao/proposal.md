## Why

Na Fila de Decisão do Dia, o item da Melara (`Melara-smartadv-jp-dec-2026-LP1`) pede o SOP 9 — pausar porque o teto estourou **sem venda**. A campanha já tem duas vendas aprovadas (US$ 108) e ROI +37,7%. Dispensar grava `DISPENSADO`, o Painel reavalia na leitura e recria o mesmo alerta. Concluir o SOP 9 também não tira o item. O alerta precisa existir só enquanto a condição daquela verificação for verdadeira, e as ações da fila precisam calar o episódio sem ressuscitá-lo no refresh.

## What Changes

- `teste.tetoComissao` (SOP 9 em teste) passa a exigir gasto ≥ 100% da comissão **e** nenhuma `VendaAfiliado` `APROVADA` ou `PENDENTE` na campanha. `checkoutsCount` nulo não conta como “sem venda”. Com venda no ledger, o item aberto dessa regra expira.
- Item `ABERTO` ou `ADIADO` cuja condição ficou falsa SHALL expirar na próxima avaliação. A regra deixa de só criar item.
- **Dispensar** fecha o episódio: o alerta não volta enquanto a condição continuar verdadeira. Só reaparece se a condição cair e **voltar**.
- **Adiar** tem o mesmo efeito de concluir o SOP pedido daquele item, **sem** gravar `ExecucaoSop`. O silêncio vale até a próxima leitura de gasto ou venda da campanha. O relógio de 48h deixa de valer para item de campanha.
- Concluir o SOP recomendado do item de campanha suprime o alerta até a próxima leitura de gasto ou venda. Execução em andamento não suprime. A execução SHALL gravar `campanhaId` quando o alvo for campanha.
- Leitura de gasto ou venda é escrita de snapshot (ingestão, manual, “Sem alteração”) ou de venda (postback, lançamento, vínculo). Abrir o Painel, a fila ou a ficha **não** é leitura. `AjusteCampanha` também não.
- A folga de 24h de `teste.semTracao` depois de item resolvido ou ajuste é substituída por esse contrato: SOP ou Adiar calam até a próxima leitura; Dispensar segura o episódio até a condição cair e voltar.
- **BREAKING** (comportamento operacional): Adiar em item de campanha deixa de durar 48h. Itens `ADIADO` já gravados com `adiadoAte` futuro ficam ocultos até a próxima leitura de gasto ou venda daquela campanha.
- Fora desta change: item `radar.curvaAscendente` (sem leitura de gasto/venda de campanha) conserva o Adiar de 48h; duplicata por corrida de `teste.semTracao`; reescrever `teste.alertaFaixaAlta`; criar item novo para “vendeu, ROI folgado, ainda sem volume de escala”.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `afiliados-fila-decisao`: Adiar de campanha suprime até a próxima leitura, sem registro de SOP; Dispensar segura o episódio até a condição cair e voltar; condição falsa expira item aberto; carga do Painel não conta como leitura.
- `afiliados-regras-teste-escala`: teto de teste só dispara sem venda na campanha; avaliação expira item cuja condição caiu.
- `afiliados-ciclo-status`: `teste.semTracao` deixa a folga de 24h e obedece à supressão da fila.
- `sops-gatilho`: concluir o SOP recomendado de um item de campanha suprime esse alerta até a próxima leitura; a execução grava `campanhaId` do alvo.
- `afiliados-painel`: a Fila de Decisão do Dia não recria item dispensado nem trata o refresh como leitura nova; item cuja condição já é falsa some da fila do dia.

## Impact

- **Regras e fila:** `src/lib/afiliados/regras/teste.ts`, `sem-tracao.ts`, `fila.ts`, `PATCH /api/afiliados/fila/[id]`, `carregarPainel`.
- **SOP:** `POST /api/sops/[id]/executar` e a ficha/aba SOPs, para gravar `campanhaId` e aplicar a supressão ao concluir.
- **Leituras:** ingestão de snapshot, snapshot manual, “Sem alteração”, postback, venda manual e vínculo de campanha passam a ser o relógio da supressão.
- **Dados:** SQL de produção para o cursor de leitura em `ItemFila` (e o que mais o design exigir); no deploy, reavaliar campanhas `TESTANDO` para expirar teto com venda (Melara inclusive).
- **Produção observada em 01/01/2027:** item aberto `teste.tetoComissao` da Melara após quatro dispensas no mesmo minuto; SOP 9 concluído às 13:39 com `campanhaId` nulo e o item ainda `ABERTO`.
