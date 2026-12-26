import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, LoaderCircle, Plus, RefreshCw, Search, X } from 'lucide-react';
import { Disclosure, PageHead, Select } from './components';
import type { Catalog, CatalogModel } from './types';

const format = (value: number | null, digits = 1) => value == null ? '—' : value.toLocaleString(undefined, {maximumFractionDigits: digits});

// Speeds span from about ten to over a thousand tokens per second, so the axis is logarithmic. Percent coordinates keep the text at reading size on phones.
function Landscape({models, picked}: {models: CatalogModel[]; picked: string[]}) {
  const points = models.filter(m => m.speed != null && m.speed > 0 && m.intelligence != null);
  const speeds = points.map(m => Math.log10(m.speed!)), low = Math.min(1, ...speeds), high = Math.max(2, ...speeds) + .05;
  const top = Math.ceil(Math.max(10, ...points.map(m => m.intelligence!)) / 20) * 20;
  const x = (speed: number) => `${(Math.log10(speed) - low) / (high - low) * 100}%`, y = (score: number) => `${100 - Math.max(0, score) / top * 100}%`;
  return <div className="landscape-chart"><p>Intelligence Index</p><svg role="img" aria-label="Artificial Analysis intelligence scores against output speed. Each point is one measured model.">
    {Array.from({length: top / 20 + 1}, (_, i) => i * 20).map(n => <g key={n}><line x1="0" x2="100%" y1={y(n)} y2={y(n)} className="grid-line"/><text x="-10" y={y(n)} dy="4" textAnchor="end">{n}</text></g>)}
    {[1, 3, 10, 30, 100, 300, 1000, 3000].filter(n => Math.log10(n) >= low && Math.log10(n) <= high).map(n => <text key={n} x={x(n)} y="100%" dy="24" textAnchor="middle">{n.toLocaleString()}</text>)}
    {[...points].sort((a, b) => Number(picked.includes(a.id)) - Number(picked.includes(b.id))).map(m => <circle key={m.id} className="model-point" cx={x(m.speed!)} cy={y(m.intelligence!)} r="5" data-picked={picked.includes(m.id)}><title>{m.name}: intelligence {format(m.intelligence)}, {format(m.speed)} tokens/s</title></circle>)}
  </svg><p>Output speed, tokens per second. Each step is about three times faster.</p></div>;
}

