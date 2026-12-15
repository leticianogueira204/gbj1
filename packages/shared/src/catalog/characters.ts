/**
 * Os três protagonistas. A aparência é ORIGINAL e estilizada, apenas inspirada
 * em traços gerais das imagens de referência (tom de pele, cabelo, porte e cores
 * preferidas). Nenhuma foto é usada no jogo. Uniformes são fictícios, sem escudos
 * de clubes ou patrocinadores reais.
 *
 * Nomes de exibição podem ser alterados pelo administrador.
 */

export type CharacterId = 'g' | 'b' | 'j';

export interface Attributes {
  velocidade: number;
  resistencia: number;
  inteligencia: number;
  investigacao: number;
  esporte: number;
}

export type HairStyle = 'wavy' | 'short' | 'curly-top' | 'buzz' | 'spiky' | 'long';

export interface Appearance {
  skin: string;
  hairStyle: HairStyle;
  hairColor: string;
  shirt: string; // id do item
  pants: string;
  shoes: string;
  hat: string | null;
  glasses: string | null;
  backpack: string | null;
  accessory: string | null;
}

export interface CharacterDef {
  id: CharacterId;
  defaultName: string;
  nickname: string;
  personality: string;
  ability: { id: string; name: string; description: string };
  baseAppearance: Appearance;
}

export const BASE_ATTRIBUTES: Attributes = {
  velocidade: 5,
  resistencia: 5,
  inteligencia: 5,
  investigacao: 5,
  esporte: 5,
};

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'g',
    defaultName: 'Protagonista G',
    nickname: 'O Animado',
    personality:
      'Extrovertido e brincalhão, sempre com um sorriso enorme. Puxa conversa com todo mundo e descobre segredos conversando.',
    ability: {
      id: 'carisma',
      name: 'Papo Bom',
      description: 'NPCs revelam uma pista extra nos diálogos e os preços nas lojas ficam 5% menores.',
    },
    baseAppearance: {
      skin: '#c98e62',
      hairStyle: 'wavy',
      hairColor: '#2b1a10',
      shirt: 'shirt-red-classic',
      pants: 'shorts-black',
      shoes: 'sneaker-white',
      hat: null,
      glasses: null,
      backpack: null,
      accessory: 'wristband-black',
    },
  },
  {
    id: 'b',
    defaultName: 'Protagonista B',
    nickname: 'O Estrategista',
    personality:
      'Calmo, confiante e observador. Gosta de planejar antes de agir e é ótimo em resolver enigmas e códigos.',
    ability: {
      id: 'mente',
      name: 'Mente Afiada',
      description: 'Nos quebra-cabeças, recebe uma dica gratuita e mais tempo nos desafios com cronômetro.',
    },
    baseAppearance: {
      skin: '#b97c50',
      hairStyle: 'short',
      hairColor: '#24160c',
      shirt: 'shirt-redblack-stripes',
      pants: 'shorts-black',
      shoes: 'sneaker-black',
      hat: null,
      glasses: null,
      backpack: null,
      accessory: null,
    },
  },
  {
    id: 'j',
    defaultName: 'Protagonista J',
    nickname: 'O Atleta',
    personality:
      'Esportista e corajoso, sempre pronto para um desafio. Faz o "hang loose" para comemorar cada conquista.',
    ability: {
      id: 'arrancada',
      name: 'Arrancada',
      description: 'Corre 15% mais rápido e gasta menos energia em desafios esportivos e corridas a pé.',
    },
    baseAppearance: {
      skin: '#c48a5c',
      hairStyle: 'curly-top',
      hairColor: '#3a2213',
      shirt: 'shirt-black-gold',
      pants: 'shorts-navy',
      shoes: 'sneaker-red',
      hat: null,
      glasses: null,
      backpack: null,
      accessory: null,
    },
  },
];

export const characterById = (id: CharacterId) => CHARACTERS.find((c) => c.id === id)!;
