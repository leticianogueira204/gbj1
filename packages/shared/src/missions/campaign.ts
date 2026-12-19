/**
 * Campanha "O Mistério da Bússola do Navegador" — 25 missões principais + 15 secundárias.
 *
 * Premissa: os três amigos chegam a Copacabana para as férias. Na areia, encontram um
 * bilhete codificado assinado por "Máscara Azul". A Bússola do Navegador, peça histórica
 * do Museu da Memória Carioca, desapareceu. Seguindo pistas por Lapa, Lagoa, Maracanã e
 * Corcovado, descobrem que o Máscara Azul é Otávio Lessa, um velho cartógrafo que escondeu
 * a bússola porque ela aponta para a praia secreta onde as tartarugas-marinhas desovam —
 * e uma construtora queria descobrir o local. Os amigos o ajudam a proteger a praia de forma
 * correta (com o museu e a prefeitura), e a bússola volta ao museu na festa de encerramento.
 *
 * Sem violência, sem armas: conflitos são resolvidos com investigação, lógica e amizade.
 */
import type { Mission, MissionStep, DialogueLine } from './types';
import { poiById } from '../world/map';
import { npcById } from './npcs';

const at = (poi: string, dx = 0, dz = 0) => {
  const p = poiById(poi);
  return { x: p.x + dx, z: p.z + dz };
};
const goto = (id: string, text: string, poi: string, radius = 12, dx = 0, dz = 0): MissionStep => ({
  kind: 'goto',
  id,
  text,
  ...at(poi, dx, dz),
  radius,
});
const talk = (id: string, npc: string, lines: DialogueLine[], text?: string): MissionStep => ({
  kind: 'talk',
  id,
  npc,
  text: text ?? `Converse com ${npcById(npc)?.name ?? npc}`,
  lines,
});
const L = (speaker: string, text: string): DialogueLine => ({ speaker, text });

