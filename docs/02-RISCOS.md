# GBJ I — Riscos técnicos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | **Gráficos "realistas" vs. celulares intermediários.** Um navegador mobile não roda iluminação/reflexos de nível GTA V. | Alto | Estilo "realista estilizado" (próximo ao Fortnite), perfis de qualidade automáticos, instancing, LOD, chunks, sombras só perto da câmera, DPR dinâmico. Meta: 30 FPS estáveis em aparelho de ~R$ 1.500 (ex.: Galaxy A3x). |
| R2 | **Produção de arte 3D** (personagens, carros, prédios, interiores) é o maior custo de um jogo desse tipo. | Alto | MVP com modelos procedurais de boa qualidade gerados em código (substituíveis); pipeline GLB pronto para receber modelos encomendados ou de bibliotecas com licença CC0/comercial (ver `07-RECURSOS-GRAFICOS.md`). |
| R3 | **Personagens a partir das fotos.** Fotos de crianças são dados pessoais sensíveis (LGPD art. 14). | Alto | As fotos **não** vão para o jogo nem para servidores. Usamos apenas traços (tom de pele, cabelo, tipo físico, cores favoritas) para criar avatares estilizados. Uniformes fictícios — sem escudos de clubes ou patrocinadores reais. |
| R4 | **Física em navegador** (Rapier WASM) no iOS/Safari antigo. | Médio | Rapier compat (WASM embutido), teste em Safari 16+; fallback de colisão simplificada se WASM falhar. |
| R5 | **Autoridade do servidor x latência.** Física completa no servidor causa input lag em 4G. | Médio | Predição no cliente + validação no servidor (velocidade, limites, áreas). Tudo que envolve valor (dinheiro, itens, missões) é 100% servidor. |
| R6 | **Supabase Auth exige e‑mail.** | Baixo | E‑mail técnico interno `@players.gbj.invalid`, criado pelo admin; criança só vê usuário/senha. |
| R7 | **Instalação PWA no iOS** não tem prompt automático; áudio exige gesto do usuário. | Médio | Tela de ajuda "Adicionar à Tela de Início"; áudio iniciado no botão "Jogar". |
| R8 | **Escopo** (40 missões, 5 capítulos, interiores, veículos, multiplayer) é de um estúdio por meses. | Alto | Entrega em fases incrementais, cada uma jogável e testada; missões dirigidas por dados (fácil adicionar); sistemas genéricos (etapa "ir até", "falar com", "coletar", "corrida", "enigma"). |
| R9 | **Custos de hospedagem** do servidor Colyseus (precisa de processo contínuo, não serverless). | Baixo | Instância pequena (Fly.io/Railway/Render, ~US$ 5–7/mês) é suficiente para 3 jogadores + visitantes. Vercel não roda WebSocket persistente. |
| R10 | **Segurança infantil / moderação.** | Alto | Sem chat público, sem desconhecidos; chat só do grupo, filtro de palavras, mensagens rápidas, logs visíveis ao responsável, convites de visitantes controlados pelo admin. |
| R11 | **Propriedade intelectual.** Pedido "inspirado em GTA". | Médio | Identidade visual, logo, fontes, nomes e mapa 100% originais; marcos do Rio estilizados (monumentos públicos). |
