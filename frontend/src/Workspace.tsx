import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowUp, BookmarkPlus, ChevronDown, FlaskConical, LoaderCircle } from 'lucide-react';
import { Disclosure, Select } from './components';
import type { Answer, Config, Context, Source } from './types';

export const MODES: Record<string, string> = {none: 'No workspace context', sources: 'Sources only', memory: 'Sources + memory'};
export const STARTERS = [
  {title: 'Compare approaches', question: 'How do the approaches in my library differ in how they store and retrieve memory?'},
  {title: 'Connect ideas', question: 'What connections do my saved findings reveal between the papers in my library?'},
  {title: 'Find a research gap', question: 'What evidence is missing before I can compare these approaches fairly?'},
];
export type Ask = {question: string; provider: string; mode: string; use_web: boolean; expected_source_ids: string[]};

export function Question({ask, change, submit, config, sources, busy, compare = false}: {ask: Ask; change: (next: Partial<Ask>) => void; submit: (e: FormEvent) => void; config: Config | null; sources: Source[]; busy: boolean; compare?: boolean}) {
  const chosen = config?.providers.find(p => p.id === ask.provider);
  const providers = (config?.providers ?? [{id: 'evidence', name: 'Evidence preview', configured: true}]).map(p => ({id: p.id, name: p.configured ? p.name : `${p.name}, unavailable`, off: !p.configured}));
  const id = compare ? 'compare-question' : 'research-question';
  return <form className="question-form" onSubmit={submit}>
    <label htmlFor={id} className={compare ? '' : 'sr-only'}>{compare ? 'One question. Three conditions.' : 'Ask a question'}</label>
    <textarea id={id} minLength={3} maxLength={1000} required rows={2} value={ask.question} onChange={e => change({question: e.target.value})} placeholder={compare ? 'What would you like to understand from your research?' : 'Ask about an idea, a paper, or a link between two of them'}
      onKeyDown={e => {if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();}}/>
    <div className="question-foot">
      <details className="research-options"><summary aria-label={compare ? 'Comparison settings' : 'Research options'}><span>{chosen?.name || 'Evidence preview'}{!compare && `, ${MODES[ask.mode].toLowerCase()}${ask.use_web ? ', web' : ''}`}</span><ChevronDown size={15}/></summary><div>
        <Select label="Answer provider" hidden={false} value={ask.provider} change={provider => change({provider})} options={providers}/>
        {!compare && <Select label="Research context" hidden={false} value={ask.mode} change={mode => change({mode})} options={Object.entries(MODES).map(([id, name]) => ({id, name}))}/>}
        {!compare && !config?.read_only && <label className="switch-row internet-option"><span><strong>Include internet research</strong><small id="internet-research-help">{config?.web.configured ? 'Tavily, uses search credits' : 'Connect Tavily to enable'}</small></span><input type="checkbox" role="switch" aria-label="Include internet research" aria-describedby="internet-research-help" checked={ask.use_web} disabled={!config?.web.configured} onChange={e => change({use_web: e.target.checked})}/></label>}
        {compare && <fieldset className="expected-list"><legend>Expected sources, optional. They measure source recall at six snippets, not answer accuracy.</legend>{sources.map(s => <label key={s.id}><input type="checkbox" checked={ask.expected_source_ids.includes(s.id)} onChange={e => change({expected_source_ids: e.target.checked ? [...ask.expected_source_ids, s.id] : ask.expected_source_ids.filter(id => id !== s.id)})}/>{s.title}</label>)}</fieldset>}
      </div></details>
      <button className="button primary" disabled={busy}>{busy ? <LoaderCircle size={17} className="spin"/> : compare ? <FlaskConical size={17}/> : <ArrowUp size={17}/>}{compare ? 'Compare conditions' : ask.provider === 'evidence' ? 'Find evidence' : 'Ask your research'}</button>
    </div>
    {ask.provider !== 'evidence' && <p className="small-note">{ask.provider === 'gpt' ? `${chosen?.model}. Sends the question and excerpts to GPT and uses API credits.` : `${chosen?.model}. Runs on this Mac through Ollama.`}{compare ? ' Three generation calls, one after another.' : ''}</p>}
  </form>;
}

export function Result({answer, inspect, point, keep, heading = 'h2'}: {answer: Answer; inspect: (context: Context) => void; point?: (id: string | null) => void; keep?: (text: string, context: Context, model: boolean) => void; heading?: 'h2' | 'h4'}) {
  const Heading = heading, evidence = answer.provider === 'evidence';
  const [all, setAll] = useState(false);
  useEffect(() => setAll(false), [answer.id]);
  const paragraphs = evidence && !all ? answer.paragraphs.slice(0, 2) : answer.paragraphs;
  return <article className="answer-card">
    <header><Heading>{evidence ? 'Evidence' : 'Research answer'}</Heading><span>{evidence ? 'Passages from your library. Nothing was generated.' : `Written by ${answer.model}`}</span></header>
    {answer.status === 'failed' ? <p className="inline-error">{answer.error}</p> : <div className="answer-prose">{paragraphs.map((p, i) => {
      const contexts = p.citations.flatMap(id => answer.contexts.find(c => c.id === id) ?? []);
      const home = contexts.find(c => c.source_id && !c.search_id);
      return <div key={i}><p dir="auto">{p.text}</p><div className="citation-row">{contexts.map(c => <button key={c.id} className="flag" onClick={() => inspect(c)} onPointerEnter={() => point?.(c.source_id)} onPointerLeave={() => point?.(null)} onFocus={() => point?.(c.source_id)} onBlur={() => point?.(null)}>{c.title}{c.page ? `, p. ${c.page}` : ''}</button>)}
        {keep && home && <button className="keep" onClick={() => keep(p.text, home, !evidence)}><BookmarkPlus size={15}/>Keep as finding</button>}</div></div>;
    })}</div>}
    {evidence && answer.paragraphs.length > 2 && <button className="text-button" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less evidence' : 'Show all evidence'}<ChevronDown size={15}/></button>}
    {answer.warnings.length > 0 && <div className="notice">{answer.warnings.map(w => <p key={w}>{w}</p>)}</div>}
    <Disclosure title="How this result was produced"><p>{answer.strategy}. It took {answer.latency_ms} ms. Context IDs identify retrieved evidence; a citation does not independently verify a claim.</p><p>{answer.provider === 'local' ? 'Local model: no API fee. Hardware and electricity costs are not measured.' : answer.provider === 'gpt' ? `Estimated generation API spend: ${answer.estimated_cost_usd == null ? 'unavailable' : '$' + answer.estimated_cost_usd.toFixed(5)}. Graph extraction spend is separate.` : 'Evidence preview does not call a generator.'}</p></Disclosure>
  </article>;
}
