import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import {
  Badge,
  Button,
  Choices,
  Dialog,
  Draft,
  Finish,
  Heading,
  Icon,
  More,
  Note,
  Progress,
  SourceMark,
  StateMessage,
  Tabs,
  TextField,
  WorkSteps,
  copyText,
  useAnnounce,
  useKeepFocus,
  useNotify,
  usePageTitle,
  useWide,
  useWork,
} from './system';
import {
  NOTE_HEADINGS,
  NOTE_ORDER,
  OUT_REASONS,
  age,
  canLeaveOut,
  day,
  left,
  noteParts,
  noteText,
  unfamiliar,
} from './domain';
import type {
  Answer,
  Answers,
  NoteParts,
  OutReason,
  Sentence,
  Source,
  Summary,
  Visit as VisitData,
} from './domain';
import { DATE, TODAY } from './visits';

const KIND = {
  fact: { tone: 'supported', word: 'From the record', icon: 'supported' },
  conflict: { tone: 'check', word: 'Records disagree', icon: 'conflict' },
  pending: { tone: 'check', word: 'Not final', icon: 'waiting' },
  missing: { tone: 'check', word: 'Not found', icon: 'missing' },
} as const;

export interface Moves {
  answer: (x: Sentence, a: Answer) => void;
  takeBack: (x: Sentence) => void;
  ready: () => void;
  reopen: () => void;
}

function RawRecord({ visit, id }: { visit: VisitData; id: string }) {
  return (
    // Focusable so the keyboard can scroll it.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <pre className="raw" data-scrolls tabIndex={0} role="region" aria-label="FHIR record">
      {JSON.stringify(
        visit.records.find((r) => r.id === id),
        null,
        2,
      )}
    </pre>
  );
}

function SourceView({ visit, source }: { visit: VisitData; source: Source }) {
  return (
    <div className="stack j-enter" key={source.id}>
      <Heading level={3} icon="record" tone="supported" sub={source.detail}>
        {source.title}
      </Heading>
      <More icon="code" title="The full record">
        <RawRecord visit={visit} id={source.id} />
      </More>
    </div>
  );
}

const linesOf = (p: NoteParts) => NOTE_ORDER.reduce((n, k) => n + p[k].length, 0);

