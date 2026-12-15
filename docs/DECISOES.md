# Registro de decisões técnicas (ADR)

**ADR‑001 — Monorepo npm workspaces.** `packages/shared` contém regras e dados usados pelo cliente e pelo servidor, evitando divergência.

**ADR‑002 — Colyseus 0.16 em vez de 0.18.** 0.16 é a versão estável mais difundida, com `@colyseus/schema` 3 e SDK `colyseus.js` 0.16 compatíveis. Atualização futura é localizada em `apps/server/src/rooms` e `apps/client/src/game/net`.

**ADR‑003 — Cliente não fala com o Supabase.** O cliente conversa só com o servidor de jogo (REST + WebSocket). O servidor usa a service role. Assim nenhuma chave de banco fica no frontend e toda regra é validada num lugar só. RLS continua ativo como segunda barreira.

**ADR‑004 — Movimento predito no cliente, validado no servidor.** Física completa no servidor causaria atraso perceptível em 4G para crianças. O servidor aplica limites de velocidade por modo, limites de mapa e regiões bloqueadas e corrige o cliente se necessário. Tudo que tem valor (dinheiro, itens, missões, XP) é exclusivamente servidor.

**ADR‑005 — Adaptador de persistência.** Interface `Store` com `SupabaseStore` (produção) e `FileStore` (desenvolvimento/testes automatizados, grava JSON em disco). Os dois são persistência real — nada é simulado em memória.

**ADR‑006 — Login por usuário/senha sem e‑mail.** No Supabase o e‑mail é técnico (`<usuario>@players.gbj.invalid`) e criado pelo admin. No `FileStore` a senha é guardada com scrypt + salt.

**ADR‑007 — Arte procedural no MVP.** Personagens, veículos, prédios e marcos são gerados em código com Three.js (malhas próprias, sem dependência de assets externos). O carregador aceita GLB para substituir peças por modelos finais sem mudar a lógica (ver `07-RECURSOS-GRAFICOS.md`).

**ADR‑008 — Respostas de enigmas apenas no servidor.** `apps/server/src/services/puzzleAnswers.ts` não é empacotado no cliente.

**ADR‑009 — Identidade original.** Nenhum logotipo, fonte ou nome de GTA/Rockstar; nenhum escudo de clube ou patrocinador real nas roupas.
