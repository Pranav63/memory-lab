import { lazy, Suspense, useEffect, useState } from 'react';
import { BookOpen, BookmarkPlus, FileText, LoaderCircle } from 'lucide-react';
import { Disclosure, Modal } from './components';
import type { Context, Finding, Source } from './types';
const PdfReader = lazy(() => import('./PdfReader'));

const LABEL: Record<string, string> = {finding: 'Your saved finding', graph: 'Relationship extracted by Graphiti', web: 'Web extract', brief: 'From the reading brief', note: 'From this note', paper: 'From this paper'};

function Marked({text, passage}: {text: string; passage?: string}) {
  const wanted = passage?.trim() ?? '', start = wanted ? text.indexOf(wanted) : -1;
  if (start < 0) return <>{text}</>;
  return <>{text.slice(0, start)}<mark ref={el => el?.scrollIntoView({block: 'center'})}>{wanted}</mark>{text.slice(start + wanted.length)}</>;
}

export default function Reader({source, cited, findings, close, save, embed, fetched, busy}: {source: Source; cited: Context | null; findings: Finding[]; close: () => void; save?: () => void; embed: () => void; fetched: () => void; busy: boolean}) {
  const [view, setView] = useState('text');
  const [pdf, setPdf] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {if (cited?.page && source.has_original) void original();}, []);
  useEffect(() => () => {if (pdf) URL.revokeObjectURL(pdf);}, [pdf]);
  async function original() {
    setView('pdf');
    if (pdf || loading) return;
    setLoading(true); setError('');
    try {
      const response = await fetch(`/api/sources/${source.id}/original`);
      if (!response.ok) {const data = await response.json(); throw new Error(data.detail || 'The PDF could not be loaded.');}
      setPdf(URL.createObjectURL(await response.blob()));
      if (save && !source.original_saved) fetched();
    } catch (e) {setError(e instanceof Error ? e.message : 'The PDF could not be loaded.');}
    finally {setLoading(false);}
  }
  return <Modal title={source.title} close={close} className="reader-modal">
    {source.has_original && <div className="segmented" role="group" aria-label="Reading view"><button aria-pressed={view === 'text'} onClick={() => setView('text')}><FileText size={15}/>{source.kind === 'brief' ? 'Reading brief' : 'Saved text'}</button><button aria-pressed={view === 'pdf'} onClick={original}><BookOpen size={15}/>Original paper</button></div>}
    <div className="reader-layout"><div className={`reader-page ${view}`} tabIndex={view === 'text' ? 0 : undefined} role={view === 'text' ? 'region' : undefined} aria-label={view === 'text' ? 'Saved source text' : undefined}>{view === 'text' ? <div className="page-text"><p className="small-note">{source.kind === 'web' ? 'Web extract, captured from an internet search' : source.kind === 'brief' ? 'Original reading brief · full paper not imported' : source.kind === 'note' ? 'Research note' : 'Imported paper or passage'}</p><p className="source-text" dir="auto"><Marked text={source.text} passage={cited?.text}/></p></div> : loading ? <div className="reader-loading" role="status"><LoaderCircle className="spin" size={26}/><strong>Opening the original paper</strong><p>{!save ? 'Loaded from arXiv.' : source.original_saved ? 'From this Mac.' : 'Fetched from arXiv because you asked for it. Its text is not added to your library.'}</p></div> : error ? <div className="reader-loading"><p className="inline-error" role="alert">{error}</p><button className="button secondary" onClick={original}>Try again</button></div> : pdf ? <Suspense fallback={<div className="reader-loading" role="status"><LoaderCircle className="spin" size={24}/>Preparing the page</div>}><PdfReader url={pdf} title={source.title} at={cited?.page ?? 1} passage={cited?.page ? cited.text : ''}/></Suspense> : null}</div>
      <aside className="reader-notes" aria-label="Reading actions">
        {cited && <section className="cited-here"><h3>Cited here</h3><p dir="auto">{cited.text}</p><small>{LABEL[cited.kind] ?? 'Source passage'}{cited.page ? `, page ${cited.page}` : ''}</small></section>}
        <section><h3>Kept from this source</h3>{findings.length ? <ul>{findings.map(f => <li key={f.id} dir="auto">{f.text}</li>)}</ul> : <p>Nothing yet. A finding is your own reading of the source, saved with a link back to it.</p>}
          {save && <button className="button primary" onClick={save}><BookmarkPlus size={16}/>Save a finding</button>}</section>
        <p className="small-note">{view === 'pdf' && source.kind === 'brief' ? `Viewing the original does not import its full text.${save ? ' Upload the PDF to make it searchable.' : ''}` : 'Questions use the text saved in your library. Findings become memory only when you save them.'}</p>
        <Disclosure title="Source provenance">{source.origin && <p>{source.origin.content_type} · retrieved {new Date(source.origin.retrieved_at).toLocaleString()}, search: {source.origin.query}</p>}<p>Saved {new Date(source.created_at).toLocaleDateString()}. {source.embedding_status === 'ready' ? 'Local semantic embeddings stored.' : 'Keyword search is available; semantic embeddings are pending.'}</p>{source.url && <p>Original: {source.url}</p>}<code>SHA-256: {source.sha256}</code>{source.embedding_status !== 'ready' && <button className="button secondary" disabled={busy} onClick={embed}>Enable semantic search</button>}</Disclosure>
      </aside></div>
  </Modal>;
}
