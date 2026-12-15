## ADDED Requirements

### Requirement: Excluir palavra-chave na ficha
A ficha em `/afiliados/campanhas/[id]` SHALL oferecer, no bloco Palavras-chave dos índices do experimento, a ação de excluir cada palavra-chave, na tabela e nos cartões. A ação SHALL pedir confirmação que nomeia o texto e a correspondência e avisa que as linhas daquela palavra-chave saem junto. Cancelar a confirmação SHALL NOT chamar a API. Confirmar SHALL apagar a identidade e a ficha SHALL deixar de listá-la. A ficha SHALL NOT oferecer a mesma ação em dispositivo, local ou público. A ficha SHALL continuar deixando explícito que lance e status são registro no Creator Engine e não escrevem no Google Ads.

#### Scenario: Operador confirma a exclusão
- **WHEN** o operador confirma excluir a palavra-chave `keto gummies` / `EXATA`
- **THEN** a ficha deixa de listar essa palavra-chave e o restante dos índices da campanha permanece

#### Scenario: Operador cancela
- **WHEN** o operador abre a confirmação de excluir `keto gummies` / `EXATA` e cancela
- **THEN** a ficha continua listando essa palavra-chave e nenhuma linha é removida

#### Scenario: Dispositivo não ganha excluir
- **WHEN** o operador olha o bloco Dispositivos
- **THEN** não há ação de excluir o dispositivo
