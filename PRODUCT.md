# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Uma pessoa só: Rômulo, operador do próprio negócio. Usa o Creator Engine no próprio computador e na VPS, no ritmo da operação. Não há equipe, parceiro ou assistente na tela, e o produto não está sendo preparado para outros usuários.

## Product Purpose

Sistema operacional da operação de afiliados. O centro é o ciclo de teste e escala: gasto, venda e comissão precisam estar certos para que o operador saiba o que está no ar.

Personas, roteiros, calendário e contas existem para sustentar essa operação, não como um produto ao lado.

Sucesso é o registro fiel: vendas, gasto e roteiros batem com a realidade. A decisão de escalar, pausar ou publicar continua com o operador, fora da tela.

## Positioning

O livro-razão da operação mora num schema Postgres (`creator_engine`) que a aplicação e o hermes-agent leem e gravam na mesma base. O ROI que importa é a comissão confirmada da venda, não a receita reportada pelo anúncio. O ROI projetado existe só como leitura. Uma ferramenta vizinha que mostre o painel do Ads, ou um gerenciador de personas sem esse livro, não conta a mesma história.

## Operating Context

Operação de uma pessoa, em português, no navegador, em `https://romulohub.cloud/creator-engine/` (subpath `/creator-engine`).

O dia gira em torno de afiliados: retorno do período, ofertas em teste ou escala, ofertas novas, rotinas e saúde dos dados. Personas, calendário e roteiros alimentam o conteúdo que sustenta as ofertas. Ingestão de Google Ads, reconciliação e postback de venda entram no mesmo registro.

A decisão não acontece na tela. A tela guarda o fato e pode recomendar; o operador julga fora dela.

## Capabilities and Constraints

Confirmado no produto:

- Afiliados no centro: ingestão de campanha, reconciliação, ROI confirmado e projetado, fases de oferta, limiares, fila de recomendação, conversão offline.
- A fila recomenda. Não decide, não bloqueia e não usa o ROI projetado.
- Personas, posts, calendário, financeiro, discovery, ferramentas, templates, SOPs, prompts, curadoria de DMs e analytics existem para sustentar a operação.
- Credenciais no banco com AES-256-GCM. Revelar exige a senha da conta.
- Um database (`personal_db`), schema `creator_engine` para o negócio. O schema `public` e o hermes-agent ficam como estão.
- Auth na borda com Authelia. A aplicação não é um produto multi-usuário.
- Estúdio de vídeo permanece no repositório e fora da sidebar e do deploy de produção.

Em aberto, de propósito: nada além do que está acima. Trabalho futuro não transforma a tela no lugar onde a decisão é tomada.

## Brand Commitments

O nome é Creator Engine. A interface fala português com o operador, em linguagem de operação (oferta, campanha, ROI confirmado, roteiro), não em linguagem de marketing para terceiros.

## Evidence on Hand

- Aplicação em produção no subpath da VPS e o código deste repositório, incluindo `openspec/specs/` de afiliados, personas e SOPs.
- Persona de exemplo `veesemfiltro` no seed, com roteiros importados da planilha de operação.
- Não há depoimentos, casos públicos, preço ou licença. Trabalho futuro não inventa isso.

## Product Principles

1. Afiliados são o centro. Personas e conteúdo existem para sustentar essa operação.
2. O registro manda. Venda confirmada, gasto e roteiro têm que bater com a realidade. ROI projetado não decide.
3. A decisão é do operador, fora da tela. O sistema mostra o fato e pode recomendar. Não escolhe no lugar dele.
4. Uma pessoa só. Sem papéis de equipe e sem voz de produto para um público externo.
5. Um banco, uma operação. O que a tela mostra é o que a ingestão e o agente gravam.
