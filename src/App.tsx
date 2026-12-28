import { useRef, useState } from 'react';
import { Badge, Button, Dialog, Draft, Facts, Heading, Icon, More, Note, Progress, Shell, SourceMark, StateMessage, useKeepFocus, useNotify, usePageTitle, useWide } from './system';
import { PATIENT, RECORDS, buildSummary, noteText } from './domain';
import type { Mark, Sentence, Source } from './domain';

const SUMMARY = buildSummary(RECORDS);
const KIND = { fact: { tone: 'supported', word: 'From the record' }, conflict: { tone: 'check', word: 'Records disagree', icon: 'conflict' }, missing: { tone: 'check', word: 'Not found', icon: 'missing' } } as const;

function SourceView({ source }: { source: Source }) {
  return (
    <div className="stack j-enter" key={source.id}>
      <Heading level={3} icon="record" tone="supported" sub={source.detail}>{source.title}</Heading>
      <More icon="code" title="The full record">
        {/* Focusable so the keyboard can scroll it */}
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
        <pre className="raw" data-scrolls tabIndex={0} role="region" aria-label="FHIR record">{JSON.stringify(RECORDS.find((r) => r.id === source.id), null, 2)}</pre>
      </More>
    </div>
  );
}

function Prep() {
  const wide = useWide('64rem');
  const notify = useNotify();
  const area = useRef<HTMLOListElement>(null);
  useKeepFocus(area);
  const [marks, setMarks] = useState<Readonly<Record<string, Mark>>>({});
  const [source, setSource] = useState<Source | null>(null);
  const done = SUMMARY.filter((s) => marks[s.id]).length;
  const note = noteText(SUMMARY, marks);
  usePageTitle('Visit Prep', `${PATIENT.name}: ${done} of ${SUMMARY.length} checked`);

  const clear = (s: Sentence) => setMarks((now) => Object.fromEntries(Object.entries(now).filter(([id]) => id !== s.id)));
  const mark = (s: Sentence, m: Mark) => {
    setMarks({ ...marks, [s.id]: m });
    notify({ tone: 'person', text: m === 'right' ? 'Added to the note.' : 'Left out of the note.', undo: () => clear(s) });
  };
  const copy = () => { navigator.clipboard.writeText(note).then(() => notify({ tone: 'supported', icon: 'copy', text: 'Note copied.' }), () => notify({ tone: 'stopped', stay: true, text: 'Your browser blocked the copy. Select the note and copy it by hand.' })); };

  return (
    <div className="stack stack--l">
      <header className="stack">
        <Heading level={1} tile icon="visit" tone="person" sub="Every sentence opens the record it came from. Check it before it goes in your note.">Before you see {PATIENT.name}</Heading>
        <Facts items={[['Age', PATIENT.age], ['Visit', PATIENT.visit], ['Reason', PATIENT.reason]]} />
      </header>
      <div className="two">
        <section className="stack" aria-labelledby="sum-h">
          <h2 id="sum-h">Draft summary</h2>
          <ol className="stack" ref={area}>
            {SUMMARY.map((s) => {
              const k = KIND[s.kind];
              const m = marks[s.id];
              return (
                <li key={s.id} data-keep tabIndex={-1}>
                  <Draft state={m === 'right' ? 'checked' : m === 'wrong' ? 'rejected' : 'draft'} actions={m
                    ? <Button variant="quiet" icon="undo" tip="Takes your answer back" onClick={() => clear(s)}>Check again</Button>
                    : <><Button icon="check" aria-label={`Right: ${s.text}`} tip="Puts this sentence in your note" onClick={() => mark(s, 'right')}>Right</Button><Button icon="close" aria-label={`Wrong: ${s.text}`} tip="Keeps this sentence out of your note" onClick={() => mark(s, 'wrong')}>Wrong</Button></>}>
                    <div><Badge tone={k.tone} {...('icon' in k ? { icon: k.icon } : {})}>{k.word}</Badge></div>
                    <p>{s.text}{s.kind !== 'missing' && s.sources.map((x, i) => <SourceMark key={x.id} n={i + 1} title={x.title} pressed={source?.id === x.id} onOpen={() => setSource(x)} />)}</p>
                    {s.kind === 'missing' && <p className="small muted">{s.searched}</p>}
                  </Draft>
                </li>
              );
            })}
          </ol>
        </section>
        <div className="side stack">
          {wide && <section className="j-card" aria-label="Source">{source ? <SourceView source={source} /> : <StateMessage level={2} icon="record" title="Open a source">Choose a number beside a sentence to see the record behind it.</StateMessage>}</section>}
          <section className="j-card stack" aria-labelledby="note-h">
            <Heading level={2} icon="note" tone="person" id="note-h">Your note</Heading>
            <Progress done={done} total={SUMMARY.length} noun="sentences checked" />
            {note ? <p className="j-enter" key={note}>{note}</p> : <p className="muted">Sentences you mark right appear here.</p>}
            <div><Button variant="primary" icon="copy" blocked={!note && 'Mark at least one sentence right first'} tip="Copies only the sentences you checked" onClick={copy}>Copy note</Button></div>
          </section>
          <Note tone="check" icon="conflict">When two records disagree, both are shown. The AI doesn’t choose.</Note>
        </div>
      </div>
      {!wide && <Dialog open={source !== null} title="Where this came from" icon="record" onClose={() => setSource(null)}>{source && <SourceView source={source} />}</Dialog>}
      <p className="small muted"><Icon name="info" size="s" className="inline" /> The dates and values are made up.</p>
    </div>
  );
}

export function App() {
  return (
    <Shell
      name="Visit Prep" slug="visit-prep"
      purpose="A proof of concept: a short summary for a clinician before a visit. Each sentence is built from health records in the FHIR format and opens the record behind it. It is made almost entirely from the shared component library."
      tryThis={['Open both sources behind the metformin sentence.', 'Look at the last item, where nothing was found.', 'Mark two sentences right, and copy the note.']}
      limits={['This is a proof of concept with one made-up patient.', 'Plain code writes the sentences. No AI model is running.', 'A clinician hasn’t reviewed it, and it must not guide care.']}
    >
      <Prep />
    </Shell>
  );
}
