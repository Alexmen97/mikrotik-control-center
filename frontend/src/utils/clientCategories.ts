import { uiText } from '../i18n';
import {
  Network, Server, Monitor, Smartphone, Tv, Speaker, Camera, Printer,
  Gamepad2, Mic, Home, Cpu, HelpCircle, type LucideIcon,
} from 'lucide-react';

// Device categories (must match the backend's DEVICE_CATEGORIES)
export const CATEGORY_META: Record<string, { icon: LucideIcon; label: string }> = {
  network:           { icon: Network,    label: uiText('Network gear') },
  server:            { icon: Server,     label: uiText('Server / NAS') },
  computer:          { icon: Monitor,    label: uiText('Computer') },
  phone:             { icon: Smartphone, label: uiText('Phone / tablet') },
  tv:                { icon: Tv,         label: uiText('TV / streaming') },
  media:             { icon: Speaker,    label: uiText('AV / speaker') },
  camera:            { icon: Camera,     label: uiText('Camera') },
  printer:           { icon: Printer,    label: uiText('Printer') },
  'game-console':    { icon: Gamepad2,   label: uiText('Game console') },
  'voice-assistant': { icon: Mic,        label: uiText('Voice assistant') },
  'smart-home':      { icon: Home,       label: uiText('Smart home') },
  iot:               { icon: Cpu,        label: uiText('IoT device') },
  unknown:           { icon: HelpCircle, label: uiText('Unknown') },
};

/** Categories a user can pick when overriding (same order as the meta map). */
export const SELECTABLE_CATEGORIES = Object.keys(CATEGORY_META);
