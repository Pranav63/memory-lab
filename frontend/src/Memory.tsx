import { useState } from 'react';
import { BookOpen, ChevronDown, Network, Plus } from 'lucide-react';
import MemoryGraph from './MemoryGraph';
import { PageHead, Sheet } from './components';
import type { Finding, Graph, Source } from './types';

export const stamp = (date: string) => new Date(date).toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'});
const STATUS: Record<string, string> = {indexed: 'In the graph', indexing: 'Connecting', failed: 'Connection failed'};

export default function Memory({memories, sources, graph, busy, open, write, connect}: {memories: Finding[]; sources: Source[]; graph: Graph | null; busy: boolean; open: (source: Source | undefined) => void; write?: (source?: Source, previous?: Finding) => void; connect: (finding: Finding) => void}) {
  const [view, setView] = useState('findings');
  const [count, setCount] = useState(6);
  const active = memories.filter(m => !m.retired_at), home = (m: Finding) => sources.find(s => s.id === m.source_id);
  return <><PageHead title="Memory" text="What you decided to keep, with the page it came from.">{write && <button className="button primary" disabled={busy || !sources.length} onClick={() => write()}><Plus size={17}/>Save a finding</button>}</PageHead>
    <div className="segmented" role="group" aria-label="Memory view">{([['findings', 'Findings', active.length], ['graph', 'Graph', graph?.nodes.length || 0], ['timeline', 'Timeline', memories.length]] as const).map(([id, label, n]) => <button key={id} aria-label={label} aria-pressed={view === id} aria-controls="memory-content" onClick={() => setView(id)}>{label}<span>{n}</span></button>)}</div>
    <div id="memory-content">
      {view === 'findings' && <>{active.length ? <div className="finding-list">{active.slice(0, count).map(m => {const source = home(m); return <details className="finding-card" key={m.id} name="findings">
        <summary>{source && <Sheet source={source}/>}<span className="finding-text"><strong dir="auto">{m.text}</strong><small>{m.source_title}, {stamp(m.created_at)}{STATUS[m.status] ? `. ${STATUS[m.status]}` : ''}</small></span><ChevronDown size={18}/></summary>
        <div className="finding-body">{m.error && <p className="inline-error">{m.error}</p>}<div className="actions">{write && <button className="button secondary" onClick={() => write(source, m)}>Revise finding</button>}<button className="button secondary" onClick={() => open(source)}><BookOpen size={15}/>Open source</button>{write && m.status !== 'indexed' && <button className="button primary" disabled={busy || m.status === 'indexing'} onClick={() => connect(m)}><Network size={15}/>Connect in graph</button>}</div>
          <p className="small-note">{m.status === 'indexed' ? 'Graphiti read this finding and added its relationships to the graph.' : 'Connecting uses Graphiti with the configured Groq model, which spends API credits. Embeddings run on this Mac.'}</p></div>
      </details>;})}</div> : <div className="empty-state"><h2>Nothing kept yet</h2><p>Open a source and save the part that matters. It will be here next session.</p></div>}
        {count < active.length && <div className="show-more"><span>{count} of {active.length} findings</span><button className="button secondary" onClick={() => setCount(n => n + 6)}>Show more findings<ChevronDown size={15}/></button></div>}</>}
      {view === 'graph' && <MemoryGraph graph={graph} findings={active} openSource={id => open(sources.find(s => s.id === id))}/>}
      {view === 'timeline' && <ol className="timeline">{memories.map(m => <li key={m.id} data-retired={!!m.retired_at}><small>{stamp(m.created_at)}. {m.retired_at ? 'Replaced by a later version' : m.supersedes ? 'Revised' : 'Saved'}</small><p dir="auto">{m.text}</p><small>{m.source_title}</small></li>)}{!memories.length && <li><p>Saved findings and their revisions will appear here.</p></li>}</ol>}
    </div></>;
}
