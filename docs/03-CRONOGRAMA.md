# GBJ I — Cronograma de desenvolvimento

Estimativa considerando sessões de desenvolvimento assistido por IA com revisão do responsável.
Cada fase termina com testes e uma versão jogável.

| Fase | Conteúdo | Duração estimada | Entregável verificável |
|---|---|---|---|
| 1. Planejamento | Arquitetura, GDD, banco, riscos, infraestrutura | 1 sessão | Pasta `docs/` |
| 2. Fundação | Monorepo, tela inicial, login, banco (SQL + RLS), salvamento, servidor | 1–2 sessões | Login real, save/load testado |
| 3. Mundo 3D | Personagem, câmera, controles mobile, cidade inicial (Copacabana + Centro), movimentação | 2 sessões | Andar pela cidade no celular |
| 4. Gameplay | Veículos (carro, esportivo, moto), interiores (casa, loja, shopping, fliperama), economia, loja de roupas, personalização, garagem | 3–4 sessões | Comprar e dirigir carro, trocar roupa, entrar em lojas |
| 5. História | 5 capítulos, 40 missões, NPCs, enigmas, cenas | 3–4 sessões | Campanha completa jogável |
| 6. Multiplayer | Salas privadas, sync de personagens/veículos, coop, convites, chat | 2 sessões (base já na fase 2–3) | Teste com 3 clientes simultâneos |
| 7. Experiência | UI final, áudio, clima, dia/noite, notificações, ranking, diárias | 2 sessões | — |
| 8. Testes | Android, iOS, desktop, desempenho, segurança | 1–2 sessões | Relatório de testes |
| 9. Publicação | Vercel, servidor Node, Supabase, variáveis, docs de admin | 1 sessão | URL pública + manual |

## Status atual

Veja `docs/STATUS.md` (atualizado ao fim de cada sessão de trabalho).