export const MAIN_MISSIONS: Mission[] = [
  /* ============================ CAPÍTULO 1 ============================ */
  {
    id: 'M01', name: 'Chegada ao Rio', chapter: 1, main: true, category: 'exploracao', difficulty: 1,
    description: 'Os três amigos chegam ao Condomínio Brisa do Mar para as férias.',
    objective: 'Conhecer o porteiro e entrar na sua nova casa.',
    location: 'condo', unlock: { requires: [] },
    steps: [
      talk('m01-a', 'jorge', [
        L('jorge', 'Bem-vindos ao Brisa do Mar! Vocês são os três amigos das férias, né?'),
        L('jorge', 'Cada um tem seu apartamento. Entrem, deixem as malas e venham explorar a praia!'),
      ]),
      { kind: 'enter', id: 'm01-b', text: 'Entre na sua casa no condomínio', poi: 'condo' },
    ],
    reward: { money: 100, xp: 50 },
    completion: 'Falar com Seu Jorge e entrar no próprio apartamento.',
  },
  {
    id: 'M02', name: 'Primeiro Mergulho', chapter: 1, main: true, category: 'exploracao', difficulty: 1,
    description: 'Hora de conhecer a famosa praia e o calçadão de ondas.',
    objective: 'Visitar a praia, o quiosque do Seu Didi e a Praça do Coreto.',
    location: 'beach', unlock: { requires: ['M01'] },
    steps: [
      goto('m02-a', 'Vá até a areia da praia', 'beach', 25),
      talk('m02-b', 'didi', [
        L('didi', 'Opa! Turistas novos! Querem uma água de coco?'),
        L('didi', 'Fiquem de olho: ontem à noite vi um sujeito de chapéu azul enterrando alguma coisa na areia...'),
      ]),
      goto('m02-c', 'Passe pela Praça do Coreto', 'square', 15),
    ],
    reward: { money: 120, xp: 60 },
    completion: 'Chegar aos três locais e ouvir a história do Seu Didi.',
  },
  {
    id: 'M03', name: 'Garagem dos Amigos', chapter: 1, main: true, category: 'exploracao', difficulty: 1,
    description: 'Dona Neide empresta um carrinho para o grupo aprender a dirigir no jogo.',
    objective: 'Ir até a garagem e completar a volta de teste.',
    location: 'garage', unlock: { requires: ['M01'] },
    steps: [
      talk('m03-a', 'neide', [
        L('neide', 'Então vocês querem andar pela cidade? Aqui todo mundo dirige com cuidado!'),
        L('neide', 'Peguem o Bolinha ali na frente e deem uma volta no quarteirão. Respeitem os limites!'),
      ]),
      {
        kind: 'race', id: 'm03-b', text: 'Volta de teste: passe pelos 4 pontos com um veículo', vehicle: 'car', timeLimit: 120,
        checkpoints: [{ x: 0, z: 40 }, { x: 150, z: 40 }, { x: 150, z: 200 }, { x: 0, z: 200 }],
      },
    ],
    reward: { money: 150, xp: 80, achievement: 'primeira-direcao' },
    completion: 'Passar pelos 4 pontos de controle dirigindo em até 2 minutos.',
  },
  {
    id: 'M04', name: 'O Bilhete na Areia', chapter: 1, main: true, category: 'investigacao', difficulty: 2,
    description: 'Seguindo a dica do Seu Didi, os amigos procuram o que o homem de chapéu azul enterrou.',
    objective: 'Encontrar os 3 pedaços do bilhete na areia e decifrar a mensagem.',
    location: 'beach', unlock: { requires: ['M02'] },
    steps: [
      {
        kind: 'collect', id: 'm04-a', text: 'Encontre os pedaços do bilhete na areia (3)',
        items: [{ ...at('beach', -120, 10), label: 'Pedaço 1' }, { ...at('beach', 40, 20), label: 'Pedaço 2' }, { ...at('beach', 190, 5), label: 'Pedaço 3' }],
      },
      {
        kind: 'puzzle', id: 'm04-b', text: 'Decifre o bilhete',
        question: 'O bilhete diz: "MBQB". Cada letra foi trocada pela letra SEGUINTE do alfabeto. Qual é a palavra verdadeira?',
        hints: ['Troque cada letra pela letra anterior: M vira L...', 'É um bairro famoso pelos arcos.'],
      },
    ],
    reward: { money: 200, xp: 120 },
    completion: 'Coletar os 3 pedaços e responder corretamente o enigma.',
    cutscene: [L('player', 'LAPA! O bilhete está apontando para a Lapa!'), L('player', 'E está assinado... "Máscara Azul". Quem será?')],
  },
  {
    id: 'M05', name: 'O Homem de Chapéu Azul', chapter: 1, main: true, category: 'npc', difficulty: 2,
    description: 'Alguém mais viu o misterioso Máscara Azul? Hora de entrevistar testemunhas.',
    objective: 'Falar com testemunhas no fliperama, no restaurante e no shopping.',
    location: 'arcade', unlock: { requires: ['M04'] },
    steps: [
      talk('m05-a', 'lia', [
        L('lia', 'Chapéu azul? Ele jogou aqui ontem! Bateu o recorde do Pixel Corredor e deixou as iniciais: O.L.'),
      ]),
      { kind: 'enter', id: 'm05-b', text: 'Pergunte no Restaurante Sabor da Orla', poi: 'restaurant' },
      { kind: 'enter', id: 'm05-c', text: 'Procure pistas no Shopping Onda Azul', poi: 'mall' },
      {
        kind: 'puzzle', id: 'm05-d', text: 'Conecte as pistas',
        question: 'O garçom viu o homem pedindo um mapa antigo do Centro. A atendente do shopping disse que ele comprou uma lanterna. Para onde ele foi? (Responda com o nome do bairro do bilhete)',
        hints: ['É a mesma palavra do bilhete.'],
      },
    ],
    reward: { money: 250, xp: 150, achievement: 'detetive-iniciante' },
    completion: 'Falar com Lia, visitar os dois estabelecimentos e concluir a dedução.',
    cutscene: [L('player', 'Centro e Lapa liberados! Vamos atrás do Máscara Azul.')],
  },

  /* ============================ CAPÍTULO 2 ============================ */
  {
    id: 'M06', name: 'Rumo à Lapa', chapter: 2, main: true, category: 'exploracao', difficulty: 2,
    description: 'O Centro foi liberado. Os amigos seguem até os famosos arcos.',
    objective: 'Chegar aos Arcos da Lapa.',
    location: 'arcs', unlock: { requires: ['M05'] },
    steps: [goto('m06-a', 'Vá até os Arcos da Lapa', 'arcs', 20)],
    reward: { money: 150, xp: 120 },
    completion: 'Chegar à área dos arcos.',
  },
  {
    id: 'M07', name: 'A Escadaria Colorida', chapter: 2, main: true, category: 'quebra-cabeca', difficulty: 2,
    description: 'Quatro azulejos da escadaria têm desenhos de bússola. Eles escondem uma ordem.',
    objective: 'Encontrar os 4 azulejos especiais e descobrir a ordem das cores.',
    location: 'stairs', unlock: { requires: ['M06'] },
    steps: [
      {
        kind: 'collect', id: 'm07-a', text: 'Encontre os azulejos de bússola (4)',
        items: [
          { ...at('stairs', -12, 6), label: 'Azulejo Norte (azul)' },
          { ...at('stairs', 12, 6), label: 'Azulejo Leste (amarelo)' },
          { ...at('stairs', 12, -8), label: 'Azulejo Sul (verde)' },
          { ...at('stairs', -12, -8), label: 'Azulejo Oeste (vermelho)' },
        ],
      },
      {
        kind: 'puzzle', id: 'm07-b', text: 'Qual a ordem das cores?',
        question: 'Uma bússola gira no sentido do relógio começando no Norte. Escreva as cores em ordem, separadas por espaço.',
        hints: ['Norte, Leste, Sul, Oeste.', 'azul amarelo ...'],
      },
    ],
    reward: { money: 220, xp: 160 },
    completion: 'Coletar os 4 azulejos e responder a ordem correta.',
  },
  {
    id: 'M08', name: 'O Museu da Memória', chapter: 2, main: true, category: 'npc', difficulty: 2,
    description: 'A Dra. Helena conta que a Bússola do Navegador sumiu do museu.',
    objective: 'Entrar no museu e conversar com a curadora.',
    location: 'museum', unlock: { requires: ['M07'] },
    steps: [
      { kind: 'enter', id: 'm08-a', text: 'Entre no Museu da Memória Carioca', poi: 'museum' },
      talk('m08-b', 'helena', [
        L('helena', 'Vocês vieram por causa da Bússola do Navegador? Ela sumiu há três dias!'),
        L('helena', 'No lugar dela, deixaram um cartão azul com números estranhos... e um desenho dos Arcos.'),
        L('helena', 'Se descobrirem algo, me avisem. Essa bússola conta a história da nossa cidade.'),
      ]),
    ],
    reward: { money: 200, xp: 170 },
    completion: 'Entrar no museu e ouvir a Dra. Helena.',
  },
  {
    id: 'M09', name: 'Código nos Arcos', chapter: 2, main: true, category: 'quebra-cabeca', difficulty: 3,
    description: 'Em quatro pilares dos arcos há números pintados com tinta azul.',
    objective: 'Encontrar os números e abrir o cadeado do Máscara Azul.',
    location: 'arcs', unlock: { requires: ['M08'] },
    steps: [
      {
        kind: 'collect', id: 'm09-a', text: 'Encontre os números nos pilares (4)',
        items: [
          { ...at('arcs', -45, 8), label: 'Pilar 1: número 1' },
          { ...at('arcs', -15, 8), label: 'Pilar 2: número 7' },
          { ...at('arcs', 15, 8), label: 'Pilar 3: número 2' },
          { ...at('arcs', 45, 8), label: 'Pilar 4: número 3' },
        ],
      },
      {
        kind: 'puzzle', id: 'm09-b', text: 'Abra o cadeado',
        question: 'O cartão diz: "Leia os pilares do oeste para o leste". Qual é o código de 4 dígitos?',
        hints: ['Oeste fica à esquerda no mapa.', 'Pilar 1, 2, 3, 4.'],
      },
    ],
    reward: { money: 260, xp: 200 },
    completion: 'Coletar os 4 números e inserir o código certo.',
    cutscene: [L('player', 'Dentro da caixa tem um mapa da Lagoa... e um recado: "Quem é rápido me encontra".')],
  },
  {
    id: 'M10', name: 'Atrás do Mensageiro', chapter: 2, main: true, category: 'corrida', difficulty: 3,
    description: 'Um mensageiro de bicicleta com uma fita azul passa correndo! Sigam-no.',
    objective: 'Seguir o caminho do mensageiro a pé antes que ele desapareça.',
    location: 'arcs', unlock: { requires: ['M09'] },
    steps: [
      {
        kind: 'race', id: 'm10-a', text: 'Siga o mensageiro (passe por todos os pontos)', vehicle: 'foot', timeLimit: 150,
        checkpoints: [{ x: 300, z: -300 }, { x: 300, z: -380 }, { x: 380, z: -450 }, { x: 440, z: -380 }, { x: 440, z: -300 }],
      },
      talk('m10-b', 'helena', [
        L('helena', 'O mensageiro deixou isto na porta do museu? Uma foto da Lagoa ao entardecer...'),
        L('helena', 'As iniciais O.L.... Isso me lembra alguém. Vão até a Lagoa, eu vou procurar nos arquivos.'),
      ]),
    ],
    reward: { money: 300, xp: 240, achievement: 'pernas-de-aco' },
    completion: 'Passar por todos os pontos no tempo e entregar a pista à Dra. Helena.',
    coopBonus: true,
  },

  /* ============================ CAPÍTULO 3 ============================ */
  {
    id: 'M11', name: 'Lagoa ao Entardecer', chapter: 3, main: true, category: 'exploracao', difficulty: 2,
    description: 'A foto mostra o Clube de Remo. Capitão Tito pode ajudar.',
    objective: 'Chegar à Lagoa e conversar com o Capitão Tito.',
    location: 'boathouse', unlock: { requires: ['M10'] },
    steps: [
      goto('m11-a', 'Vá até a margem da Lagoa', 'boathouse', 18),
      talk('m11-b', 'tito', [
        L('tito', 'Um senhor de chapéu azul? Ele alugou um caiaque e remou até o meio da Lagoa.'),
        L('tito', 'Mas agora estou com um problema: um caiaque com uma criança se soltou e está à deriva!'),
      ]),
    ],
    reward: { money: 200, xp: 220 },
    completion: 'Chegar ao clube e ouvir o Capitão Tito.',
  },
  {
    id: 'M12', name: 'Resgate no Remo', chapter: 3, main: true, category: 'resgate', difficulty: 3,
    description: 'Uma criança está presa num caiaque à deriva. Os amigos precisam ajudar a encontrá-la.',
    objective: 'Procurar nas três margens e guiar o resgate de volta ao clube.',
    location: 'lagoon', unlock: { requires: ['M11'] },
    steps: [
      goto('m12-a', 'Procure na margem norte', 'lagoon', 15, 0, -125),
      goto('m12-b', 'Procure na margem oeste', 'lagoon', 15, -125, 0),
      goto('m12-c', 'Avistou o caiaque! Vá até a margem sul', 'lagoon', 15, 0, 125),
      { kind: 'deliver', id: 'm12-d', text: 'Corra para avisar o Capitão Tito', from: at('lagoon', 0, 125), to: at('boathouse'), timeLimit: 60 },
    ],
    reward: { money: 320, xp: 280, achievement: 'heroi-da-lagoa' },
    completion: 'Visitar as três margens e avisar o Capitão Tito em até 60 segundos.',
    coopBonus: true,
  },
  {
    id: 'M13', name: 'Tempestade de Verão', chapter: 3, main: true, category: 'sobrevivencia', difficulty: 3,
    description: 'Uma tempestade de verão chega de repente. É preciso se abrigar e ajudar a acender as lanternas do clube.',
    objective: 'Chegar ao abrigo antes que a tempestade aperte e recuperar 3 lanternas.',
    location: 'boathouse', unlock: { requires: ['M12'] },
    steps: [
      goto('m13-0', 'Dê uma volta pela margem da Lagoa', 'boathouse', 12, 60, 20),
      { kind: 'shelter', id: 'm13-a', text: 'Abrigue-se no Clube de Remo!', ...at('boathouse'), timeLimit: 45, weather: 'storm' },
      {
        kind: 'collect', id: 'm13-b', text: 'Recupere as lanternas espalhadas pelo vento (3)',
        items: [{ ...at('boathouse', -40, 20), label: 'Lanterna 1' }, { ...at('boathouse', 30, 40), label: 'Lanterna 2' }, { ...at('boathouse', -20, -40), label: 'Lanterna 3' }],
      },
    ],
    reward: { money: 300, xp: 300 },
    completion: 'Entrar no abrigo no tempo e recolher as 3 lanternas.',
  },
  {
    id: 'M14', name: 'Mensagem na Garrafa', chapter: 3, main: true, category: 'quebra-cabeca', difficulty: 3,
    description: 'Depois da chuva, garrafas com papéis azuis aparecem na margem.',
    objective: 'Recolher as garrafas e resolver a charada.',
    location: 'lagoon', unlock: { requires: ['M13'] },
    steps: [
      {
        kind: 'collect', id: 'm14-a', text: 'Recolha as garrafas (3)',
        items: [{ ...at('lagoon', 120, -30), label: 'Garrafa 1' }, { ...at('lagoon', 90, 90), label: 'Garrafa 2' }, { ...at('lagoon', -80, -110), label: 'Garrafa 3' }],
      },
      {
        kind: 'puzzle', id: 'm14-b', text: 'Resolva a charada',
        question: 'Sou um gigante redondo, cheio de gritos e bandeiras. Quando a bola entra, eu tremo inteiro. Quem sou eu? (nome do estádio)',
        hints: ['É um estádio famoso no Rio.', 'Começa com M.'],
      },
    ],
    reward: { money: 320, xp: 320 },
    completion: 'Coletar as 3 garrafas e acertar a charada.',
  },
  {
    id: 'M15', name: 'O Diário do Navegador', chapter: 3, main: true, category: 'investigacao', difficulty: 3,
    description: 'A Dra. Helena encontrou nos arquivos o nome Otávio Lessa, um antigo cartógrafo do museu.',
    objective: 'Encontrar a página do diário no Parque das Palmeiras e falar com a Bia Fotógrafa.',
    location: 'park', unlock: { requires: ['M14'] },
    steps: [
      talk('m15-a', 'bia', [
        L('bia', 'Esse senhor? Fotografei ele no Parque das Palmeiras, lendo um diário antigo.'),
        L('bia', 'Ele deixou cair uma página e foi embora rumo ao Maracanã!'),
      ]),
      { kind: 'collect', id: 'm15-b', text: 'Encontre a página do diário no parque', items: [{ ...at('park', 15, 10), label: 'Página do diário' }] },
    ],
    reward: { money: 350, xp: 360, achievement: 'arquivista' },
    completion: 'Falar com a Bia e encontrar a página.',
    cutscene: [
      L('player', '"A bússola aponta para onde as tartarugas dormem. Ninguém pode saber..." O que isso quer dizer?'),
      L('player', 'Maracanã liberado! A próxima pista está no estádio.'),
    ],
  },

  /* ============================ CAPÍTULO 4 ============================ */
  {
    id: 'M16', name: 'Noite de Clássico', chapter: 4, main: true, category: 'npc', difficulty: 3,
    description: 'Hoje tem jogo no Maracanã. O zelador viu algo estranho nos bastidores.',
    objective: 'Chegar ao estádio e falar com Seu Carlinhos.',
    location: 'stadium', unlock: { requires: ['M15'] },
    steps: [
      goto('m16-a', 'Vá até o Maracanã', 'stadium', 40),
      talk('m16-b', 'carlinhos', [
        L('carlinhos', 'Trabalho aqui há 40 anos e nunca vi uma coisa dessas: um chapéu azul pendurado no placar!'),
        L('carlinhos', 'Ih... as luzes estão piscando. Acho que vai dar apagão!'),
      ]),
    ],
    reward: { money: 300, xp: 350 },
    completion: 'Chegar ao estádio e falar com o zelador.',
  },
  {
    id: 'M17', name: 'Apagão no Estádio', chapter: 4, main: true, category: 'resgate', difficulty: 4,
    description: 'As luzes do estádio apagaram e o mascote ficou preso no elevador!',
    objective: 'Religar os 3 quadros de energia a tempo para liberar o elevador.',
    location: 'stadium', unlock: { requires: ['M16'] },
    steps: [
      {
        kind: 'race', id: 'm17-a', text: 'Religue os quadros de energia (3) antes do tempo acabar', vehicle: 'foot', timeLimit: 120,
        checkpoints: [at('stadium', -70, 0), at('stadium', 0, 70), at('stadium', 70, 0)],
      },
      talk('m17-b', 'carlinhos', [L('carlinhos', 'Vocês salvaram o Tatu-Bola! O mascote está bem. Que time!')]),
    ],
    reward: { money: 400, xp: 400, achievement: 'eletricistas' },
    completion: 'Passar pelos 3 quadros dentro do tempo e voltar ao zelador.',
    coopBonus: true,
  },
  {
    id: 'M18', name: 'Kart Noturno', chapter: 4, main: true, category: 'corrida', difficulty: 4,
    description: 'O Máscara Azul deixou um convite: "Me alcancem no Kartódromo Norte".',
    objective: 'Completar a volta no kartódromo dentro do tempo.',
    location: 'kart', unlock: { requires: ['M17'] },
    steps: [
      goto('m18-a', 'Vá até o Kartódromo Norte', 'kart', 20),
      {
        kind: 'race', id: 'm18-b', text: 'Volta rápida! Passe por todos os pontos dirigindo', vehicle: 'car', timeLimit: 75,
        checkpoints: [{ x: -500, z: -450 }, { x: -300, z: -450 }, { x: -300, z: -560 }, { x: -540, z: -560 }],
      },
    ],
    reward: { money: 450, xp: 420 },
    completion: 'Completar a volta em até 75 segundos.',
  },
  {
    id: 'M19', name: 'Pegadas Azuis', chapter: 4, main: true, category: 'investigacao', difficulty: 4,
    description: 'Pegadas com tinta azul levam para fora do estádio.',
    objective: 'Seguir as pegadas e descobrir para onde levam.',
    location: 'stadium', unlock: { requires: ['M18'] },
    steps: [
      {
        kind: 'collect', id: 'm19-a', text: 'Siga as pegadas (5)',
        items: [
          { x: -300, z: -300, label: 'Pegada 1' }, { x: -250, z: -260, label: 'Pegada 2' }, { x: -200, z: -200, label: 'Pegada 3' },
          { x: -160, z: -160, label: 'Pegada 4' }, { x: -155, z: -125, label: 'Pegada 5' },
        ],
      },
      {
        kind: 'puzzle', id: 'm19-b', text: 'Para onde ele vai?',
        question: 'As pegadas param na Estrada do Mirante, ao lado de um bilhete: "Do alto, de braços abertos, vejo a cidade inteira." Que monumento é esse? (duas palavras)',
        hints: ['Fica no alto do Corcovado.', 'Cristo ...'],
      },
    ],
    reward: { money: 450, xp: 460 },
    completion: 'Seguir as 5 pegadas e acertar o monumento.',
  },
  {
    id: 'M20', name: 'O Rosto por Trás da Máscara', chapter: 4, main: true, category: 'npc', difficulty: 3,
    description: 'A Dra. Helena tem novidades sobre Otávio Lessa.',
    objective: 'Voltar ao museu e descobrir a história de Otávio.',
    location: 'museum', unlock: { requires: ['M19'] },
    steps: [
      { kind: 'enter', id: 'm20-a', text: 'Volte ao Museu', poi: 'museum' },
      talk('m20-b', 'helena', [
        L('helena', 'Otávio Lessa trabalhou comigo por 30 anos. Ele desenhou os mapas mais bonitos do museu.'),
        L('helena', 'Uma construtora queria saber onde fica a Praia das Tartarugas para construir um resort lá.'),
        L('helena', 'Acho que ele escondeu a bússola para proteger as tartarugas! Ele não é um ladrão... está com medo.'),
      ]),
    ],
    reward: { money: 400, xp: 480, achievement: 'reviravolta' },
    completion: 'Entrar no museu e ouvir a revelação.',
    cutscene: [L('player', 'Então o Máscara Azul quer proteger as tartarugas! Precisamos encontrá-lo no Corcovado.')],
  },

  /* ============================ CAPÍTULO 5 ============================ */
  {
    id: 'M21', name: 'Trenzinho do Corcovado', chapter: 5, main: true, category: 'exploracao', difficulty: 3,
    description: 'O Corcovado e a Urca foram liberados. A Guia Lu leva os amigos ao topo.',
    objective: 'Pegar o trenzinho e chegar ao mirante.',
    location: 'train', unlock: { requires: ['M20'] },
    steps: [
      talk('m21-a', 'lu', [L('lu', 'Todos a bordo! O trenzinho sobe pela mata até o Cristo. Segurem firme!')]),
      goto('m21-b', 'Chegue ao mirante do Cristo Redentor', 'cristo', 30),
    ],
    reward: { money: 350, xp: 500 },
    completion: 'Falar com a guia e chegar ao topo.',
  },
  {
    id: 'M22', name: 'O Mirante', chapter: 5, main: true, category: 'quebra-cabeca', difficulty: 4,
    description: 'Três lunetas no mirante apontam para lugares diferentes. Uma delas tem um adesivo azul.',
    objective: 'Olhar pelas 3 lunetas e descobrir o próximo destino.',
    location: 'cristo', unlock: { requires: ['M21'] },
    steps: [
      {
        kind: 'collect', id: 'm22-a', text: 'Olhe pelas lunetas (3)',
        items: [{ ...at('cristo', -18, 20), label: 'Luneta da Lagoa' }, { ...at('cristo', 0, 24), label: 'Luneta do Maracanã' }, { ...at('cristo', 18, 20), label: 'Luneta do Pão de Açúcar (adesivo azul!)' }],
      },
      {
        kind: 'puzzle', id: 'm22-b', text: 'Para onde a luneta azul aponta?',
        question: 'A luneta com adesivo azul aponta para um morro em forma de pão, com um bondinho. Qual é o nome? (três palavras)',
        hints: ['Pão de ...', 'É doce!'],
      },
    ],
    reward: { money: 450, xp: 520 },
    completion: 'Usar as 3 lunetas e acertar o destino.',
  },
  {
    id: 'M23', name: 'Bondinho Parado', chapter: 5, main: true, category: 'resgate', difficulty: 4,
    description: 'O bondinho do Pão de Açúcar parou! Turistas estão esperando ajuda na estação.',
    objective: 'Chegar à estação, ajudar o operador e subir até o Pão de Açúcar.',
    location: 'cablecar', unlock: { requires: ['M22'] },
    steps: [
      goto('m23-a', 'Vá até a Estação do Bondinho', 'cablecar', 20),
      {
        kind: 'puzzle', id: 'm23-b', text: 'Reinicie o painel do bondinho',
        question: 'O painel pede a sequência: 2, 4, 8, 16, ?. Qual é o próximo número?',
        hints: ['Cada número é o dobro do anterior.'],
      },
      goto('m23-c', 'Suba até o Pão de Açúcar', 'sugarloaf', 40),
    ],
    reward: { money: 500, xp: 560, achievement: 'nas-alturas' },
    completion: 'Consertar o painel e chegar ao topo.',
    coopBonus: true,
  },
  {
    id: 'M24', name: 'Conversa no Forte', chapter: 5, main: true, category: 'npc', difficulty: 4,
    description: 'Do alto, os amigos avistam o chapéu azul no Forte da Ponta. É hora de conversar.',
    objective: 'Encontrar Otávio Lessa e convencê-lo a confiar no grupo.',
    location: 'fort', unlock: { requires: ['M23'] },
    steps: [
      goto('m24-a', 'Vá até o Forte da Ponta', 'fort', 20),
      talk('m24-b', 'otavio', [
        L('otavio', 'Vocês resolveram todas as minhas pistas... Eu esperava que alguém esperto fizesse isso.'),
        L('otavio', 'Sou Otávio Lessa. Escondi a bússola para que ninguém achasse a Praia das Tartarugas.'),
        L('player', 'A gente quer ajudar! A Dra. Helena pode pedir proteção oficial para a praia.'),
        L('otavio', 'Se vocês abrirem o cofre comigo, eu entrego a bússola. A senha é a soma dos anos que trabalhei no museu com a idade do Seu Carlinhos no estádio.'),
      ]),
      {
        kind: 'puzzle', id: 'm24-c', text: 'Abra o cofre',
        question: 'Otávio trabalhou 30 anos no museu. Seu Carlinhos trabalha há 40 anos no estádio. Qual a soma?',
        hints: ['30 + 40'],
      },
    ],
    reward: { money: 600, xp: 650 },
    completion: 'Conversar com Otávio e abrir o cofre.',
  },
  {
    id: 'M25', name: 'Festa na Orla', chapter: 5, main: true, category: 'evento', difficulty: 3,
    description: 'A bússola volta ao museu e a Praia das Tartarugas vira área protegida! Hora de comemorar.',
    objective: 'Levar a bússola ao museu e ir à festa de encerramento na praia.',
    location: 'beach', unlock: { requires: ['M24'] },
    steps: [
      { kind: 'deliver', id: 'm25-a', text: 'Leve a Bússola do Navegador até o museu', from: at('fort'), to: at('museum'), timeLimit: 420 },
      talk('m25-b', 'helena', [
        L('helena', 'A Bússola do Navegador está de volta! E a prefeitura acabou de proteger a Praia das Tartarugas.'),
        L('helena', 'Otávio vai voltar a trabalhar no museu. Tudo graças a vocês três!'),
      ]),
      goto('m25-c', 'Vá para a festa na praia', 'beach', 30),
    ],
    reward: { money: 1000, xp: 1000, items: ['shirt-detective'], achievement: 'misterio-resolvido' },
    completion: 'Entregar a bússola, falar com a Dra. Helena e chegar à festa.',
    coopBonus: true,
    cutscene: [
      L('player', 'Melhores férias de todas!'),
      L('otavio', 'Obrigado, jovens detetives. A cidade é de vocês — continuem explorando!'),
    ],
  },
];

