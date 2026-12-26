import { useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { PageHead, Select, Sheet } from './components';
import type { Finding, Source } from './types';

const TYPES = [['all', 'All sources'], ['brief', 'Reading briefs'], ['paper', 'Papers'], ['note', 'Notes'], ['web', 'Web']].map(([id, name]) => ({id, name}));

export default function Library({sources, findings, open}: {sources: Source[]; findings: Finding[]; open: (source: Source) => void}) {
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('all');
  const [count, setCount] = useState(12);
  const found = sources.filter(s => (kind === 'all' || s.kind === kind) && (s.title + ' ' + s.text).toLowerCase().includes(search.toLowerCase()));
  return <><PageHead title="Library" text={`${sources.length} sources. Open one to read it, or to keep what matters from it.`}/>
    <div className="toolbar"><label className="search-control"><Search size={17}/><input aria-label="Search library" value={search} onChange={e => {setSearch(e.target.value); setCount(12);}} placeholder="Find a source"/></label><Select label="Source type" value={kind} change={v => {setKind(v); setCount(12);}} options={TYPES}/></div>
    <div className="source-grid">{found.slice(0, count).map(s => {const kept = findings.filter(f => f.source_id === s.id).length; return <button key={s.id} className="source-card" onClick={() => open(s)}><Sheet source={s} details/>{kept > 0 && <span className="kept">{kept} {kept === 1 ? 'finding' : 'findings'} kept</span>}</button>;})}</div>
    {!found.length && <div className="empty-state"><h2>No sources found</h2><p>Try another search, or add a source.</p></div>}
    {count < found.length && <div className="show-more"><span>{count} of {found.length} sources</span><button className="button secondary" onClick={() => setCount(n => n + 12)}>Show more sources<ChevronDown size={15}/></button></div>}
  </>;
}
