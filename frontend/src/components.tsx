import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { cover, KINDS } from './pages';
import type { Cover } from './pages';
import type { Source } from './types';

export function Disclosure({title, open, children}: {title: string; open?: boolean; children: ReactNode}) {
  return <details className="disclosure" open={open}><summary>{title}<ChevronDown size={16}/></summary><div>{children}</div></details>;
}

export function Modal({title, close, children, className = ''}: {title: string; close: () => void; children: ReactNode; className?: string}) {
  const ref = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {ref.current?.showModal(); return () => {if (timer.current) clearTimeout(timer.current);};}, []);
  function dismiss() {
    if (timer.current) return;
    ref.current?.setAttribute('data-closing', 'true');
    timer.current = setTimeout(close, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160);
  }
  return <dialog ref={ref} className={className} aria-labelledby="dialog-title" onClick={e => {if (e.target === e.currentTarget) dismiss();}} onCancel={e => {e.preventDefault(); dismiss();}}><div className="modal-top"><h2 id="dialog-title">{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={dismiss}><X size={20}/></button></div>{children}</dialog>;
}

export function Select({label, value, change, options, hidden = true}: {label: string; value: string; change: (value: string) => void; options: {id: string; name: string; off?: boolean}[]; hidden?: boolean}) {
  return <label className="select-control"><span className={hidden ? 'sr-only' : ''}>{label}</span><select aria-label={label} value={value} onChange={e => change(e.target.value)}>{options.map(o => <option key={o.id} value={o.id} disabled={o.off}>{o.name}</option>)}</select><ChevronDown size={14}/></label>;
}

export function PageHead({title, text, children}: {title: string; text: string; children?: ReactNode}) {
  return <header className="page-head"><div><h1>{title}</h1><p>{text}</p></div>{children}</header>;
}

// A source as a sheet of paper: the paper's real first page, or its saved text set as a page.
export function Sheet({source, details}: {source: Source; details?: boolean}) {
  const [face, setFace] = useState<Cover | null>(null);
  useEffect(() => {let current = true; void cover(source).then(c => {if (current) setFace(c);}); return () => {current = false;};}, [source.id, source.original_saved]);
  return <><span className="sheet" data-pages={face && face.pages > 1 ? 'many' : 'one'}>{face && <img src={face.url} alt="" width={face.canvas.width} height={face.canvas.height}/>}</span>
    {details && <span className="sheet-info"><strong dir="auto">{source.title}</strong><small>{KINDS[source.kind] ?? 'Source'}{face?.original ? `, ${face.pages} pages` : ''}</small></span>}</>;
}
