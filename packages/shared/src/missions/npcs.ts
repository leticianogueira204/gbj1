import type { NpcDef } from './types';

/** Personagens secundários (fixos no mapa). */
export const NPCS: NpcDef[] = [
  { id: 'jorge', name: 'Seu Jorge (porteiro)', x: 82, z: 150, color: '#264653', role: 'Porteiro do condomínio, conhece todo mundo.' },
  { id: 'didi', name: 'Seu Didi', x: 300, z: 362, color: '#e76f51', role: 'Dono do quiosque, contador de histórias.' },
  { id: 'neide', name: 'Dona Neide', x: 40, z: 80, color: '#6a4c93', role: 'Mecânica da Garagem dos Amigos.' },
  { id: 'lia', name: 'Lia do Fliperama', x: 350, z: 255, color: '#ff006e', role: 'Gerente do fliperama, campeã de jogos.' },
  { id: 'helena', name: 'Dra. Helena', x: 380, z: -380, color: '#1d3557', role: 'Curadora do Museu da Memória Carioca.' },
  { id: 'tito', name: 'Capitão Tito', x: -230, z: 232, color: '#2a9d8f', role: 'Instrutor do Clube de Remo da Lagoa.' },
  { id: 'carlinhos', name: 'Seu Carlinhos', x: -360, z: -280, color: '#f4a261', role: 'Zelador do estádio há 40 anos.' },
  { id: 'lu', name: 'Guia Lu', x: -40, z: -125, color: '#80b918', role: 'Guia turística do trenzinho do Corcovado.' },
  { id: 'otavio', name: '???', x: 420, z: 395, color: '#3a86ff', role: 'Figura misteriosa de chapéu azul.' },
  { id: 'bia', name: 'Bia Fotógrafa', x: -300, z: 260, color: '#ffb703', role: 'Fotógrafa que registra a cidade.' },
];

export const npcById = (id: string) => NPCS.find((n) => n.id === id);
