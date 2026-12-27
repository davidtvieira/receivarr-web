import { useCallback, useEffect, useState } from 'react';
import { applyTheme, onSystemChange, resolve, savedMode } from '../lib/themes.js';
import { onProfile, pushProfile } from '../lib/profile.js';
import { LS } from '../lib/storage.js';

// mode: 'system' (follow the device, the default) | 'light' | 'dark'. dark: what is showing now. toggle: pick the other one.
export function useTheme() {
  const [mode, setMode] = useState(savedMode);
  const [, bump] = useState(0);
  useEffect(() => {
    applyTheme(mode);
    if (mode !== 'system') return undefined;
    return onSystemChange(() => { applyTheme('system'); bump((n) => n + 1); });
  }, [mode]);
  useEffect(() => onProfile(() => setMode(savedMode())), []);   // picked on another device
  const dark = resolve(mode) === 'dark';
  const toggle = useCallback(() => { const n = dark ? 'light' : 'dark'; LS.set('mode', n); setMode(n); pushProfile(); }, [dark]);
  const set = useCallback((m) => { LS.set('mode', m); setMode(m); pushProfile(); }, []);
  return { mode, dark, theme: dark ? 'dark' : 'light', toggle, set };
}
