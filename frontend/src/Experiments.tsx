import type { FormEvent } from 'react';
import { ArrowDownToLine, ChevronDown, Clock3 } from 'lucide-react';
import { Disclosure, PageHead, Sheet } from './components';
import { MODES, Question, Result } from './Workspace';
import type { Ask } from './Workspace';
import type { Config, Context, Experiment, Source } from './types';

export default function Experiments({ask, change, submit, config, sources, busy, experiment, saved, showSaved, inspect}: {ask: Ask; change: (next: Partial<Ask>) => void; submit: (e: FormEvent) => void; config: Config | null; sources: Source[]; busy: boolean; experiment: Experiment | null; saved: number; showSaved: () => void; inspect: (c: Context) => void}) {
  return <><PageHead title="Experiments" text="Ask once. See what your sources add, and what your memory adds on top.">{saved > 0 && <button className="button secondary" aria-label="Saved comparisons" onClick={showSaved}><Clock3 size={16}/>{saved} saved</button>}</PageHead>
    <div className="panel"><Question compare ask={ask} change={change} submit={submit} config={config} sources={sources} busy={busy}/></div>
    {!experiment && <ol className="conditions-preview" aria-label="Comparison conditions">{[['none', 'The question alone. The control.'], ['sources', 'Passages retrieved from your library.'], ['memory', 'The same passages, plus your saved findings.']].map(([id, text], i) => <li key={id}><div aria-hidden="true">{i > 0 && sources.slice(0, 2).map(s => <Sheet key={s.id} source={s}/>)}{i > 1 && <i/>}</div><strong>{MODES[id]}</strong><p>{text}</p></li>)}</ol>}
    {experiment && <section className="experiment-results"><div className="section-heading"><h2 dir="auto">{experiment.question}</h2><a className="button secondary" href={config?.read_only ? `data:application/json,${encodeURIComponent(JSON.stringify(experiment, null, 2))}` : `/api/history/${experiment.id}/export`} download={config?.read_only ? 'memory-lab-comparison.json' : true}><ArrowDownToLine size={16}/>Export JSON</a></div>
      {experiment.snapshot_changed && <p className="inline-error">The workspace changed during this experiment. Rerun before comparing results.</p>}
      <div className="condition-grid">{experiment.conditions.map(c => <article key={c.mode} className="condition-card"><h3>{MODES[c.mode]}</h3>
        <dl><div><dt>Evidence snippets</dt><dd>{c.contexts.length}</dd></div><div><dt>Total time</dt><dd>{c.latency_ms}<small> ms</small></dd></div>{c.evidence_recall != null && <div><dt>Expected-source recall</dt><dd>{Math.round(c.evidence_recall * 100)}%</dd></div>}</dl>
        <p className="small-note">{c.provider === 'evidence' ? 'Retrieval only' : c.status === 'failed' ? 'Request failed' : `Written by ${c.model}`}</p>
        <details className="condition-answer"><summary>Open result<ChevronDown size={15}/></summary><Result answer={c} inspect={inspect} heading="h4"/></details></article>)}</div></section>}
    <Disclosure title="How to read this experiment"><p>Each condition uses the same question, the same provider and at most six 600-character excerpts. Source retrieval combines local semantic vectors with keyword search. Memory adds saved findings, and Graphiti relationships when indexed.</p><p>Evidence preview measures retrieval, not model accuracy. Expected-source recall counts which selected sources appeared in context. Citation IDs are checked, but factual support still needs review. Total time includes retrieval and generation, one condition after another; this is not a universal benchmark.</p></Disclosure>
  </>;
}
