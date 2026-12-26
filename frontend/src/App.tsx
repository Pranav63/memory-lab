import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import type { FormEvent } from 'react';
import { ArrowDownToLine, ArrowRight, ArrowUpRight, BookOpen, Bookmark, Check, ChevronLeft, ChevronRight, Clock3, Cpu, FlaskConical, Globe2, LoaderCircle, MessageCircleQuestion, MoreHorizontal, Palette as PaletteIcon, Pause, Play, Plus, Search, Settings2, Upload, WandSparkles, X } from 'lucide-react';
import { Modal } from './components';
import Navigation from './Navigation';
import Appearance, { readLook } from './Appearance';
import type { Look } from './Appearance';
import { api } from './api';
import Discover from './Discover';
import Experiments from './Experiments';
import Library from './Library';
import Memory, { stamp } from './Memory';
import ModelExplorer from './ModelExplorer';
import Palette from './Palette';
import Reader from './Reader';
import Studio from './Studio';
import { Question, Result, STARTERS } from './Workspace';
import type { Ask } from './Workspace';
import type { Cited } from './Desk';
import type { Answer, Config, Context, Experiment, Finding, Graph, Source } from './types';
const Desk = lazy(() => import('./Desk'));

const TABS = [
  {name: 'Workspace', icon: MessageCircleQuestion}, {name: 'Library', icon: BookOpen}, {name: 'Memory', icon: Bookmark}, {name: 'Studio', icon: WandSparkles},
  {name: 'Discover', icon: Globe2, note: 'Find papers and web sources'}, {name: 'Experiments', icon: FlaskConical, note: 'Test what memory adds'}, {name: 'Models', icon: Cpu, note: 'Compare model scores and costs'},
];
// The public copy has no web search and no model scores to show.
const LOCAL_ONLY = ['Discover', 'Models'];
const SOURCE = 'https://github.com/Pranav63/memory-lab';
type Panel = 'import' | 'finding' | 'connections' | 'about' | 'appearance' | 'more' | 'history' | 'comparisons' | 'find' | null;

