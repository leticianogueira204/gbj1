# Status do GBJ I (15/12/2026, atualizado à tarde)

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
| Navegador (Chromium headless, render por software), desktop e celular simulado 844×390 | Scripts Playwright, sem erros no console: |
| · Título → login → escolha de personagem → cidade 3D, HUD, minimapa, relógio | ✓ |
| · Dois jogadores se vendo e chat privado entre eles | ✓ |
| · Missão M01 completa: GPS até o Seu Jorge, diálogo, entrar em casa, recompensa R$V 100 | ✓ |
| · Interior da casa (móveis, saída) | ✓ |
| · Loja: comprar camiseta debita o saldo validado no servidor | ✓ |
| · Carro emprestado da garagem: chamar, entrar, dirigir, colisão | ✓ |
| · Posição salva volta no próximo login | ✓ |

## Bugs encontrados e corrigidos nos testes de navegador
- Tela de Amigos travava o jogo (efeito React retornando valor).
- Missão acompanhada se perdia ao entrar de outro aparelho.
- Posição salva era sobrescrita pela posição inicial ao entrar.
- Conexão duplicada no modo de desenvolvimento derrubava a sessão.
- Controlador de física recriado de forma insegura no modo de desenvolvimento.
- Distância para entrar no carro era menor que a distância em que ele aparece.

## Tópico 4 (19/12/2026)
- Campanha inteira (40 missões) jogada por teste automático em `apps/server/test/campaign.test.ts`, conferindo tempos de corrida, entrega e abrigo.
- Testes de integração para visita à casa, garagem (pintura, rodas, conserto, empréstimo), trabalhos, diárias, fliperama e trenzinho no capítulo 5.
- Minigames testados no navegador (celular e computador); música e efeitos novos sem erros no console.

## Ainda não testado no navegador
- Viagem de trem e bondinho pela interface (o servidor está testado, inclusive a viagem completa no capítulo 5).
- Desempenho em celular real (o teste usou render por software, ~17 FPS).

## Pendências conhecidas
- Supabase: `SupabaseStore` e migrações escritos, mas não testados contra um projeto real (precisa de autorização para configurar).
- Deploy (Vercel + servidor Node) não configurado (precisa de autorização).
- Vida e energia são mecânicas locais do cliente.
- Reset pelo admin com o jogador online pode ser sobrescrito pelo autosave da sala.

## Critérios de aceitação
O jogo **não** está pronto para entrega: faltam os testes de navegador listados acima, teste em celular real, Supabase e deploy.
