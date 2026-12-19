/** Catálogo de roupas, acessórios e veículos. Preços em R$V (Real Virtual). */

export type Slot = 'shirt' | 'pants' | 'shoes' | 'hat' | 'glasses' | 'backpack' | 'accessory' | 'hair';

export interface ItemDef {
  id: string;
  name: string;
  slot: Slot;
  price: number;
  /** cor principal e, opcionalmente, secundária (listras, detalhes) */
  color: string;
  color2?: string;
  /** variação de forma (para cabelos: estilo) */
  variant?: string;
  /** nível mínimo do jogador */
  minLevel?: number;
}

export const ITEMS: ItemDef[] = [
  // Camisetas (uniformes fictícios)
  { id: 'shirt-red-classic', name: 'Camisa Vermelha Clássica', slot: 'shirt', price: 0, color: '#c8102e', color2: '#ffffff' },
  { id: 'shirt-redblack-stripes', name: 'Camisa Listrada Rubro-Negra', slot: 'shirt', price: 0, color: '#1a1a1a', color2: '#c8102e', variant: 'stripes' },
  { id: 'shirt-black-gold', name: 'Camisa Preta Dourada', slot: 'shirt', price: 0, color: '#151515', color2: '#d4a017' },
  { id: 'shirt-sky', name: 'Camiseta Céu de Verão', slot: 'shirt', price: 120, color: '#5bc0eb' },
  { id: 'shirt-green-tropical', name: 'Camiseta Tropical', slot: 'shirt', price: 180, color: '#2a9d8f', color2: '#f4d35e', variant: 'stripes' },
  { id: 'shirt-white-wave', name: 'Camiseta Onda Branca', slot: 'shirt', price: 150, color: '#f5f5f5', color2: '#3d9be9' },
  { id: 'shirt-orange-sunset', name: 'Camiseta Pôr do Sol', slot: 'shirt', price: 220, color: '#f77f00' },
  { id: 'shirt-purple-neon', name: 'Camiseta Neon Roxa', slot: 'shirt', price: 350, color: '#7b2cbf', color2: '#00f5d4', minLevel: 3 },
  { id: 'shirt-detective', name: 'Jaqueta de Detetive', slot: 'shirt', price: 600, color: '#8d6e4f', color2: '#3b2a1a', variant: 'jacket', minLevel: 5 },
  // Calças e bermudas
  { id: 'shorts-black', name: 'Bermuda Preta', slot: 'pants', price: 0, color: '#1b1b1b' },
  { id: 'shorts-navy', name: 'Bermuda Azul-Marinho', slot: 'pants', price: 0, color: '#1d3557' },
  { id: 'shorts-beach', name: 'Bermuda de Praia Floral', slot: 'pants', price: 140, color: '#06d6a0', color2: '#ffd166', variant: 'shorts' },
  { id: 'jeans-blue', name: 'Calça Jeans', slot: 'pants', price: 200, color: '#3a5a8c', variant: 'long' },
  { id: 'pants-cargo', name: 'Calça Cargo Explorador', slot: 'pants', price: 280, color: '#6b705c', variant: 'long', minLevel: 4 },
  // Tênis
  { id: 'sneaker-white', name: 'Tênis Branco', slot: 'shoes', price: 0, color: '#f0f0f0' },
  { id: 'sneaker-black', name: 'Tênis Preto', slot: 'shoes', price: 0, color: '#202020' },
  { id: 'sneaker-red', name: 'Tênis Vermelho', slot: 'shoes', price: 0, color: '#d62828' },
  { id: 'sneaker-neon', name: 'Tênis Neon Veloz', slot: 'shoes', price: 400, color: '#b8f2e6', color2: '#ff006e', minLevel: 2 },
  { id: 'sneaker-gold', name: 'Tênis Dourado Campeão', slot: 'shoes', price: 900, color: '#d4a017', minLevel: 8 },
  // Bonés e chapéus
  { id: 'cap-red', name: 'Boné Vermelho', slot: 'hat', price: 90, color: '#c1121f' },
  { id: 'cap-blue', name: 'Boné Azul', slot: 'hat', price: 90, color: '#0077b6' },
  { id: 'cap-black', name: 'Boné Preto Aba Reta', slot: 'hat', price: 130, color: '#111111', color2: '#d4a017' },
  { id: 'hat-bucket', name: 'Chapéu de Pescador', slot: 'hat', price: 160, color: '#e9c46a', variant: 'bucket' },
  // Óculos
  { id: 'glasses-sun', name: 'Óculos de Sol', slot: 'glasses', price: 110, color: '#111111' },
  { id: 'glasses-round', name: 'Óculos Redondos de Investigador', slot: 'glasses', price: 250, color: '#7f5539', minLevel: 3 },
  // Mochilas
  { id: 'backpack-blue', name: 'Mochila Azul', slot: 'backpack', price: 180, color: '#277da1' },
  { id: 'backpack-explorer', name: 'Mochila do Explorador', slot: 'backpack', price: 420, color: '#606c38', color2: '#dda15e', minLevel: 4 },
  // Acessórios
  { id: 'wristband-black', name: 'Pulseira Preta', slot: 'accessory', price: 0, color: '#111111' },
  { id: 'watch-sport', name: 'Relógio Esportivo', slot: 'accessory', price: 300, color: '#2ec4b6' },
  { id: 'necklace-shell', name: 'Colar de Conchas', slot: 'accessory', price: 140, color: '#f1faee' },
  // Cortes de cabelo (barbearia no shopping)
  { id: 'hair-wavy', name: 'Corte Ondulado', slot: 'hair', price: 60, color: '#2b1a10', variant: 'wavy' },
  { id: 'hair-short', name: 'Corte Curto', slot: 'hair', price: 60, color: '#24160c', variant: 'short' },
  { id: 'hair-curly-top', name: 'Cacheado com Degradê', slot: 'hair', price: 80, color: '#3a2213', variant: 'curly-top' },
  { id: 'hair-buzz', name: 'Máquina Zero', slot: 'hair', price: 50, color: '#1d120a', variant: 'buzz' },
  { id: 'hair-spiky', name: 'Espetado', slot: 'hair', price: 90, color: '#2b1a10', variant: 'spiky' },
  { id: 'hair-blond-tips', name: 'Pontas Descoloridas', slot: 'hair', price: 150, color: '#e9c46a', variant: 'curly-top', minLevel: 3 },
];

