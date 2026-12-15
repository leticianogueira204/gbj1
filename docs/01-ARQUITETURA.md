# GBJ I — Arquitetura

## 1. Visão geral

```
 ┌──────────────────────────────┐        HTTPS (REST)         ┌─────────────────────────────┐
 │  Cliente PWA (Vercel)        │ ──────────────────────────▶ │ Servidor de jogo Node.js     │
 │  React + TS + Three.js (R3F) │                             │ Express + Colyseus 0.16      │
 │  Rapier (física local)       │ ◀────── WebSocket ────────▶ │  • Auth (login usuário/senha)│
 │  Zustand (estado)            │   salas privadas Colyseus   │  • WorldRoom autoritativa    │
 └──────────────────────────────┘                             │  • Economia / missões / save │
              ▲  nenhuma chave de banco no cliente            └──────────────┬──────────────┘
              │                                                              │ service role (só no servidor)
              │                                               ┌──────────────▼──────────────┐
              └── assets estáticos (CDN Vercel)               │ Supabase                     │
                                                              │ Postgres + Auth + RLS        │
                                                              └─────────────────────────────┘
```

Princípio central: **o cliente nunca é a fonte da verdade** para dinheiro, inventário,
missões, XP ou propriedade. O cliente envia *intenções* ("comprar item X", "cheguei ao
ponto Y da missão Z"); o servidor valida (regras do pacote `shared`, posição atual do
jogador, saldo) e grava no banco.

## 2. Módulos

| Módulo | Pasta | Responsabilidade |
|---|---|---|
| Compartilhado | `packages/shared` | Tipos, catálogo (roupas, veículos), missões, regras de economia, mapa lógico (distritos, POIs, ruas), constantes de rede. Puro TypeScript, testado com Vitest. Usado pelo cliente **e** pelo servidor, garantindo as mesmas regras nos dois lados. |
| Servidor | `apps/server` | API REST (`/api/auth`, `/api/admin`), salas Colyseus (`world`), validação, persistência (adaptador Supabase ou adaptador local de desenvolvimento). |
| Cliente | `apps/client` | Renderização 3D, física local, controles, HUD, menus, áudio, PWA. |
| Banco | `supabase/migrations` | Esquema SQL, RLS, funções `security definer` para transações atômicas. |
| Docs | `docs/` | Este conjunto de documentos. |

### Estrutura de pastas

```
gbj-i/
├─ apps/
│  ├─ client/
│  │  ├─ public/                 ícones PWA, manifest gerado, áudio
│  │  └─ src/
│  │     ├─ app/                 App, roteamento de telas, providers
│  │     ├─ screens/             Título, Login, Seleção de personagem, Jogo
│  │     ├─ game/
│  │     │  ├─ world/            cidade procedural, marcos, água, céu, clima
│  │     │  ├─ player/           personagem, animação, controlador
│  │     │  ├─ vehicles/         veículos, física, câmera de direção
│  │     │  ├─ npc/              pedestres e trânsito
│  │     │  ├─ interiors/        casas, lojas, shopping
│  │     │  ├─ camera/           câmera 3ª/1ª pessoa
│  │     │  └─ net/              cliente Colyseus, interpolação de jogadores remotos
│  │     ├─ ui/                  HUD, minimapa, joystick, menus, notificações
│  │     ├─ audio/               motor de áudio (WebAudio procedural + arquivos)
│  │     ├─ state/               stores Zustand
│  │     └─ lib/                 api, qualidade gráfica, utilidades
│  └─ server/
│     └─ src/
│        ├─ auth/                login, tokens, hash de senha
│        ├─ persistence/         interface Store + SupabaseStore + FileStore(dev)
│        ├─ rooms/               WorldRoom + schema de estado
│        ├─ services/            economia, missões, progressão, chat
│        ├─ admin/               rotas do painel do administrador
│        └─ index.ts
├─ packages/shared/src/
│  ├─ catalog/                   roupas, acessórios, veículos, preços
│  ├─ missions/                  40 missões em dados + diárias
│  ├─ world/                     distritos, POIs, malha viária
│  ├─ economy.ts                 regras de transação
│  ├─ progression.ts             XP, níveis, atributos
│  └─ protocol.ts                mensagens cliente↔servidor
├─ supabase/migrations/
└─ docs/
```

## 3. Arquitetura multiplayer

* **Colyseus 0.16** (estável) com `@colyseus/schema` 3 para sincronização por delta.
* **Uma sala `world` privada por grupo** (`groupId`). Os três protagonistas pertencem ao
  mesmo grupo; a sala é criada sob demanda e permanece viva enquanto houver alguém
  conectado. O mundo é persistente porque o estado durável fica no banco, não na sala.
