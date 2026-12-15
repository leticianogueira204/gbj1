# GBJ I — Game Design Document

## 1. Conceito

**Gênero:** aventura e investigação em mundo aberto, terceira pessoa, cooperativo para 3 jogadores.
**Público:** crianças de ~11 anos. Classificação pretendida: Livre / 10+ (sem violência, armas, drogas ou conteúdo adulto).
**Plataforma:** PWA (Android, iOS, navegadores, computadores) com prioridade mobile.
**Gancho:** três amigos de férias numa cidade inspirada no Rio de Janeiro descobrem um mistério e o resolvem juntos, explorando livremente a cidade a pé, de carro e de moto.

## 2. Pilares

1. **Liberdade de exploração** — cidade viva, com ruas, praias, morros, estabelecimentos acessíveis.
2. **Amizade e cooperação** — tudo é melhor junto: bônus cooperativo, corridas entre amigos, visitas às casas.
3. **Mente de detetive** — pistas espalhadas pelo mapa, códigos, enigmas, testemunhas.
4. **Segurança** — mundo fechado aos três amigos; nada de estranhos.

## 3. Protagonistas

Definidos em `packages/shared/src/catalog/characters.ts`. Os três começam com **os mesmos recursos** (R$V 1.500, nível 1, atributos 5/5/5/5/5) e se diferenciam pela personalidade e por uma habilidade especial:

| Código | Apelido | Personalidade | Habilidade |
|---|---|---|---|
| G · Gui | O Atleta | esportista, corajoso; camisa preto‑dourada | **Arrancada**: corre 15% mais rápido |
| B · Benjamin | O Estrategista | calmo, observador; camisa listrada rubro‑negra | **Mente Afiada**: dica grátis em enigmas, mais tempo em desafios cronometrados |
| J · João | O Animado | extrovertido, brincalhão; camisa vermelha | **Papo Bom**: pista extra em diálogos, 5% de desconto nas lojas |

Aparência inspirada nas referências: pele morena, cabelos escuros (ondulado / curto / cacheado com degradê), camisas esportivas **fictícias** nas cores vermelho‑branco, listrado rubro‑negro e preto‑dourado. Os nomes de exibição são definidos pelo administrador.

Atributos: Velocidade, Resistência, Inteligência, Investigação, Habilidade esportiva (0–20). A cada nível o jogador ganha 2 pontos para distribuir.

## 4. Mundo: "Rio de Verão"

Mapa de 1,2 km × 1,2 km (`packages/shared/src/world/map.ts`), dividido em 6 regiões desbloqueadas pela campanha:

| Região | Capítulo | Destaques |
|---|---|---|
| Copacabana | 1 | praia, calçadão em ondas, condomínio, shopping, fliperama, loja de roupas, restaurante, concessionária, garagem, posto, praça, forte |
| Centro e Lapa | 2 | Arcos da Lapa, Escadaria Colorida, Museu da Memória, Biblioteca |
| Lagoa | 3 | Lagoa Rodrigo de Freitas, Clube de Remo, Parque das Palmeiras |
| Maracanã | 4 | estádio, kartódromo |
| Corcovado | 5 | trenzinho, Cristo Redentor no topo do morro |
| Urca | 5 | bondinho, Pão de Açúcar |

Áreas bloqueadas aparecem no mapa com névoa e uma barreira amigável ("Em obras — volte no capítulo X").

## 5. Loop de jogo

* **Curto (minutos):** explorar → encontrar pista/NPC → cumprir etapa → recompensa.
* **Médio (sessão):** concluir 2–4 missões, fazer trabalhos, comprar roupas/veículos, desafios diários.
* **Longo (10–15 dias):** 5 capítulos, nível 1→15+, coleção de veículos, conquistas, ranking.

## 6. História — "O Mistério da Bússola do Navegador"

1. **Férias em Copacabana** — chegada, praia, primeiro carro, bilhete codificado do Máscara Azul.
2. **Segredos da Lapa** — azulejos-bússola, museu, código nos arcos, perseguição ao mensageiro.
3. **O Segredo da Lagoa** — resgate de caiaque, tempestade de verão, garrafas com charadas, diário do navegador.
4. **Noite no Maracanã** — apagão, kart noturno, pegadas azuis, **reviravolta**: o Máscara Azul (Otávio Lessa) não é ladrão — protege a praia das tartarugas.
5. **O Mirante do Cristo** — lunetas, bondinho parado, conversa no forte, festa de encerramento.

