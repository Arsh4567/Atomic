import {
  Candy,
  Cannabis,
  Cigarette,
  Dices,
  EyeOff,
  Gamepad2,
  Moon,
  PenLine,
  Pill,
  ShoppingBag,
  Smartphone,
  Wine,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { QuitTargetId } from '../../types';

export const QUIT_ICONS: Record<QuitTargetId, LucideIcon> = {
  scrolling: Smartphone,
  gaming: Gamepad2,
  latenight: Moon,
  adult: EyeOff,
  nicotine: Cigarette,
  junkfood: Candy,
  caffeine: Zap,
  gambling: Dices,
  shopping: ShoppingBag,
  cannabis: Cannabis,
  alcohol: Wine,
  drugs: Pill,
  custom: PenLine,
};
