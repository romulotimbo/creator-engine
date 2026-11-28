## Why

Análises de compliance em ofertas costumam ser textos longos; o textarea de duas linhas no modal de edição do Radar dificulta leitura e edição. Ao mesmo tempo, ofertas descobertas via FlowSpy não têm valor explícito em `discoverySource`, forçando o uso de “Outro” e prejudicando filtros e agregações futuras.

## What Changes

- Aumentar a área editável de **Observações / Análise de Compliance** no formulário de oferta (cadastro/edição no Radar).
- Adicionar controle **“Expandir”** (ou equivalente) que abre um modal quase em tela cheia para edição do mesmo campo (`OfertaDecisao.observacoes`), mantendo o texto sincronizado com o rascunho do formulário até o operador salvar a oferta.
- Incluir **`flowspy`** como valor permitido e opção rotulada **FlowSpy** em Origem da Descoberta (Zod, labels, select do formulário, filtro/coluna do Radar).
- Atualizar testes de validação de `discoverySourceEnum`.

## Capabilities

### New Capabilities

_(nenhuma — comportamento novo entra como delta em specs existentes)_

### Modified Capabilities

- `offer-discovery-source`: ampliar enum/valores permitidos e usos no Radar com `flowspy`.
- `afiliados-radar-decisao`: requisito de UX para o campo de observações/compliance no formulário de oferta (área maior + modal expandido).

## Impact

- **UI:** `src/components/afiliados/modal-oferta-form.tsx`; possível reuso/extensão de `src/components/afiliados/observacoes-editor-modal.tsx`.
- **Validação:** `src/lib/afiliados.ts` (`discoverySourceEnum`, `DISCOVERY_SOURCE_LABELS`); `src/lib/afiliados.test.ts`.
- **API:** sem mudança de contrato além de aceitar `discoverySource = "flowspy"` em create/update de oferta.
- **Banco:** sem migration (`discoverySource` já é `String?`).
- **Specs OpenSpec:** deltas em `offer-discovery-source` e `afiliados-radar-decisao`.