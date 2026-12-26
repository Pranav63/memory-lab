import { Check } from 'lucide-react';
import { Modal } from './components';

export const THEMES = [
  {id: 'lagoon', name: 'Lagoon', description: 'Blue-grey desk, yellow marker'},
  {id: 'iris', name: 'Iris', description: 'Violet desk, pink marker'},
  {id: 'ember', name: 'Ember', description: 'Clay desk, orange marker'},
] as const;
export const MODES = [['auto', 'Match system'], ['day', 'Day'], ['night', 'Night']] as const;
export type Look = {theme: typeof THEMES[number]['id']; mode: typeof MODES[number][0]; motion: boolean; collapsed: boolean};

export function readLook(): Look {
  let saved: Partial<Look> = {};
  try {saved = JSON.parse(localStorage.getItem('memorylab.look') || '{}') || {};} catch { /* Appearance still works when browser storage is disabled. */ }
  return {theme: THEMES.find(t => t.id === saved.theme)?.id ?? 'lagoon', mode: MODES.find(m => m[0] === saved.mode)?.[0] ?? 'auto', motion: saved.motion !== false, collapsed: saved.collapsed === true};
}

export default function Appearance({look, change, close}: {look: Look; change: (next: Partial<Look>) => void; close: () => void}) {
  return <Modal title="Appearance" close={close} className="appearance-modal">
    <div className="theme-options" role="group" aria-label="Colour theme">{THEMES.map(t => <button key={t.id} aria-label={`${t.name} theme`} aria-pressed={look.theme === t.id} className="theme-option" onClick={() => change({theme: t.id})}>
      <span className="theme-desk" data-theme={t.id} aria-hidden="true"><i/><i/></span><span><strong>{t.name}{look.theme === t.id && <Check size={15}/>}</strong><small>{t.description}</small></span></button>)}</div>
    <div className="segmented" role="group" aria-label="Light">{MODES.map(([id, name]) => <button key={id} aria-pressed={look.mode === id} onClick={() => change({mode: id})}>{name}</button>)}</div>
    <label className="switch-row"><span><strong>Decorative motion</strong><small>Pages sliding on the desk and gentle transitions. Your system’s reduced-motion setting always wins.</small></span><input type="checkbox" role="switch" aria-label="Decorative motion" checked={look.motion} onChange={e => change({motion: e.target.checked})}/></label>
    <p className="small-note">Remembered in this browser.</p>
  </Modal>;
}