export const itemById = (id: string) => ITEMS.find((i) => i.id === id);

/* ---------------------------- Veículos ---------------------------- */

export type VehicleClass = 'popular' | 'sport' | 'moto';

export interface VehicleDef {
  id: string;
  name: string;
  cls: VehicleClass;
  price: number;
  maxSpeed: number; // m/s
  accel: number; // m/s²
  handling: number; // 0..1
  seats: number;
  defaultColor: string;
  minLevel?: number;
}

export const VEHICLES: VehicleDef[] = [
  { id: 'car-bolinha', name: 'Bolinha 1.0', cls: 'popular', price: 2500, maxSpeed: 24, accel: 6, handling: 0.6, seats: 4, defaultColor: '#e9c46a' },
  { id: 'car-praiano', name: 'Praiano Hatch', cls: 'popular', price: 4200, maxSpeed: 27, accel: 7, handling: 0.65, seats: 4, defaultColor: '#2a9d8f' },
  { id: 'car-trilheiro', name: 'Trilheiro SUV', cls: 'popular', price: 6800, maxSpeed: 28, accel: 6.5, handling: 0.55, seats: 4, defaultColor: '#264653', minLevel: 3 },
  { id: 'car-relampago', name: 'Relâmpago GT', cls: 'sport', price: 15000, maxSpeed: 38, accel: 11, handling: 0.75, seats: 2, defaultColor: '#d62828', minLevel: 5 },
  { id: 'car-tubarao', name: 'Tubarão RS', cls: 'sport', price: 24000, maxSpeed: 42, accel: 12.5, handling: 0.8, seats: 2, defaultColor: '#3a86ff', minLevel: 8 },
  { id: 'moto-zigue', name: 'Zigue 150', cls: 'moto', price: 1800, maxSpeed: 26, accel: 8, handling: 0.85, seats: 2, defaultColor: '#f77f00' },
  { id: 'moto-trovao', name: 'Trovão 600', cls: 'moto', price: 9000, maxSpeed: 36, accel: 11, handling: 0.9, seats: 2, defaultColor: '#111111', minLevel: 6 },
];

export const vehicleById = (id: string) => VEHICLES.find((v) => v.id === id);

export const PAINT_COLORS = ['#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#3a86ff', '#7b2cbf', '#111111', '#f1faee', '#ff006e', '#06d6a0'];
export const WHEEL_STYLES = [
  { id: 'std', name: 'Padrão', price: 0 },
  { id: 'sport', name: 'Esportiva', price: 400 },
  { id: 'gold', name: 'Dourada', price: 900 },
  { id: 'neon', name: 'Neon', price: 1200 },
];
export const PAINT_PRICE = 300;
export const REPAIR_PRICE_PER_DAMAGE = 8; // R$V por ponto de dano (0..100)