function NoteView({ visit, parts }: { visit: VisitData; parts: NoteParts }) {
  const notify = useNotify();
  const empty = linesOf(parts) === 0,
    unfinished = parts.unchecked.length > 0;
  const copy = () => {
    void copyText(noteText(visit, DATE, parts)).then((copied) =>
      notify(
        !copied
          ? {
              tone: 'stopped',
              stay: true,
              text: 'Your browser blocked the copy. Select the note and copy it by hand.',
            }
          : unfinished
            ? {
                tone: 'check',
                icon: 'copy',
                text: 'Copied. The first lines say it isn’t finished.',
              }
            : {
                tone: 'supported',
                icon: 'copy',
                text: 'Copied, with the patient and visit at the top.',
              },
      ),
    );
  };
  return (
    <div className="stack">
      {empty ? (
        <p className="muted">Sentences appear here once you’ve checked them.</p>
      ) : (
        NOTE_ORDER.map(
          (k) =>
            parts[k].length > 0 && (
              <div key={k} className="stack stack--s">
                <h3>{NOTE_HEADINGS[k]}</h3>
                <ul className="plain-list">
                  {parts[k].map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            ),
        )
      )}
      {!empty && unfinished && (
        <Note tone="check" icon="lookCloser">
          Not finished. Still unchecked: {[...new Set(parts.unchecked)].join(', ')}.
        </Note>
      )}
      <div>
        <Button
          icon="copy"
          blocked={empty && 'Check at least one sentence first'}
          tip="Copies only what you checked, with the patient and visit on top"
          onClick={copy}
        >
          Copy note
        </Button>
      </div>
    </div>
  );
}

function RewordDialog({
  x,
  now,
  onSave,
  onClose,
}: {
  x: Sentence;
  now: string;
  onSave: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(now);
  const extra = unfamiliar(text, x);
  const [error, setError] = useState<string>();
  return (
    <Dialog
      open
      title="Say it in your words"
      icon="edit"
      tone="person"
      onClose={onClose}
      footer={
        <>
          <Button tip="Goes back without changing anything" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            icon="check"
            tip="Puts your wording in the note, marked as yours"
            onClick={() => {
              if (text.trim()) onSave(text);
              else setError('Write something first, or leave the sentence out.');
            }}
          >
            Save my wording
          </Button>
        </>
      }
    >
      <TextField
        label="Your wording"
        hint="The note will say that these are your words."
        value={text}
        onChange={(t) => {
          setText(t);
          setError(undefined);
        }}
        error={error}
        multiline
      />
      <div aria-live="polite">
        {extra.length > 0 && (
          <Note tone="check" icon="lookCloser">
            Not in the records behind this sentence: {extra.join(', ')}. That’s fine if you know it
            from somewhere else.
          </Note>
        )}
      </div>
      <p className="small muted">
        Code compares amounts, units, dates and how often. It can’t check anything else, so read it
        once more before you save.
      </p>
      {x.sources.length > 0 && (
        <div className="stack stack--s">
          <h3>What the records say</h3>
          <ul className="plain-list">
            {x.sources.map((s) => (
              <li key={s.id}>
                {s.title}: {s.detail}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}

function OutDialog({
  x,
  onSave,
  onClose,
}: {
  x: Sentence;
  onSave: (why: OutReason, note: string) => void;
  onClose: () => void;
}) {
  // With no record behind a sentence, there is no record to blame.
  const reasons = OUT_REASONS.filter(
    (r) => x.sources.length > 0 || r === 'Not needed for this visit',
  );
  const [why, setWhy] = useState<OutReason | null>(
    reasons.length === 1 ? (reasons[0] ?? null) : null,
  );
  const [note, setNote] = useState('');
  const [error, setError] = useState<{ why?: string; note?: string }>({});
  const wrong = why === 'The record is wrong';
  const save = () => {
    if (!why) setError({ why: 'Choose a reason first.' });
    else if (!canLeaveOut(x, why, note))
      setError({ note: 'Say what’s wrong, so someone can correct the record.' });
    else onSave(why, note.trim());
  };
  return (
    <Dialog
      open
      title="Leave this out?"
      icon="close"
      tone="person"
      onClose={onClose}
      footer={
        <>
          <Button tip="Goes back without changing anything" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" tip="Keeps this sentence out of your note" onClick={save}>
            Leave it out
          </Button>
        </>
      }
    >
      <p>{x.text}</p>
      <Choices
        legend="Why?"
        options={reasons.map((r) => ({
          key: r,
          label: r,
          ...(r === 'The record is wrong'
            ? { hint: 'Your note will list it as a record to correct.' }
            : {}),
        }))}
        value={why}
        onChange={(r) => {
          setWhy(r);
          setError({});
        }}
        error={error.why}
      />
      <TextField
        label={wrong ? 'What’s wrong with it?' : 'Add a note (optional)'}
        value={note}
        onChange={(t) => {
          setNote(t);
          setError({});
        }}
        error={error.note}
        multiline
      />
    </Dialog>
  );
}

function labelOf(x: Sentence, a: Answer | undefined) {
  if (!a) return 'Draft, not checked yet';
  if (a.is === 'out') return `You left this out. ${a.why}`;
  return a.is === 'reworded'
    ? 'Your words'
    : x.kind === 'fact'
      ? 'Checked by you'
      : 'On your list to follow up';
}

function Card({
  x,
  a,
  open,
  onSource,
  onReword,
  onOut,
  moves,
}: {
  x: Sentence;
  a: Answer | undefined;
  open: string | undefined;
  onSource: (s: Source, x: Sentence) => void;
  onReword: () => void;
  onOut: () => void;
  moves: Moves;
}) {
  const k = KIND[x.kind],
    keep = x.kind === 'fact' ? 'Right' : 'Follow up';
  return (
    <li className="check" id={`card-${x.id}`} data-keep tabIndex={-1}>
      <Draft
        state={!a ? 'draft' : a.is === 'out' ? 'rejected' : 'checked'}
        label={labelOf(x, a)}
        actions={
          a ? (
            <>
              {a.is === 'reworded' && (
                <Button
                  key="edit"
                  variant="quiet"
                  icon="edit"
                  aria-label={`Edit your words: ${a.text}`}
                  tip="Opens your wording again"
                  onClick={onReword}
                >
                  Edit
                </Button>
              )}
              {/* This button takes the place of the one just pressed, so the second half of a double-click must not count. */}
              <Button
                key="again"
                variant="quiet"
                icon="undo"
                aria-label={`Check again: ${x.text}`}
                tip="Takes your answer back"
                onClick={(e) => {
                  if (e.detail < 2) moves.takeBack(x);
                }}
              >
                Check again
              </Button>
            </>
          ) : (
            <>
              <Button
                key="keep"
                icon={x.kind === 'fact' ? 'check' : 'yourTurn'}
                aria-label={`${keep}: ${x.text}`}
                tip={
                  x.kind === 'fact'
                    ? 'Puts this sentence in your note'
                    : 'Puts this in your note, with what to ask or do'
                }
                onClick={() => moves.answer(x, { is: 'kept' })}
              >
                {keep}
              </Button>
              <Button
                key="reword"
                icon="edit"
                aria-label={`Reword: ${x.text}`}
                tip="Lets you say it in your own words"
                onClick={onReword}
              >
                Reword
              </Button>
              <Button
                key="out"
                icon="close"
                aria-label={`Leave out: ${x.text}`}
                tip="Keeps this out of your note, and asks why"
                onClick={onOut}
              >
                Leave out
              </Button>
            </>
          )
        }
      >
        <div className="row">
          <h3>{x.about}</h3>
          <Badge tone={k.tone} icon={k.icon}>
            {k.word}
          </Badge>
        </div>
        <p>
          {a?.is === 'reworded' ? a.text : x.text}
          {x.sources.map((s, i) => (
            <SourceMark
              key={s.id}
              n={i + 1}
              title={s.title}
              pressed={open === s.id}
              onOpen={() => onSource(s, x)}
            />
          ))}
        </p>
        {a?.is === 'reworded' && <p className="small muted">The draft said: {x.text}</p>}
        {a?.is === 'out' && a.note && <p className="small muted">Your note: {a.note}</p>}
        {x.kind === 'missing' && !a && <p className="small muted">{x.searched}</p>}
        {x.kind !== 'fact' && a?.is !== 'out' && a?.is !== 'reworded' && (
          <p className="next">
            <Icon name="yourTurn" size="s" />
            {x.ask}
          </p>
        )}
      </Draft>
    </li>
  );
}

/** The second half of a double-click can land beside a dialog that has only just opened. It mustn’t close it. */
const sameClick = (e: MouseEvent) => {
  if (e.detail > 1 && e.target instanceof HTMLDialogElement) e.stopPropagation();
};
const cardOf = (id: string) => document.getElementById(`card-${id}`);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function Visit({
  visit,
  summary,
  answers,
  ready,
  next,
  seen,
  onSeen,
  moves,
}: {
  visit: VisitData;
  summary: Summary;
  answers: Answers;
  ready: boolean;
  next: VisitData | undefined;
  seen: boolean;
  onSeen: () => void;
  moves: Moves;
}) {
  const wide = useWide('64rem');
  const area = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLDivElement>(null);
  useKeepFocus(area);
  const announce = useAnnounce();
  const { work, run } = useWork();
  const [source, setSource] = useState<{ s: Source; from: string } | null>(null);
  // Only pressing a number on a narrow screen opens the sheet. Making the window smaller must not.
  const [sheet, setSheet] = useState(false);
  const [tab, setTab] = useState<'source' | 'note'>('source');
  const [dialog, setDialog] = useState<{ is: 'reword' | 'out'; x: Sentence } | null>(null);
  const total = summary.sentences.length,
    done = total - left(summary, answers).length;
  const parts = noteParts(summary, answers);
  usePageTitle(
    'Visit Prep',
    ready ? `${visit.name}’s summary is ready` : `${visit.name}: ${done} of ${total} checked`,
  );
  // The wait belongs to the first time a chart is opened. Going back to one shouldn't cost anything.
  const start = useRef({
    seen,
    done: () => {
      onSeen();
      announce(`Draft summary ready, ${count(total, 'sentence', 'sentences')}.`);
    },
  });
  useEffect(() => {
    if (!start.current.seen)
      run(
        [
          `Opening ${count(visit.records.length, 'record', 'records')}`,
          'Comparing medicines',
          'Looking for what’s missing',
        ],
        start.current.done,
      );
  }, [run, visit]);

  const head = (
    <>
      <a className="back" href="#/">
        <Icon name="arrowLeft" size="s" />
        The whole morning
      </a>
      <header className="stack">
        <Heading
          level={1}
          tile
          icon="visit"
          tone="person"
          sub={
            <>
              Born {day(visit.born)}, age {age(visit.born, TODAY)}. Record {visit.number}.<br />
              {visit.reason}, {DATE}, {visit.time}.
            </>
          }
        >
          Before you see {visit.name}
        </Heading>
      </header>
    </>
  );
  if (!seen)
    return (
      <div className="stack stack--l">
        {head}
        {work && (
          <div className="waiting">
            <WorkSteps work={work} title={`Reading ${visit.name}’s chart`} />
          </div>
        )}
      </div>
    );

  if (ready) {
    const out =
      summary.sentences.filter((x) => answers[x.id]?.is === 'out').length - parts.fix.length;
    return (
      <div className="stack stack--l">
        {head}
        <div className="j-card">
          <Finish
            title={`${visit.name}’s summary is ready`}
            recap={[
              ['To follow up', parts.ask.length || 'Nothing'],
              ['From the record', parts.record.length || 'Nothing'],
              ['In your words', parts.words.length || 'None'],
              ['Records to correct', parts.fix.length || 'None'],
              ['Left out', out || 'Nothing'],
            ]}
            actions={
              <>
                {next ? (
                  <a className="j-btn" data-variant="primary" href={`#/visit/${next.id}`}>
                    Next: {next.name}, {next.time}
                    <Icon name="arrowRight" size="s" className="j-icon--end" />
                  </a>
                ) : (
                  <a className="j-btn" data-variant="primary" href="#/">
                    See the whole morning
                  </a>
                )}
                <Button
                  icon="undo"
                  tip="Opens the sentences again. The visit has to be marked ready again"
                  onClick={moves.reopen}
                >
                  Change something
                </Button>
              </>
            }
          >
            You checked all {total} sentences.
          </Finish>
        </div>
        <section className="j-card stack" aria-labelledby="note-h">
          <Heading level={2} icon="note" tone="person" id="note-h">
            Your note
          </Heading>
          <NoteView visit={visit} parts={parts} />
        </section>
      </div>
    );
  }

  const pick = (s: Source, x: Sentence) => {
    setSource({ s, from: x.id });
    setTab('source');
    if (wide) requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    else setSheet(true);
  };
  /** Saving closes the dialog and removes the button that opened it, so the reader goes back to the sentence. */
  const save = (x: Sentence, a: Answer) => {
    moves.answer(x, a);
    setDialog(null);
    requestAnimationFrame(() => cardOf(x.id)?.focus({ preventScroll: true }));
  };
  const now = (x: Sentence) => {
    const a = answers[x.id];
    return a?.is === 'reworded' ? a.text : x.text;
  };
  return (
    <div className="stack stack--l" ref={area} onClickCapture={sameClick}>
      {head}
      <div className="two">
        <section className="stack" aria-labelledby="sum-h">
          <Heading
            level={2}
            id="sum-h"
            sub={`Built from ${summary.used} of ${count(visit.records.length, 'record', 'records')}. The numbers open the record behind a sentence.`}
          >
            Draft summary
          </Heading>
          <ol className="stack">
            {summary.sentences.map((x) => (
              <Card
                key={x.id}
                x={x}
                a={answers[x.id]}
                open={source?.s.id}
                onSource={pick}
                onReword={() => setDialog({ is: 'reword', x })}
                onOut={() => setDialog({ is: 'out', x })}
                moves={moves}
              />
            ))}
          </ol>
          {summary.unused.length > 0 && (
            <More icon="past" title={`Records it didn’t use (${summary.unused.length})`}>
              <ul className="stack">
                {summary.unused.map((r) => (
                  <li key={r.id} className="stack stack--s">
                    <p>
                      <strong>{r.title}.</strong> {r.why}.
                    </p>
                    <RawRecord visit={visit} id={r.id} />
                  </li>
                ))}
              </ul>
            </More>
          )}
        </section>
        {wide ? (
          <aside className="side stack" aria-label="Source and note">
            <Tabs
              label="Beside the summary"
              idBase="side"
              value={tab}
              onChange={setTab}
              items={[
                { key: 'source', label: 'Source', icon: 'record' },
                {
                  key: 'note',
                  label: 'Your note',
                  icon: 'note',
                  count: linesOf(parts),
                  tone: 'person',
                },
              ]}
            />
            <div
              className="j-card stack"
              role="tabpanel"
              id={`side-panel-${tab}`}
              aria-labelledby={`side-tab-${tab}`}
              ref={panel}
              tabIndex={-1}
            >
              {tab === 'note' ? (
                <NoteView visit={visit} parts={parts} />
              ) : source ? (
                <>
                  <SourceView visit={visit} source={source.s} />
                  <div>
                    <Button
                      variant="quiet"
                      icon="arrowLeft"
                      tip="Goes back to the sentence this record is behind"
                      onClick={() => {
                        const c = cardOf(source.from);
                        c?.scrollIntoView({ block: 'nearest' });
                        c?.focus({ preventScroll: true });
                      }}
                    >
                      Back to the sentence
                    </Button>
                  </div>
                </>
              ) : (
                <StateMessage icon="record" title="Open a source">
                  Choose a number beside a sentence to see the record behind it.
                </StateMessage>
              )}
            </div>
          </aside>
        ) : (
          <section className="j-card stack note" aria-labelledby="note-h">
            <Heading level={2} icon="note" tone="person" id="note-h">
              Your note
            </Heading>
            <NoteView visit={visit} parts={parts} />
          </section>
        )}
      </div>
      <section className="verdict" aria-label="Finish this visit">
        <Progress done={done} total={total} noun="checked" />
        <Button
          variant="primary"
          icon="check"
          blocked={
            done < total &&
            `${count(total - done, 'sentence still needs', 'sentences still need')} an answer`
          }
          tip="Finishes this visit. You can change it later"
          onClick={moves.ready}
        >
          Mark ready
        </Button>
      </section>
      {!wide && (
        <Dialog
          open={sheet && source !== null}
          title="Where this came from"
          icon="record"
          onClose={() => setSheet(false)}
        >
          {source && <SourceView visit={visit} source={source.s} />}
        </Dialog>
      )}
      {dialog?.is === 'reword' && (
        <RewordDialog
          x={dialog.x}
          now={now(dialog.x)}
          onClose={() => setDialog(null)}
          onSave={(text) => save(dialog.x, { is: 'reworded', text })}
        />
      )}
      {dialog?.is === 'out' && (
        <OutDialog
          x={dialog.x}
          onClose={() => setDialog(null)}
          onSave={(why, note) => save(dialog.x, { is: 'out', why, note })}
        />
      )}
    </div>
  );
}
