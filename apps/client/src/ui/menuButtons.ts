import { Map as MapIcon, BookOpen, Backpack, Shirt, Car, MessageCircle, Trophy, User, Settings, type LucideIcon } from 'lucide-react';
import type { Menu } from '../state/store';

/** Menus principais: botões do HUD e abas no topo dos menus em tela cheia. */
export const MENU_BUTTONS: { id: Exclude<Menu, null>; icon: LucideIcon; label: string }[] = [
  { id: 'map', icon: MapIcon, label: 'Mapa' },
  { id: 'missions', icon: BookOpen, label: 'Missões' },
  { id: 'inventory', icon: Backpack, label: 'Itens' },
  { id: 'customize', icon: Shirt, label: 'Visual' },
  { id: 'garage', icon: Car, label: 'Garagem' },
  { id: 'friends', icon: MessageCircle, label: 'Amigos' },
  { id: 'ranking', icon: Trophy, label: 'Ranking' },
  { id: 'profile', icon: User, label: 'Perfil' },
  { id: 'settings', icon: Settings, label: 'Ajustes' },
];