* **Autenticação na entrada da sala** (`onAuth`): o token emitido no login é verificado;
  só jogadores do grupo ou visitantes com convite válido entram.
* **Taxa de envio**: cliente envia estado de movimento a 15 Hz; servidor transmite a
  20 Hz (`patchRate = 50ms`). Jogadores remotos são interpolados com 100 ms de buffer.
* **Autoridade**:
  * Movimento: cliente prediz localmente (física Rapier) e envia posição/velocidade.
    O servidor valida velocidade máxima por modo (a pé, correndo, carro, moto),
    limites do mapa e áreas bloqueadas; rejeita teleportes e reposiciona o jogador.
    (Física completa no servidor para 3 jogadores seria possível, mas dobraria o
    custo do servidor sem ganho real — ver `DECISOES.md`, ADR‑004.)
  * Economia, inventário, veículos, missões, XP, chat: **100% no servidor**.
  * Veículos: cada veículo na rua tem um `driverId`; só o motorista envia o
    estado do veículo; passageiros são acoplados ao veículo pelo servidor.
* **Desconexão**: `allowReconnection(client, 60)` mantém o avatar parado por 60 s;
  os demais continuam. O progresso individual é salvo a cada evento importante e a
  cada 30 s.
* **Visitantes**: convites com código de uso único e validade; papel `visitor` sem
  acesso a chat privado, carteira dos outros, perfis ou casas sem permissão.

## 4. Persistência e banco

Tabelas (ver `supabase/migrations/0001_init.sql`):

| Tabela | Conteúdo |
|---|---|
| `groups` | grupo de amigos (os 3 protagonistas) |
| `profiles` | jogador: username, papel (`player`/`admin`/`visitor`), personagem escolhido, grupo |
| `player_state` | posição, nível, XP, atributos, energia, vida, capítulo, tempo de jogo, aparência (jsonb) |
| `wallets` | saldo em R$V (`check (balance >= 0)`) |
| `transactions` | histórico imutável de movimentações |
| `inventory_items` | roupas/acessórios possuídos |
| `vehicles` | veículos possuídos, pintura, rodas, dano, empréstimo |
| `mission_progress` | estado por missão e etapa |
| `daily_progress` | diárias por data (horário de Brasília) |
| `achievements` | conquistas desbloqueadas |
| `homes` | casa, decoração, permissões de visita |
| `chat_messages` | chat privado do grupo (texto filtrado) |
| `invites` | convites de visitantes |
| `consents` | consentimento do responsável (LGPD) |

* **RLS ativado em todas as tabelas.** Usuários autenticados só leem as próprias linhas;
  escrita somente pelo servidor (service role) ou por funções `security definer`.
* Transações financeiras via função `apply_transaction(...)` que bloqueia a carteira
  (`for update`), verifica saldo e grava saldo + histórico atomicamente.
* **Adaptador local (`FileStore`)**: para desenvolvimento e testes automatizados sem
  Supabase. Implementa a mesma interface `Store`. Não é usado em produção.

## 5. Autenticação

* Contas criadas **pelo administrador** (painel ou script `npm run create-user`).
* Login por **nome de usuário + senha**; nenhuma criança fornece e‑mail. No Supabase,
  o usuário é criado com um e‑mail técnico interno `username@players.gbj.invalid`
  (domínio `.invalid` é reservado e não recebe mensagens).
* O cliente fala apenas com o servidor de jogo; o servidor autentica no Supabase Auth e
  devolve o token de sessão. Nenhuma chave Supabase no frontend.
* Tokens de sessão expiram; renovação automática; recuperação de sessão ao reabrir.

## 6. Renderização e desempenho mobile

* Three.js via React Three Fiber; cidade gerada a partir de dados (`shared/world`)
  com **InstancedMesh** para prédios, janelas, árvores, postes e carros de trânsito.
* **Chunks** de 200 m com carregamento sob demanda e **LOD** (3 níveis para prédios).
* Frustum culling nativo + culling por distância por chunk.
* **Perfis de qualidade** (baixo/médio/alto) escolhidos automaticamente por
  `navigator.hardwareConcurrency`, memória, GPU e FPS medido; ajustam DPR, sombras,
  distância de visão, chuva, reflexos e densidade de NPCs.
* Texturas geradas proceduralmente (canvas) no MVP; texturas finais em KTX2/Basis.
* Modelos GLB com Draco/Meshopt quando produzidos externamente.

## 7. Áudio

WebAudio com sintetizador procedural (motor, passos, UI, ambiente de mar/chuva/pássaros)
para não depender de arquivos pesados; trilhas musicais como arquivos OGG/MP3 em
streaming. Mixer com canais independentes: música, efeitos, ambiente, diálogos.
