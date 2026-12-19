import type { Appearance } from '@gbj/shared';

/**
 * Visual de cada personagem da história, no mesmo estilo dos protagonistas, com roupas
 * que combinam com o trabalho de cada um (peças "npc:" não aparecem na loja).
 */
export const STORY_LOOKS: Record<string, Appearance> = {
  jorge: { skin: '#8d5524', hairStyle: 'buzz', hairColor: '#3b2a20', shirt: 'npc:#264653:#e9c46a:polo', pants: 'npc:#2b2d42::long', shoes: 'sneaker-black', hat: 'npc:#264653:#e9c46a', glasses: null, backpack: null, accessory: 'watch-sport' },
  didi: { skin: '#c68642', hairStyle: 'short', hairColor: '#9e9e9e', shirt: 'npc:#e76f51:#ffd166:stripes', pants: 'npc:#2a9d8f:#ffd166:shorts', shoes: 'npc:#f4a261', hat: 'npc:#f1faee::bucket', glasses: null, backpack: null, accessory: 'necklace-shell' },
  neide: { skin: '#a0522d', hairStyle: 'long', hairColor: '#2b1a10', shirt: 'npc:#f1faee:#3d5a80:overalls', pants: 'npc:#3d5a80::long', shoes: 'sneaker-black', hat: null, glasses: null, backpack: null, accessory: 'wristband-black' },
  lia: { skin: '#f1c27d', hairStyle: 'spiky', hairColor: '#7b2cbf', shirt: 'npc:#ff006e:#00f5d4', pants: 'jeans-blue', shoes: 'sneaker-neon', hat: null, glasses: null, backpack: null, accessory: 'watch-sport' },
  helena: { skin: '#e0ac69', hairStyle: 'long', hairColor: '#cfcfcf', shirt: 'npc:#1d3557:#f1faee:jacket', pants: 'npc:#22223b::long', shoes: 'sneaker-black', hat: null, glasses: 'glasses-round', backpack: null, accessory: null },
  tito: { skin: '#8d5524', hairStyle: 'buzz', hairColor: '#d9d9d9', shirt: 'npc:#f8f9fa:#1d3557:stripes', pants: 'npc:#1d3557', shoes: 'sneaker-white', hat: 'npc:#f8f9fa:#1d3557', glasses: null, backpack: null, accessory: 'watch-sport' },
  carlinhos: { skin: '#a0522d', hairStyle: 'buzz', hairColor: '#e0e0e0', shirt: 'npc:#f4a261:#6c584c:polo', pants: 'npc:#6c584c::long', shoes: 'sneaker-black', hat: null, glasses: null, backpack: null, accessory: null },
  lu: { skin: '#c68642', hairStyle: 'long', hairColor: '#3a2213', shirt: 'npc:#80b918:#ffffff:polo', pants: 'npc:#c9b37e', shoes: 'sneaker-white', hat: 'npc:#80b918::bucket', glasses: null, backpack: 'backpack-blue', accessory: null },
  otavio: { skin: '#e0ac69', hairStyle: 'buzz', hairColor: '#bdbdbd', shirt: 'npc:#3a86ff:#1d3557:jacket', pants: 'npc:#1d3557::long', shoes: 'sneaker-black', hat: 'cap-blue', glasses: 'glasses-round', backpack: null, accessory: null },
  bia: { skin: '#ffdbac', hairStyle: 'long', hairColor: '#6b3e26', shirt: 'npc:#ffb703:#fb8500', pants: 'jeans-blue', shoes: 'sneaker-white', hat: null, glasses: 'glasses-sun', backpack: 'backpack-explorer', accessory: null },
};

