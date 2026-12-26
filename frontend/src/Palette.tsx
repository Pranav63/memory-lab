import { useMemo, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { BookOpen, Bookmark, Clock3, CornerDownLeft, Search, Sparkles } from 'lucide-react';
import { Modal } from './components';
import type { Answer, Finding, Source } from './types';

type Entry = {key: string; icon: ReactNode; name: string; note: string; run: () => void};
type Props = {tabs: {name: string; icon: ReactNode}[]; sources: Source[]; findings: Finding[]; history: Answer[]; close: () => void; go: (tab: string) => void; read: (source: Source) => void; recall: (answer: Answer) => void; ask: (question: string) => void};

export default function Palette({tabs, sources, findings, history, close, go, read, recall, ask}: Props) {
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const entries = useMemo<Entry[]>(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean), has = (text: string) => words.every(w => text.toLowerCase().includes(w));
    const tools = tabs.filter(t => has(t.name)).map(t => ({key: t.name, icon: t.icon, name: t.name, note: 'Go to', run: () => go(t.name)}));
    const past = history.filter((h, i) => history.findIndex(o => o.question === h.question) === i);
    return [
      ...(query ? tools : []),
      ...sources.filter(s => has(s.title + ' ' + s.text)).slice(0, 5).map(s => ({key: s.id, icon: <BookOpen size={17}/>, name: s.title, note: 'Source', run: () => read(s)})),
      ...(query ? findings.filter(f => has(f.text)).slice(0, 4).map(f => ({key: f.id, icon: <Bookmark size={17}/>, name: f.text, note: 'Finding', run: () => {const s = sources.find(s => s.id === f.source_id); if (s) read(s); else go('Memory');}})) : []),
      ...past.filter(h => has(h.question)).slice(0, query ? 4 : 2).map(h => ({key: h.id!, icon: <Clock3 size={17}/>, name: h.question, note: 'Earlier question', run: () => recall(h)})),
      ...(query ? [] : tools),
      ...(query.trim().length > 2 ? [{key: 'ask', icon: <Sparkles size={17}/>, name: query.trim(), note: 'Put this in the question box', run: () => ask(query.trim())}] : []),
    ];
  }, [query, sources, findings, history]);
  function keys(e: KeyboardEvent) {
    const move = {ArrowDown: 1, ArrowUp: -1}[e.key];
    if (move) {e.preventDefault(); const next = (at + move + entries.length) % entries.length; setAt(next); document.getElementById(`find-${next}`)?.scrollIntoView({block: 'nearest'});}
    if (e.key === 'Enter') {e.preventDefault(); entries[at]?.run();}
  }
  return <Modal title="Find anything" close={close} className="palette">
    <div className="search-control"><Search size={18}/><input autoFocus role="combobox" aria-label="Find anything" aria-expanded="true" aria-controls="find-list" aria-activedescendant={entries.length ? `find-${at}` : undefined} value={query} onChange={e => {setQuery(e.target.value); setAt(0);}} onKeyDown={keys} placeholder="A paper, a finding, an earlier question"/></div>
    <ul id="find-list" role="listbox" aria-label="Matches">{entries.map((e, i) => <li key={e.key} id={`find-${i}`} role="option" aria-selected={i === at} onPointerMove={() => setAt(i)} onClick={e.run}>{e.icon}<strong dir="auto">{e.name}</strong><small>{e.note}</small>{i === at && <CornerDownLeft size={15}/>}</li>)}</ul>
    {!entries.length && <p className="small-note">Nothing matches yet. Try fewer words.</p>}
  </Modal>;
}
