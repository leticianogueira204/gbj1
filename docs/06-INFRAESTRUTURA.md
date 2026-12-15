# GBJ I — Requisitos de infraestrutura

## Serviços

| Serviço | Uso | Plano sugerido | Custo estimado |
|---|---|---|---|
| **Vercel** | Frontend PWA (estático + CDN) | Hobby | Grátis |
| **Servidor Node.js** (Fly.io, Railway ou Render) | Colyseus + API (WebSocket persistente) | 1 vCPU compartilhada, 512 MB–1 GB RAM, região São Paulo (`gru`) | US$ 5–7/mês |
| **Supabase** | Postgres + Auth | Free (500 MB) é suficiente; Pro (US$ 25) só se precisar backup diário | Grátis |
| Domínio (opcional) | `gbj-i.com.br` ou similar | — | ~R$ 40/ano |

Vercel **não** mantém WebSockets de longa duração; por isso o servidor multiplayer é separado.

## Variáveis de ambiente

Servidor (`apps/server/.env`, nunca versionado):

```
PORT=2567
NODE_ENV=production
STORE=supabase                 # ou "file" para desenvolvimento local
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...  # SOMENTE no servidor
SUPABASE_ANON_KEY=...          # usado pelo servidor para signInWithPassword
JWT_SECRET=...                 # assina tokens de sessão do jogo (modo file)
CORS_ORIGIN=https://gbj-i.vercel.app
ADMIN_BOOTSTRAP_USER=admin
```

Cliente (`apps/client/.env`):

```
VITE_GAME_SERVER_URL=https://gbj-i-server.fly.dev
```

Nenhuma chave de banco no cliente.

## Requisitos dos dispositivos

* Android 10+ com Chrome 110+; iOS/iPadOS 16.4+ com Safari; desktop Chrome/Edge/Firefox/Safari recentes.
* WebGL2 obrigatório; 3 GB RAM recomendado.
* Conexão 4G ou Wi‑Fi; consumo estimado ~20–40 KB/s por jogador em multiplayer.

## Ambiente de desenvolvimento

* Node.js 20+ (testado em 22), npm 10.
* `npm install` na raiz; `npm run dev` sobe cliente (5173) e servidor (2567) com `STORE=file`.