O antagonista é revelado progressivamente: iniciais O.L. (cap. 1), cartão azul (cap. 2), arquivos do museu (cap. 3), motivação (cap. 4), encontro (cap. 5).

## 7. Missões

40 missões (25 principais + 15 secundárias), 8 por capítulo, definidas como **dados** em
`packages/shared/src/missions/campaign.ts`, com os 9 campos exigidos (id, nome, descrição,
objetivo, localização, desbloqueio, etapas, recompensas, critério de conclusão).

Tipos de etapa (todos validados no servidor pela posição real do jogador):
`goto` (ir até), `talk` (conversar com NPC), `enter` (entrar em estabelecimento), `collect` (achar itens/pistas no mapa),
`puzzle` (enigma — respostas ficam **só no servidor**), `race` (checkpoints com tempo, a pé ou de veículo),
`deliver` (entrega cronometrada), `minigame` (fliperama, futevôlei, embaixadinhas), `shelter` (sobrevivência na tempestade).

Diário de missões: disponíveis, em andamento, concluídas e próximo objetivo; GPS aponta o alvo da etapa atual.
Missões marcadas `coopBonus` dão +25% quando 2+ amigos estão a até 30 m.

## 8. Economia (R$V)

* Saldo inicial igual: **R$V 1.500**.
* Ganhos: missões, trabalhos (açaí, coco, passeio de cães, festas), corridas, diárias, subida de nível, eventos.
* Gastos: roupas, tênis, acessórios, cortes de cabelo, veículos, pintura, rodas, reparos, combustível.
* Perdas fictícias: multas educativas (velocidade, batida), manutenção.
* Toda transação passa pelo servidor (`applyTx`), com histórico imutável; saldo nunca negativo.

## 9. Veículos

7 modelos (3 populares, 2 esportivos, 2 motos) — `catalog/items.ts`. Garagem pessoal: comprar, guardar, pintar,
trocar rodas, consertar danos, emprestar a um amigo, ver coleção. Dano visual (amassados/fumaça) aumenta com batidas.

## 10. Casa

Apartamento no Condomínio Brisa do Mar com quarto, sala, cozinha, banheiro e vaga de garagem.
Personalização básica (cor das paredes, pôster, tapete, cama). Visitas: aberta para amigos ou fechada.

## 11. Multiplayer e social

Mundo compartilhado dos 3 amigos (sala privada). Ver posição dos amigos no minimapa, andar e dirigir juntos (passageiro),
missões cooperativas, corridas, visitas, fotos (modo foto), chat privado com filtro + mensagens rápidas + emojis.
Visitantes externos só com convite do administrador, sem chat livre e sem acesso a dados.

## 12. Progressão

XP por missão/atividade → níveis (até 30), pontos de atributo, recompensas em R$V por nível, medalhas e conquistas
(`achievements.ts`), ranking entre os amigos (nível, missões, corridas, dinheiro ganho), estatísticas (distância a pé/de carro, tempo de jogo).
3 desafios diários por dia (horário de Brasília), sem bloquear a campanha.

## 13. Interface

* **Tela inicial:** logo GBJ I animado, música, Novo jogo / Continuar / Configurações, seleção de personagem.
* **HUD:** minimapa, R$V, vida, energia, nível/XP, objetivo atual, indicador dos amigos, botões de ação.
* **Controles mobile:** joystick (esquerda), arrastar para câmera (direita), botões Correr, Pular, Interagir, Entrar/Sair do veículo, Câmera (1ª/3ª pessoa).
* **Menus:** Mapa, Missões, Inventário, Loja, Garagem, Personalização, Amigos/Chat, Ranking, Perfil, Configurações.

## 14. Ambiente

Ciclo de dia e noite (1 dia de jogo = 24 min reais), relógio interno, clima (sol, nublado, chuva, tempestade),
iluminação dinâmica (sol/lua, postes à noite, janelas acesas), NPCs pedestres e trânsito, sons de mar, pássaros, carros, chuva e pessoas.