/* ============================ SECUNDÁRIAS ============================ */
export const SIDE_MISSIONS: Mission[] = [
  {
    id: 'S01', name: 'Açaí Expresso', chapter: 1, main: false, category: 'entrega', difficulty: 1,
    description: 'Seu Didi precisa entregar açaí no condomínio antes que derreta.',
    objective: 'Levar o açaí do quiosque até o condomínio em 90 segundos.',
    location: 'kiosk', unlock: { requires: ['M02'] },
    steps: [{ kind: 'deliver', id: 's01-a', text: 'Entregue o açaí no condomínio', from: at('kiosk'), to: at('condo', 0, 30), timeLimit: 90 }],
    reward: { money: 120, xp: 60 },
    completion: 'Entregar dentro do tempo.',
  },
  {
    id: 'S02', name: 'Recorde no Fliperama', chapter: 1, main: false, category: 'esporte', difficulty: 2,
    description: 'Lia desafia vocês a passar de 500 pontos no Pixel Corredor.',
    objective: 'Fazer 500 pontos no minigame do fliperama.',
    location: 'arcade', unlock: { requires: ['M02'] },
    steps: [
      { kind: 'enter', id: 's02-a', text: 'Entre no Fliperama Pixel Praia', poi: 'arcade' },
      { kind: 'minigame', id: 's02-b', text: 'Faça 500 pontos no Pixel Corredor', game: 'arcade-runner', target: 500 },
    ],
    reward: { money: 150, xp: 80, achievement: 'gamer' },
    completion: 'Atingir 500 pontos.',
  },
  {
    id: 'S03', name: 'Futevôlei na Areia', chapter: 1, main: false, category: 'esporte', difficulty: 2,
    description: 'A turma da praia precisa de mais um para o futevôlei.',
    objective: 'Fazer 15 toques seguidos sem deixar a bola cair.',
    location: 'beach', unlock: { requires: ['M02'] },
    steps: [
      goto('s03-a', 'Vá até a rede de futevôlei', 'beach', 12, 80, 15),
      { kind: 'minigame', id: 's03-b', text: 'Faça 15 toques seguidos', game: 'footvolley', target: 15 },
    ],
    reward: { money: 140, xp: 90 },
    completion: 'Atingir 15 toques.',
    coopBonus: true,
  },
  {
    id: 'S04', name: 'Livros Perdidos', chapter: 2, main: false, category: 'entrega', difficulty: 2,
    description: 'A Biblioteca Real emprestou livros raros ao museu.',
    objective: 'Levar os livros da biblioteca ao museu.',
    location: 'library', unlock: { requires: ['M06'] },
    steps: [{ kind: 'deliver', id: 's04-a', text: 'Leve os livros ao museu', from: at('library'), to: at('museum', 0, 20), timeLimit: 120 }],
    reward: { money: 180, xp: 120 },
    completion: 'Entregar dentro do tempo.',
  },
  {
    id: 'S05', name: 'Roda de Samba', chapter: 2, main: false, category: 'evento', difficulty: 2,
    description: 'Ajude a organizar uma roda de samba sob os arcos.',
    objective: 'Recolher os instrumentos e montar a roda.',
    location: 'arcs', unlock: { requires: ['M06'] },
    steps: [
      { kind: 'collect', id: 's05-a', text: 'Recolha os instrumentos (3)', items: [{ ...at('arcs', -30, 25), label: 'Pandeiro' }, { ...at('arcs', 0, 30), label: 'Cavaquinho' }, { ...at('arcs', 30, 25), label: 'Surdo' }] },
      goto('s05-b', 'Leve tudo para o centro dos arcos', 'arcs', 10),
    ],
    reward: { money: 220, xp: 140 },
    completion: 'Coletar e levar os 3 instrumentos.',
  },
  {
    id: 'S06', name: 'Corrida dos Bondes', chapter: 2, main: false, category: 'corrida', difficulty: 3,
    description: 'Uma corrida amistosa de carros pelas ruas do Centro (respeitando o trajeto!).',
    objective: 'Completar o circuito do Centro dirigindo.',
    location: 'arcs', unlock: { requires: ['M06'] },
    steps: [
      {
        kind: 'race', id: 's06-a', text: 'Complete o circuito', vehicle: 'car', timeLimit: 90,
        checkpoints: [{ x: 150, z: -300 }, { x: 150, z: -450 }, { x: 440, z: -450 }, { x: 440, z: -300 }, { x: 300, z: -300 }],
      },
    ],
    reward: { money: 300, xp: 160 },
    completion: 'Terminar dentro do tempo.',
  },
  {
    id: 'S07', name: 'Volta da Lagoa', chapter: 3, main: false, category: 'esporte', difficulty: 3,
    description: 'Capitão Tito desafia: uma volta correndo em torno da Lagoa.',
    objective: 'Dar a volta na Lagoa a pé dentro do tempo.',
    location: 'lagoon', unlock: { requires: ['M11'] },
    steps: [
      {
        kind: 'race', id: 's07-a', text: 'Volta completa a pé', vehicle: 'foot', timeLimit: 180,
        checkpoints: [at('lagoon', 0, -135), at('lagoon', -135, 0), at('lagoon', 0, 135), at('lagoon', 135, 0)],
      },
    ],
    reward: { money: 220, xp: 200 },
    completion: 'Passar pelos 4 pontos no tempo.',
    coopBonus: true,
  },
  {
    id: 'S08', name: 'Piquenique no Parque', chapter: 3, main: false, category: 'entrega', difficulty: 2,
    description: 'Leve a cesta de piquenique do restaurante para a família no parque.',
    objective: 'Entregar a cesta no Parque das Palmeiras.',
    location: 'park', unlock: { requires: ['M11'] },
    steps: [{ kind: 'deliver', id: 's08-a', text: 'Leve a cesta até o parque', from: at('restaurant'), to: at('park'), timeLimit: 240 }],
    reward: { money: 200, xp: 150 },
    completion: 'Entregar no tempo.',
  },
  {
    id: 'S09', name: 'Fotógrafo da Lagoa', chapter: 3, main: false, category: 'exploracao', difficulty: 2,
    description: 'Bia quer fotos novas para uma exposição.',
    objective: 'Fotografar 4 lugares bonitos.',
    location: 'lagoon', unlock: { requires: ['M11'] },
    steps: [
      { kind: 'collect', id: 's09-a', text: 'Tire fotos nos pontos marcados (4)', items: [
        { ...at('lagoon', 100, -100), label: 'Foto: pôr do sol' }, { ...at('park'), label: 'Foto: palmeiras' },
        { ...at('boathouse', 10, 0), label: 'Foto: barcos' }, { x: -480, z: 380, label: 'Foto: morro Dois Irmãos' },
      ] },
      talk('s09-b', 'bia', [L('bia', 'Que fotos lindas! Vão para a exposição com o nome de vocês!')]),
    ],
    reward: { money: 240, xp: 180 },
    completion: 'Tirar as 4 fotos e entregar para a Bia.',
  },
  {
    id: 'S10', name: 'Rei da Embaixadinha', chapter: 4, main: false, category: 'esporte', difficulty: 3,
    description: 'Desafio de embaixadinhas no gramado do estádio.',
    objective: 'Fazer 25 embaixadinhas.',
    location: 'stadium', unlock: { requires: ['M16'] },
    steps: [{ kind: 'minigame', id: 's10-a', text: 'Faça 25 embaixadinhas', game: 'keepy-uppy', target: 25 }],
    reward: { money: 260, xp: 220, achievement: 'craque' },
    completion: 'Atingir 25 toques.',
  },
  {
    id: 'S11', name: 'Entrega de Ingressos', chapter: 4, main: false, category: 'entrega', difficulty: 3,
    description: 'Os ingressos do clássico ficaram no shopping! Leve-os ao estádio.',
    objective: 'Levar os ingressos do shopping ao Maracanã.',
    location: 'mall', unlock: { requires: ['M16'] },
    steps: [{ kind: 'deliver', id: 's11-a', text: 'Leve os ingressos ao estádio', from: at('mall'), to: at('stadium', 0, 60), timeLimit: 200 }],
    reward: { money: 300, xp: 220 },
    completion: 'Entregar no tempo.',
  },
  {
    id: 'S12', name: 'Cachorrinho Perdido', chapter: 4, main: false, category: 'resgate', difficulty: 2,
    description: 'O cachorro do Seu Carlinhos fugiu durante o apagão.',
    objective: 'Seguir os latidos e encontrar o cachorro.',
    location: 'stadium', unlock: { requires: ['M17'] },
    steps: [
      { kind: 'collect', id: 's12-a', text: 'Siga os latidos (3)', items: [{ x: -440, z: -220, label: 'Latido' }, { x: -500, z: -160, label: 'Latido' }, { x: -420, z: -130, label: 'Cachorro Pipoca!' }] },
      talk('s12-b', 'carlinhos', [L('carlinhos', 'Pipoca! Obrigado, meninos! Ele adora vocês.')]),
    ],
    reward: { money: 220, xp: 200 },
    completion: 'Encontrar o cachorro e devolvê-lo.',
  },
  {
    id: 'S13', name: 'Volta Completa', chapter: 5, main: false, category: 'corrida', difficulty: 4,
    description: 'A grande corrida pela cidade inteira!',
    objective: 'Passar por todos os bairros dirigindo.',
    location: 'beach', unlock: { requires: ['M21'] },
    steps: [
      {
        kind: 'race', id: 's13-a', text: 'Volta pela cidade', vehicle: 'car', timeLimit: 330,
        checkpoints: [{ x: 150, z: 352 }, { x: 440, z: 40 }, { x: 440, z: -450 }, { x: -150, z: -450 }, { x: -560, z: -100 }, { x: -560, z: 352 }, { x: 0, z: 352 }],
      },
    ],
    reward: { money: 800, xp: 500, achievement: 'piloto' },
    completion: 'Terminar dentro do tempo.',
    coopBonus: true,
  },
  {
    id: 'S14', name: 'Guia Turístico', chapter: 5, main: false, category: 'exploracao', difficulty: 3,
    description: 'A Guia Lu pede ajuda para montar um roteiro dos cartões-postais.',
    objective: 'Visitar os 6 marcos da cidade.',
    location: 'train', unlock: { requires: ['M21'] },
    steps: [
      { kind: 'collect', id: 's14-a', text: 'Visite os marcos (6)', items: [
        { ...at('cristo', 0, 20), label: 'Cristo Redentor' }, { ...at('cablecar'), label: 'Pão de Açúcar (estação)' },
        { ...at('stadium', 0, 70), label: 'Maracanã' }, { ...at('beach'), label: 'Copacabana' },
        { ...at('lagoon', 0, 125), label: 'Lagoa' }, { ...at('arcs', 0, 12), label: 'Arcos da Lapa' },
      ] },
      talk('s14-b', 'lu', [L('lu', 'Roteiro perfeito! Vocês já são guias oficiais da cidade.')]),
    ],
    reward: { money: 600, xp: 450, items: ['cap-black'], achievement: 'guia-oficial' },
    completion: 'Visitar os 6 marcos e falar com a Guia Lu.',
  },
  {
    id: 'S15', name: 'Mestre dos Códigos', chapter: 5, main: false, category: 'quebra-cabeca', difficulty: 5,
    description: 'Otávio deixou um último desafio para os melhores detetives.',
    objective: 'Resolver o enigma final do cartógrafo.',
    location: 'museum', unlock: { requires: ['M25'] },
    steps: [
      { kind: 'enter', id: 's15-a', text: 'Vá ao museu', poi: 'museum' },
      {
        kind: 'puzzle', id: 's15-b', text: 'Enigma do cartógrafo',
        question: 'Tenho cidades, mas não tenho casas. Tenho rios, mas não tenho água. Tenho estradas, mas nenhum carro. O que sou eu?',
        hints: ['Otávio desenhava isso.', 'Começa com M.'],
      },
    ],
    reward: { money: 700, xp: 600, items: ['glasses-round'], achievement: 'mestre-dos-codigos' },
    completion: 'Acertar o enigma.',
  },
];

export const ALL_MISSIONS: Mission[] = [...MAIN_MISSIONS, ...SIDE_MISSIONS];
export const missionById = (id: string) => ALL_MISSIONS.find((m) => m.id === id);

/** O capítulo liberado é definido pelas missões principais concluídas. */
export const CHAPTER_UNLOCKED_BY: Record<number, string | null> = { 1: null, 2: 'M05', 3: 'M10', 4: 'M15', 5: 'M20' };

export function currentChapter(completed: Set<string> | string[]): number {
  const done = completed instanceof Set ? completed : new Set(completed);
  let ch = 1;
  for (const c of [2, 3, 4, 5]) if (done.has(CHAPTER_UNLOCKED_BY[c]!)) ch = c;
  return ch;
}

export function isMissionAvailable(m: Mission, completed: Set<string>, level: number): boolean {
  if (completed.has(m.id)) return false;
  if (m.chapter > currentChapter(completed)) return false;
  if ((m.unlock.minLevel ?? 1) > level) return false;
  return m.unlock.requires.every((r) => completed.has(r));
}
