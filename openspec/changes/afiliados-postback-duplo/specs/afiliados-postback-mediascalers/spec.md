## MODIFIED Requirements

### Requirement: Receptor GET do postback MediaScalers
O sistema SHALL expor `GET /api/afiliados/postback/mediascalers` para o segundo postback de parceiro da MediaScalers/Everflow. A rota SHALL aceitar os query params `gclid`, `txid`, `payout`, `currency`, `cta`, `campaign`, `data` e `key`. O postback da landing `smartkitchenlab.shop` SHALL continuar dono do upload ao Ads e SHALL também encaminhar a venda ao receptor genérico do Creator Engine. O receptor `/mediascalers` permanece como fallback; a idempotência por `(MEDIASCALERS, txid)` SHALL impedir venda duplicada quando a landing e a Everflow enviarem o mesmo `txid`.

#### Scenario: Postback válido grava a venda
- **WHEN** a Everflow chama a rota com `key` válida, `txid` preenchido e `payout` numérico positivo
- **THEN** o sistema persiste uma `VendaAfiliado` e responde 200

#### Scenario: Health da rota sem token
- **WHEN** a chamada não traz `key` ou a `key` não confere
- **THEN** o sistema responde 403 e não grava venda

#### Scenario: Landing e Everflow com o mesmo txid
- **WHEN** a landing da Katori encaminha o `txid` real e a Everflow também dispara `/mediascalers` com o mesmo `txid`
- **THEN** existe uma única `VendaAfiliado` e ambas as chamadas respondem 200
