export const HOME = 'https://web.whatsapp.com/';
export const trusted = (address: string): boolean => {
  try {
    const u = new URL(address);
    return u.protocol === 'https:' && !u.username && !u.password && u.origin === 'https://web.whatsapp.com';
  } catch {
    return false;
  }
};

export function externalURL(address: string): URL | null {
  try {
    const u = new URL(address);
    if (
      (u.protocol === 'https:' || u.protocol === 'http:') &&
      !u.username &&
      !u.password &&
      !trusted(address)
    )
      return u;
  } catch {
    /* malformed URL */
  }
  return null;
}

export type Theme = 'light' | 'dark' | 'system';
export interface Preferences {
  theme: Theme;
  notifications: boolean;
  closeToTray: boolean;
  minimiseToTray: boolean;
  microphone: boolean;
  camera: boolean;
  zoom: number;
}
export const defaults: Preferences = {
  theme: 'system',
  notifications: true,
  closeToTray: false,
  minimiseToTray: false,
  microphone: false,
  camera: false,
  zoom: 100,
};
export function sanitise(raw: unknown): Preferences {
  const next = { ...defaults };
  if (!raw || typeof raw !== 'object') return next;
  const data = raw as Record<string, unknown>;
  for (const key of ['notifications', 'closeToTray', 'minimiseToTray', 'microphone', 'camera'] as const) {
    const value = data[key];
    if (typeof value === 'boolean') next[key] = value;
  }
  if (data.theme === 'light' || data.theme === 'dark') next.theme = data.theme;
  if (typeof data.zoom === 'number' && Number.isFinite(data.zoom))
    next.zoom = Math.min(150, Math.max(75, Math.round(data.zoom)));
  return next;
}

export function permitted(prefs: Preferences, permission: string, types: string[] = []): boolean {
  switch (permission) {
    case 'notifications':
      return prefs.notifications;
    case 'media':
      return (
        types.length > 0 &&
        types.every((t) => (t === 'audio' ? prefs.microphone : t === 'video' && prefs.camera))
      );
    case 'clipboard-sanitized-write':
    case 'fullscreen':
    case 'persistent-storage':
    case 'background-sync':
    case 'screen-wake-lock':
      return true;
    default:
      return false;
  }
}
