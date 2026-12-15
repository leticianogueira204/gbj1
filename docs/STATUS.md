# Status do GBJ I (15/12/2026)

## Como rodar localmente
```bash
npm install
# servidor (porta 2567), dados em arquivo JSON
ADMIN_BOOTSTRAP_PASSWORD=<senha-admin> npm run dev -w @gbj/server
# cliente (porta 5173)
npm run dev -w @gbj/client
```
Entre como `admin` para criar as contas dos jogadores (usuário + senha + nome do responsável). Não é preciso e-mail.

## Testado e funcionando
| Área | Como foi testado |
|---|---|
| Regras compartilhadas (mapa, missões, economia, progressão, diárias) | 16 testes automatizados |
| Servidor: login, 3 jogadores na mesma sala, sincronização de posição, correção de teletransporte e regiões bloqueadas, chat privado com filtro, compras validadas, missão M01, convite de visitante de uso único, queda e reconexão, persistência após reinício, reset pelo admin com confirmação | 16 testes de integração |
| Cliente compila (TypeScript estrito + build de produção PWA) | `npm run typecheck`, `vite build` |
| Navegador (Chromium headless, render por software): título → login → seleção de personagem → mundo 3D carregado, HUD, minimapa, relógio, movimento com teclado, 2 jogadores se vendo (desktop + celular simulado 844×390 com joystick), mapa completo, diário de missões, início da missão M01 com GPS e distância | Script Playwright, sem erros no console |

## Ainda não testado no navegador
- Dirigir carros, entrar em interiores, minigames, compras pela loja, garagem e chat pela interface (a lógica do servidor está testada, a interface ainda não foi exercitada ponta a ponta).
- Desempenho em celular real (o teste usou render por software).

## Pendências conhecidas
- Supabase: `SupabaseStore` e migrações escritos, mas não testados contra um projeto real (precisa de autorização para configurar).
- Deploy (Vercel + servidor Node) não configurado (precisa de autorização).
- Visitar a casa dos amigos ainda não implementado (cada um vê só a própria casa).
- Vida e energia são mecânicas locais do cliente.
- Reset pelo admin com o jogador online pode ser sobrescrito pelo autosave da sala.
- Nomes reais das crianças e qual foto é G/B/J ainda não definidos (placeholders "Protagonista G/B/J").

## Critérios de aceitação
O jogo **não** está pronto para entrega: faltam os testes de navegador listados acima, Supabase e deploy.