export default function ModelExplorer() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('intelligence');
  const [count, setCount] = useState(10);
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => {fetch('/api/models').then(async response => {if (!response.ok) throw new Error(); setCatalog(await response.json());}).catch(() => setError('Model explorer could not connect to the backend.'));}, []);
  useEffect(() => setCount(10), [search, sort]);
  async function refresh() {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/models/refresh', {method: 'POST'});
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Model data could not be refreshed.');
      setCatalog(data);
    } catch (e) {setError(e instanceof Error ? e.message : 'Model data could not be refreshed.');}
    finally {setBusy(false);}
  }
  const models = catalog?.models || [];
  const filtered = models.filter(m => (m.name + m.creator).toLowerCase().includes(search.toLowerCase())).sort((a, b) => {
    const field = sort as 'intelligence' | 'speed' | 'output_price';
    if (a[field] == null) return b[field] == null ? 0 : 1;
    if (b[field] == null) return -1;
    return sort === 'output_price' ? a[field]! - b[field]! : b[field]! - a[field]!;
  });
  function toggle(id: string) {setSelected(s => s.includes(id) ? s.filter(x => x !== id) : s.length < 3 ? [...s, id] : s);}
  return <div className="models"><PageHead title="Models" text={`Independent scores from Artificial Analysis${catalog?.updated_at ? `, ${models.length} models, ${new Date(catalog.updated_at).toLocaleDateString()}` : ''}.`}><button className="button secondary" disabled={busy || !catalog?.configured} onClick={refresh}>{busy ? <LoaderCircle size={16} className="spin"/> : <RefreshCw size={16}/>}Refresh model data</button></PageHead>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {!catalog ? <div className="catalog-loading" role="status"><LoaderCircle size={24} className="spin"/>Loading models</div> : !models.length ? <section className="empty-state"><h2>{catalog.configured ? 'Ready to load models' : 'Connect Artificial Analysis'}</h2><p>{catalog.configured ? 'Refresh to load independent scores. This does not run a language model.' : 'Add an Artificial Analysis key on the backend to load model scores.'}</p></section> : <>
      {selected.length > 0 && <section className="model-comparison" aria-label="Selected model comparison"><div className="section-heading"><h2>Your shortlist <span>{selected.length}/3</span></h2><button className="text-button" onClick={() => setSelected([])}>Clear shortlist<X size={13}/></button></div><div className="model-comparison-grid">{selected.map(id => {const m = models.find(m => m.id === id)!; return <article key={id} className="model-compare-card"><span>{m.creator}</span><button className="icon-button" aria-label={`Remove ${m.name} from shortlist`} onClick={() => toggle(id)}><X size={15}/></button><h3>{m.name}</h3><dl><div><dt>Intelligence Index</dt><dd>{format(m.intelligence)}</dd></div><div><dt>Output tokens / sec</dt><dd>{format(m.speed)}</dd></div><div><dt>Input / 1M tokens</dt><dd>{m.input_price == null ? '—' : '$' + format(m.input_price, 3)}</dd></div><div><dt>Output / 1M tokens</dt><dd>{m.output_price == null ? '—' : '$' + format(m.output_price, 3)}</dd></div><div><dt>First token, seconds</dt><dd>{format(m.first_token, 2)}</dd></div></dl></article>;})}</div></section>}
      <figure className="panel landscape"><Landscape models={models} picked={selected}/><figcaption>Each dot is one measured model. Up is smarter, right is faster. Models you shortlist light up; models with a missing value are left out.</figcaption></figure>
      <section className="model-catalog"><div className="section-heading catalog-controls"><h2>Explore models <span className="count-pill">{filtered.length}</span></h2><div><label className="search-control"><Search size={15}/><input aria-label="Search models" placeholder="Model or creator" value={search} onChange={e => setSearch(e.target.value)}/></label><Select label="Sort models" value={sort} change={setSort} options={[{id: 'intelligence', name: 'Highest intelligence'}, {id: 'speed', name: 'Fastest output'}, {id: 'output_price', name: 'Lowest output price'}]}/></div></div>
      <div className="model-table-wrap" role="region" aria-label="Model measurements" tabIndex={0}><table className="model-table"><caption className="sr-only">Artificial Analysis language model measurements</caption><thead><tr><th scope="col">Model</th><th scope="col">Intelligence</th><th scope="col">Tokens / sec</th><th scope="col">Output / 1M tokens</th><th scope="col">Shortlist</th></tr></thead><tbody>{filtered.slice(0, count).map(m => <tr key={m.id} className={selected.includes(m.id) ? 'selected' : ''}><th scope="row"><div className="model-identity"><span><strong>{m.name}</strong><span>{m.creator}</span></span></div></th><td data-label="Intelligence"><span className="model-intelligence">{format(m.intelligence)}</span></td><td data-label="Tokens / sec">{format(m.speed)}</td><td data-label="Output / 1M">{m.output_price == null ? '—' : '$' + format(m.output_price, 3)}</td><td><button className="shortlist-button" aria-label={`Shortlist ${m.name}`} aria-pressed={selected.includes(m.id)} disabled={!selected.includes(m.id) && selected.length >= 3} onClick={() => toggle(m.id)}>{selected.includes(m.id) ? <Check size={16}/> : <Plus size={16}/>}</button></td></tr>)}</tbody></table></div>
      {!filtered.length && <div className="model-search-empty"><h3>No models match that search</h3><button className="text-button" onClick={() => setSearch('')}>Clear search</button></div>}
      {filtered.length > count && <div className="show-more"><span>{Math.min(count, filtered.length)} of {filtered.length} models</span><button className="button secondary" onClick={() => setCount(n => n + 10)}>Show more models</button></div>}
      </section>
    </>}
    <div className="catalog-attribution"><span>Data: <a href="https://artificialanalysis.ai/" target="_blank" rel="noreferrer">Artificial Analysis<ArrowUpRight size={12}/></a>{catalog?.index_version ? `, Index v${catalog.index_version}` : ''}{catalog?.updated_at ? `, updated ${new Date(catalog.updated_at).toLocaleDateString()}` : ''}</span></div>
    <Disclosure title="What these scores tell you"><p>These are external language-model benchmarks, not results from your documents. Median speed and API token rates vary by provider and hardware. A high Intelligence Index does not prove a model will cite your papers correctly.</p><p>A dash means the provider did not supply that measurement. Select a model to compare its input pricing and first-token latency.</p><p>Shortlisting does not install or activate a model. Experiments still use the configured Ollama or GPT generator. This lab works with text and papers; <a className="inline-link" href="https://artificialanalysis.ai/#speech-leaderboards" target="_blank" rel="noreferrer">speech benchmarks</a> are available separately.</p>{catalog?.updated_at && <p className="small-note">Catalog snapshot: {new Date(catalog.updated_at).toLocaleString()}, Intelligence Index v{catalog.index_version}</p>}</Disclosure>
    <Disclosure title="Connection guide"><p>Use a free key from <a className="inline-link" href="https://artificialanalysis.ai/data-api" target="_blank" rel="noreferrer">Artificial Analysis</a>. Set <code>ARTIFICIAL_ANALYSIS_API_KEY</code> in the backend’s ignored .env, or use <code>ARTIFICIAL_ANALYSIS_ENV_FILE</code> and <code>ARTIFICIAL_ANALYSIS_KEY_NAME</code> to reference an existing file. Restart the lab, then refresh. Keys never appear in this interface.</p></Disclosure>
  </div>;
}