export default function App() {
  const [tab, setTab] = useState('Workspace');
  const [sources, setSources] = useState<Source[]>([]);
  const [memories, setMemories] = useState<Finding[]>([]);
  const [config, setConfig] = useState<Config | null>(null);
  const [graph, setGraph] = useState<Graph | null>(null);
  const [history, setHistory] = useState<Answer[]>([]);
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [ask, setAsk] = useState<Ask>({question: '', provider: 'evidence', mode: 'memory', use_web: false, expected_source_ids: []});
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const [reading, setReading] = useState<{source: Source; cited: Context | null} | null>(null);
  const [webCitation, setWebCitation] = useState<Context | null>(null);
  const [draft, setDraft] = useState<{source?: Source; previous?: Finding; text?: string; model?: boolean}>({});
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [look, setLook] = useState<Look>(readLook);
  const [systemNight, setSystemNight] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  const [calm, setCalm] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const active = memories.filter(m => !m.retired_at);
  const night = look.mode === 'auto' ? systemNight : look.mode === 'night';
  const readOnly = !!config?.read_only;
  const tabs = readOnly ? TABS.filter(t => !LOCAL_ONLY.includes(t.name)) : TABS, extra = tabs.slice(4);
  const change = (next: Partial<Ask>) => setAsk(a => ({...a, ...next}));

  useEffect(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)'), less = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {setSystemNight(dark.matches); setCalm(less.matches);};
    dark.addEventListener('change', update); less.addEventListener('change', update);
    return () => {dark.removeEventListener('change', update); less.removeEventListener('change', update);};
  }, []);
  useEffect(() => {try {localStorage.setItem('memorylab.look', JSON.stringify(look));} catch { /* Appearance still works when browser storage is disabled. */ }}, [look]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !document.querySelector('dialog[open]')) {e.preventDefault(); setPanel('find');}};
    addEventListener('keydown', keys); return () => removeEventListener('keydown', keys);
  }, []);

  async function reload() {
    const [s, m, c, h, e, g] = await Promise.all([api<Source[]>('/sources'), api<Finding[]>('/memories'), api<Config>('/config'), api<Answer[]>('/history?kind=research'), api<Experiment[]>('/history?kind=experiment'), api<Graph>('/graph')]);
    setSources(s); setMemories(m); setConfig(c); setHistory(h); setExperiments(e); setGraph(g);
  }
  useEffect(() => {reload().catch(() => setError('The backend is unavailable. Run ./start.sh from the project folder.'));}, []);
  useEffect(() => {if (!toast) return; const timer = setTimeout(() => setToast(''), 5000); return () => clearTimeout(timer);}, [toast]);
  async function perform(label: string, operation: () => Promise<void>) {
    setBusy(label); setError('');
    try {await operation();} catch (e) {setError(e instanceof Error ? e.message : 'This action could not finish.');} finally {setBusy('');}
  }
  function navigate(next: string) {
    const update = () => {setTab(next); setPanel(null); setReading(null); setWebCitation(null); window.scrollTo(0, 0);};
    if (document.startViewTransition && look.motion && !calm && next !== tab) document.startViewTransition(() => flushSync(update)); else update();
  }
  function startQuestion(question: string) {change({question}); setAnswer(null); setPanel(null); setTab('Workspace'); setTimeout(() => document.getElementById('research-question')?.focus());}
  function write(source?: Source, previous?: Finding, text?: string, model?: boolean) {setError(''); setReading(null); setDraft({source, previous, text, model}); setPanel('finding');}
  function inspect(context: Context) {
    const source = context.search_id ? undefined : sources.find(s => s.id === context.source_id);
    if (source) setReading({source, cited: context}); else setWebCitation(context);
  }
  async function submit(e: FormEvent, compare = false) {
    e.preventDefault();
    await perform(compare ? 'Comparing three conditions' : 'Looking through your research', async () => {
      const data = {...ask, use_web: !compare && ask.use_web};
      if (compare) setExperiment(await api<Experiment>('/experiments', data)); else {setAnswer(await api<Answer>('/research', data)); window.scrollTo(0, 0);}
      await reload();
    });
  }
  async function saveImport(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = new FormData(e.currentTarget);
    await perform('Adding your source', async () => {
      const file = form.get('file') as File;
      if (file?.size) {
        const upload = new FormData(); upload.set('title', String(form.get('title'))); upload.set('file', file);
        const response = await fetch('/api/sources/upload', {method: 'POST', body: upload});
        const result = await response.json(); if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : 'Check the file and title.');
      } else {await api('/sources', {title: form.get('title'), text: form.get('text'), kind: form.get('kind'), url: form.get('url') || null});}
      setPanel(null); await reload(); setToast('Source saved. Ready to explore.');
    });
  }
  async function saveFinding(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = new FormData(e.currentTarget);
    await perform('Saving your finding', async () => {
      await api('/memories', {source_id: form.get('source_id'), text: form.get('text'), supersedes: draft.previous?.id || null});
      setPanel(null); await reload(); setToast('Finding saved. It will be here next session.');
    });
  }
  const connect = (m: Finding) => perform('Connecting this finding with Graphiti', async () => {try {await api(`/memories/${m.id}/index`, {}); setToast('Finding indexed in the research graph.');} finally {await reload();}});

  // Which sheets the answer cites, and on which pages. The desk lifts them out and flags them.
  const cited = useMemo<Cited[] | null>(() => {
    if (!answer || answer.status === 'failed') return null;
    const found = new Map<string, (number | null)[]>();
    for (const id of answer.paragraphs.flatMap(p => p.citations)) {const c = answer.contexts.find(c => c.id === id); if (c && sources.some(s => s.id === c.source_id)) found.set(c.source_id, [...found.get(c.source_id) ?? [], c.page]);}
    return found.size ? [...found].map(([id, pages]) => ({id, pages})) : null;
  }, [answer, sources]);
  const openSource = (source?: Source) => {if (source) setReading({source, cited: null});};
  const add = () => {setError(''); setPanel('import');};

  return <div className={`app ${look.collapsed ? 'rail-collapsed' : ''}`} data-theme={look.theme} data-light={night ? 'night' : 'day'} data-motion={look.motion ? 'on' : 'off'}><a href="#main-content" className="skip-link">Skip to content</a>
    <aside className="sidebar" aria-label="Research navigation">
      <div className="sidebar-top"><a className="brand" href="/" aria-label="Research Memory Lab home"><span className="brand-mark" aria-hidden="true"/><span className="nav-text">memory lab</span></a><button className="icon-button" aria-label={look.collapsed ? 'Expand navigation' : 'Collapse navigation'} onClick={() => setLook({...look, collapsed: !look.collapsed})}>{look.collapsed ? <ChevronRight size={16}/> : <ChevronLeft size={16}/>}</button></div>
      <button className="find" aria-label="Find anything" onClick={() => setPanel('find')}><Search size={17}/><span className="nav-text">Find anything</span><kbd className="nav-text">⌘K</kbd></button>
      <Navigation active={tab} label="Main navigation">{tabs.map(({name, icon: Icon}) => <button key={name} title={look.collapsed ? name : undefined} aria-label={name} aria-current={tab === name ? 'page' : undefined} onClick={() => navigate(name)}><Icon size={18}/><span className="nav-text">{name}</span></button>)}</Navigation>
      <div className="sidebar-bottom">{readOnly ? <><p className="small-note nav-text">Public copy. Ask, compare and read freely. Adding and saving work in your own copy.</p><a className="button primary" aria-label="Get the code" href={SOURCE}><ArrowUpRight size={17}/><span className="nav-text">Get the code</span></a></> : <button className="button primary" aria-label="Add source" onClick={add}><Plus size={17}/><span className="nav-text">Add source</span></button>}
        <div className="tools">{!readOnly && <button className="icon-button" aria-label="Models and connections" title="Models and connections" onClick={() => setPanel('connections')}><Settings2 size={18}/></button>}<button className="icon-button" aria-label="Appearance" title="Appearance" onClick={() => setPanel('appearance')}><PaletteIcon size={18}/></button><button className="icon-button" aria-label={look.motion ? 'Pause animations' : 'Enable animations'} title={look.motion ? 'Pause animations' : 'Enable animations'} aria-pressed={!look.motion} onClick={() => setLook({...look, motion: !look.motion})}>{look.motion ? <Pause size={16}/> : <Play size={16}/>}</button></div></div>
    </aside>
    <header className="mobile-bar"><a className="brand" href="/" aria-label="Research Memory Lab home"><span className="brand-mark" aria-hidden="true"/>memory lab</a><button className="icon-button" aria-label="Find anything" onClick={() => setPanel('find')}><Search size={19}/></button><button className="icon-button" aria-label="Appearance" onClick={() => setPanel('appearance')}><PaletteIcon size={19}/></button>{readOnly ? <a className="icon-button add" aria-label="Get the code" href={SOURCE}><ArrowUpRight size={19}/></a> : <><button className="icon-button" aria-label="Models and connections" onClick={() => setPanel('connections')}><Settings2 size={19}/></button><button className="icon-button add" aria-label="Add source" onClick={add}><Plus size={19}/></button></>}</header>

    <main id="main-content" tabIndex={-1} className={tab === 'Workspace' ? 'workspace' : 'page'} data-state={tab === 'Workspace' ? answer ? 'answer' : 'idle' : undefined}>
      {error && !panel && <div className="error-banner" role="alert"><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={() => setError('')}><X size={17}/></button></div>}
      {busy && <div className="working" role="status"><LoaderCircle size={16} className="spin"/>{busy}</div>}
      {tab === 'Workspace' && <>
        {sources.length > 0 && <Suspense fallback={null}><Desk sources={sources} cited={cited} busy={busy.startsWith('Looking')} focus={pointed} still={!look.motion || calm} look={`${look.theme}/${night}/${look.collapsed}`} open={id => openSource(sources.find(s => s.id === id))}/></Suspense>}
        <div className="ask">
          {!answer && <header><h1>Ask the papers on your desk.</h1><p>{config ? `${sources.length} sources and ${active.length} saved ${active.length === 1 ? 'finding' : 'findings'}. Every passage leads back to its page.${readOnly ? ' This is a public copy, so your question is answered but not saved.' : ''}` : 'Opening your library'}</p></header>}
          {answer && <h1 className="sr-only">Workspace</h1>}
          <div className="panel composer"><Question ask={ask} change={change} submit={submit} config={config} sources={sources} busy={!!busy}/></div>
          <div className="starters">{(!answer || !ask.question.trim()) && STARTERS.map(s => <button key={s.title} disabled={!!busy} onClick={() => startQuestion(s.question)}>{s.title}</button>)}
            {answer && <button onClick={() => startQuestion('')}><Plus size={15}/>New question</button>}
            {history.length > 0 && <button aria-label="Previous questions" onClick={() => setPanel('history')}><Clock3 size={15}/>Earlier questions</button>}</div>
          {answer && <Result key={answer.id} answer={answer} inspect={inspect} point={setPointed} keep={readOnly ? undefined : (text, context, model) => write(sources.find(s => s.id === context.source_id), undefined, text.slice(0, 2000), model)}/>}
        </div></>}
      {tab === 'Library' && <Library sources={sources} findings={active} open={openSource}/>}
      {tab === 'Memory' && <Memory memories={memories} sources={sources} graph={graph} busy={!!busy} open={openSource} write={readOnly ? undefined : write} connect={connect}/>}
      {tab === 'Experiments' && <Experiments ask={ask} change={change} submit={e => submit(e, true)} config={config} sources={sources} busy={!!busy} experiment={experiment} saved={experiments.length} showSaved={() => setPanel('comparisons')} inspect={inspect}/>}
      {tab === 'Discover' && <Discover config={config} sources={sources} saved={reload}/>}
      {tab === 'Studio' && <Studio sources={sources} config={config} inspect={inspect} saved={reload}/>}
      {tab === 'Models' && <ModelExplorer/>}
      {tab !== 'Workspace' && <footer><button className="text-button" onClick={() => setPanel('about')}>What this lab does</button></footer>}
    </main>
    <Navigation active={extra.some(t => t.name === tab) ? 'More' : tab} className="mobile-nav" label="Mobile navigation">{tabs.slice(0, 4).map(({name, icon: Icon}) => <button key={name} aria-label={name} aria-current={name === tab ? 'page' : undefined} onClick={() => navigate(name)}><Icon size={19}/><span>{name}</span></button>)}<button aria-label="More" aria-current={extra.some(t => t.name === tab) ? 'true' : undefined} onClick={() => setPanel('more')}><MoreHorizontal size={19}/><span>More</span></button></Navigation>

    {toast && <div className="toast" role="status"><Check size={16}/>{toast}</div>}
    {panel === 'find' && <Palette tabs={tabs.map(({name, icon: Icon}) => ({name, icon: <Icon size={17}/>}))} sources={sources} findings={active} history={history} close={() => setPanel(null)} go={navigate} read={s => {setPanel(null); openSource(s);}} recall={h => {navigate('Workspace'); setAnswer(h); change({question: h.question});}} ask={startQuestion}/>}
    {panel === 'more' && <Modal title="More tools" close={() => setPanel(null)}><div className="row-list">{extra.map(({name, icon: Icon, note}) => <button key={name} aria-label={name} onClick={() => navigate(name)}><Icon size={20}/><span><strong>{name}</strong><small>{note}</small></span><ArrowRight size={16}/></button>)}</div></Modal>}
    {panel === 'history' && <Modal title="Earlier questions" close={() => setPanel(null)}><div className="row-list">{history.slice(0, 20).map(h => <button key={h.id} onClick={() => {setAnswer(h); change({question: h.question}); setPanel(null);}}><Clock3 size={17}/><span><strong dir="auto">{h.question}</strong><small>{stamp(h.created_at!)}, {h.model}</small></span><ArrowRight size={16}/></button>)}</div></Modal>}
    {panel === 'comparisons' && <Modal title="Saved comparisons" close={() => setPanel(null)}><div className="row-list">{experiments.slice(0, 20).map(e => <button key={e.id} onClick={() => {setExperiment(e); change({question: e.question}); setPanel(null);}}><FlaskConical size={17}/><span><strong dir="auto">{e.question}</strong><small>{stamp(e.created_at)}, {e.provider}</small></span><ArrowRight size={16}/></button>)}</div></Modal>}
    {panel === 'appearance' && <Appearance look={look} change={next => setLook(l => ({...l, ...next}))} close={() => setPanel(null)}/>}
    {panel === 'import' && <Modal title="Add a source" close={() => setPanel(null)}><form onSubmit={saveImport} className="modal-form"><label>Source title<input name="title" required maxLength={180}/></label><label className="upload-field"><Upload size={19}/><span>Choose a PDF, .txt or .md file<small>Up to 100 pages and 20 MB, with readable text</small></span><input name="file" type="file" accept=".pdf,.txt,.md" aria-label="Import source file"/></label><label>Or paste source text<textarea name="text" rows={5} maxLength={200000}/></label><div className="form-pair"><label>Source type<select name="kind"><option value="note">Research note</option><option value="paper">Paper or passage</option></select></label><label>Original link, optional<input name="url" type="url"/></label></div><p className="small-note">Sources are stored and embedded on this Mac. Nothing is added to the graph on import.</p>{error && <p className="inline-error" role="alert">{error}</p>}<button className="button primary" disabled={!!busy}>{busy ? 'Saving' : 'Add to library'}</button></form></Modal>}
    {panel === 'finding' && <Modal title={draft.previous ? 'Revise a finding' : 'Keep a finding'} close={() => setPanel(null)}><form onSubmit={saveFinding} className="modal-form"><label>Source<select name={draft.previous ? undefined : 'source_id'} defaultValue={draft.source?.id || draft.previous?.source_id || sources[0]?.id} disabled={!!draft.previous}>{sources.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</select>{draft.previous && <input type="hidden" name="source_id" value={draft.previous.source_id}/>}</label><label>The finding<textarea name="text" required minLength={10} maxLength={2000} rows={6} defaultValue={draft.previous?.text ?? draft.text ?? ''} placeholder="What did you learn, decide, or want to revisit?"/></label>{draft.model && <p className="notice">A model wrote this text. Check it against the source and put it in your own words before you save it.</p>}<p className="small-note">{draft.previous ? 'The new version replaces the active finding. Its previous text remains in the timeline.' : 'This saves your reading of the source, linked to it. You can connect it in the graph afterwards.'}</p>{error && <p className="inline-error" role="alert">{error}</p>}<button className="button primary" disabled={!!busy}>{draft.previous ? 'Save revision' : 'Save finding'}</button></form></Modal>}
    {reading && !panel && <Reader key={reading.source.id + (reading.cited?.id ?? '')} source={reading.source} cited={reading.cited} findings={active.filter(f => f.source_id === reading.source.id)} close={() => setReading(null)} save={readOnly ? undefined : () => write(reading.source)} fetched={() => void reload()} busy={!!busy} embed={() => perform('Embedding this source on this Mac', async () => {const s = await api<Source>(`/sources/${reading.source.id}/embed`, {}); setReading({...reading, source: {...reading.source, ...s}}); await reload();})}/>}
    {webCitation && <Modal title={webCitation.title} close={() => setWebCitation(null)}><div className="source-detail"><p className="small-note">{webCitation.search_id ? `Web ${webCitation.content_type || 'extract'} from ${new URL(webCitation.url).hostname}, retrieved ${webCitation.retrieved_at ? new Date(webCitation.retrieved_at).toLocaleString() : 'during this search'}` : 'The source of this passage is no longer in your library.'}</p><p className="source-text" dir="auto">{webCitation.text}</p>{webCitation.search_id && <button className="button secondary" disabled={!!busy} onClick={() => perform('Keeping this web source', async () => {const s = await api<Source>('/web/import', {search_id: webCitation.search_id, result_id: webCitation.id}); await reload(); setWebCitation(null); openSource(s);})}>Keep in library<ArrowDownToLine size={15}/></button>}</div></Modal>}
    {panel === 'connections' && <Modal title="Models and connections" close={() => setPanel(null)}><dl className="connection-list">{[...(config?.providers.map(p => [p.name, p.model, p.configured, 'Configured'] as const) ?? []), ['Local embeddings', config?.embedding.model, config?.embedding.configured, 'Installed'] as const, [config?.graph.engine, `Extraction by ${config?.graph.extraction_model}`, graph?.status === 'ready', 'Connected'] as const, ['Internet research', 'Tavily, public web and research repositories', config?.web.configured, 'Configured'] as const].map(([name, model, ok, word], i) => <div key={i}><dt>{name}<small>{model}</small></dt><dd data-ok={!!ok}>{ok ? word : 'Unavailable'}</dd></div>)}</dl><p className="small-note">Keys stay on the backend. Configured confirms local setup, not provider quota.</p></Modal>}
    {panel === 'about' && <Modal title="A library that learns with you" close={() => setPanel(null)}><div className="about"><h3>Collect evidence</h3><p>Add papers and notes. These become your searchable library.</p><h3>Ask your research</h3><p>Retrieve passages, or ask a model for an answer with citations you can open on the page.</p><h3>Keep the insight</h3><p>Save a finding yourself. Reuse it later, and connect its ideas in Graphiti.</p><h3>Where answers come from</h3><p>Your imported sources and saved findings, plus dated web evidence when you enable internet research. Search results enter the library only when you choose to keep them. Viewing an arXiv original is a reading action; upload it to add its full text to retrieval.</p></div></Modal>}
  </div>;
}
