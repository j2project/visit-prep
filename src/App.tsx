import { useEffect, useReducer, useState } from 'react';
import {
  Badge,
  Button,
  Finish,
  Icon,
  IconTile,
  Shell,
  useAnnounce,
  useClearNotifications,
  useFreshPage,
  useNotify,
  usePageTitle,
  useRoute,
} from './system';
import {
  EMPTY,
  age,
  answer,
  answersOf,
  left,
  markReady,
  noteParts,
  reopen,
  takeBack,
} from './domain';
import type { Sentence, State, Visit as VisitData } from './domain';
import { DATE, TODAY, VISITS, summaryOf, visitById } from './visits';
import { Visit } from './Visit';
import type { Moves } from './Visit';

function VisitRow({ v, s }: { v: VisitData; s: State }) {
  const summary = summaryOf(v),
    answers = answersOf(s, v.id),
    total = summary.sentences.length;
  const done = total - left(summary, answers).length,
    ready = Boolean(s.ready[v.id]);
  const n = (kind: Sentence['kind']) => summary.sentences.filter((x) => x.kind === kind).length;
  const follow = noteParts(summary, answers).ask.length;
  return (
    <li>
      <a className="visit" href={`#/visit/${v.id}`}>
        <span className="visit__time num">{v.time}</span>
        <IconTile icon={ready ? 'supported' : 'visit'} tone={ready ? 'supported' : 'person'} />
        <span className="visit__who">
          <strong>
            {v.name}, {age(v.born, TODAY)}
          </strong>
          <span className="small muted">{v.reason}</span>
        </span>
        <span className="visit__state">
          {ready ? (
            <>
              <Badge tone="supported">Summary ready</Badge>
              {follow > 0 && (
                <Badge tone="check" icon="yourTurn">
                  {follow} to follow up
                </Badge>
              )}
            </>
          ) : (
            <>
              {done > 0 && (
                <Badge tone="person">
                  {done} of {total} checked
                </Badge>
              )}
              {n('conflict') > 0 && (
                <Badge tone="check" icon="conflict">
                  Records disagree
                </Badge>
              )}
              {n('pending') > 0 && (
                <Badge tone="check" icon="waiting">
                  Not final
                </Badge>
              )}
              {n('missing') > 0 && (
                <Badge tone="check" icon="missing">
                  {n('missing')} not found
                </Badge>
              )}
              {n('fact') === total && (
                <Badge tone="plain" icon="record">
                  No gaps found
                </Badge>
              )}
            </>
          )}
        </span>
        <Icon name="arrowRight" size="s" className="visit__go" />
      </a>
    </li>
  );
}

const COUNT = ['', 'One', 'Two', 'Three', 'Four'];

/** The morning as a rising sun, with a point for each visit. A point fills in when its summary is ready. The list below says the same in words. */
function Sunrise({ s }: { s: State }) {
  return (
    <svg className="sunrise" viewBox="-20 0 440 176" aria-hidden="true">
      <path d="M40 176a160 132 0 0 1 320 0z" />
      {VISITS.map((v, i) => {
        const turn = Math.PI * (0.12 + (0.76 * i) / (VISITS.length - 1)),
          x = 200 - 160 * Math.cos(turn),
          y = 176 - 132 * Math.sin(turn);
        return (
          <g key={v.id} data-ready={Boolean(s.ready[v.id]) || undefined}>
            <circle cx={x} cy={y} r="9" />
            <text x={x + (x < 200 ? -16 : 16)} y={y - 12} textAnchor={x < 200 ? 'end' : 'start'}>
              {v.time.replace(' AM', '')}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Morning({ s, onRestart }: { s: State; onRestart: () => void }) {
  const ready = VISITS.filter((v) => s.ready[v.id]).length,
    all = ready === VISITS.length;
  const notes = VISITS.map((v) => noteParts(summaryOf(v), answersOf(s, v.id)));
  const sum = (k: 'ask' | 'words' | 'fix') => notes.reduce((n, p) => n + p[k].length, 0);
  usePageTitle('Visit Prep', 'Monday morning', VISITS.length - ready);
  return (
    <div className="stack stack--l">
      <header className="intro">
        <h1>Four visits this morning. Check each summary before you walk in.</h1>
        <p>
          {DATE}.{' '}
          {all
            ? 'All four summaries are ready.'
            : ready === 0
              ? 'None of the summaries are ready yet.'
              : `${COUNT[ready] ?? ready} of the four summaries ${ready === 1 ? 'is' : 'are'} ready.`}{' '}
          Every fact opens the record it came from, every gap says where the search looked, and only
          what you check goes in your note.
        </p>
        <Sunrise s={s} />
      </header>
      {all && (
        <div className="j-card">
          <Finish
            focus={false}
            title="The morning is ready"
            recap={[
              ['Sentences checked', VISITS.reduce((n, v) => n + summaryOf(v).sentences.length, 0)],
              ['To follow up', sum('ask') || 'Nothing'],
              ['In your words', sum('words') || 'None'],
              ['Records to correct', sum('fix') || 'None'],
            ]}
            actions={
              <Button
                icon="refresh"
                tip="Clears every answer, so you can try it again"
                onClick={onRestart}
              >
                Start the morning again
              </Button>
            }
          >
            Open any visit below to read its note.
          </Finish>
        </div>
      )}
      <ol className="visits" aria-label="Visits, in order">
        {VISITS.map((v) => (
          <VisitRow key={v.id} v={v} s={s} />
        ))}
      </ol>
    </div>
  );
}

const top = () => {
  document.getElementById('main')?.focus();
  window.scrollTo({ top: 0 });
};

function Prep() {
  const route = useRoute();
  const [state, set] = useState<State>(EMPTY);
  const [seen, see] = useReducer(
    (all: ReadonlySet<string>, id: string) => new Set(all).add(id),
    new Set<string>(),
  );
  const notify = useNotify(),
    clear = useClearNotifications(),
    announce = useAnnounce();
  useFreshPage(route);
  // Old news never follows the reader into another patient's visit.
  useEffect(() => clear(), [route, clear]);
  const visit = route.startsWith('visit/') ? visitById(route.slice(6)) : undefined;
  if (route === '')
    return (
      <Morning
        s={state}
        onRestart={() => {
          const before = state;
          set(EMPTY);
          notify({
            tone: 'person',
            icon: 'refresh',
            text: 'Every answer is cleared.',
            undo: () => {
              set(before);
              top();
            },
          });
          top();
        }}
      />
    );
  if (!visit) return <Lost />;

  const summary = summaryOf(visit);
  const moves: Moves = {
    // The card itself shows the answer and holds the way back, so a message with Undo would only say it twice.
    answer: (x, a) => {
      clear();
      set((s) => answer(s, visit.id, x, a));
      announce(
        a.is === 'out'
          ? 'Left out of the note.'
          : a.is === 'reworded' && a.text.trim() !== x.text
            ? 'Added to the note in your words.'
            : x.kind === 'fact'
              ? 'Added to the note.'
              : 'Added to the note, to follow up.',
      );
    },
    takeBack: (x) => {
      clear();
      set((s) => takeBack(s, visit.id, x.id));
      announce('Answer taken back.');
    },
    ready: () => {
      clear();
      set((s) => markReady(s, visit.id, summary));
      window.scrollTo({ top: 0 });
    },
    reopen: () => {
      clear();
      set((s) => reopen(s, visit.id));
      top();
    },
  };
  const next = [...VISITS.slice(VISITS.indexOf(visit) + 1), ...VISITS].find(
    (v) => v.id !== visit.id && !state.ready[v.id],
  );
  return (
    <Visit
      key={visit.id}
      visit={visit}
      summary={summary}
      answers={answersOf(state, visit.id)}
      ready={Boolean(state.ready[visit.id])}
      next={next}
      seen={seen.has(visit.id)}
      onSeen={() => see(visit.id)}
      moves={moves}
    />
  );
}

function Lost() {
  usePageTitle('Visit Prep', 'Page not found');
  return (
    <div className="stack">
      <h1>That visit isn’t here</h1>
      <p>
        The link may be old. <a href="#/">See the whole morning</a>
      </p>
    </div>
  );
}

export function App() {
  return (
    <Shell
      name="Visit Prep"
      slug="visit-prep"
      purpose="A clinician has four visits this morning and a short summary for each one, built from health records in the FHIR format. Every fact opens the record behind it. The clinician checks each sentence, rewords or leaves out what isn’t right, and takes only that into the visit."
      tryThis={[
        'Open Marisol V. and read both sources behind the metformin sentence.',
        'Open Lena K. The last thyroid test is real, but it was done before the dose changed.',
        'Reword a dose and change “mcg” to “mg”.',
      ]}
      limits={[
        'Plain code writes the sentences. No AI model is running.',
        'The four patients are made up. It reads allergies, medicines and five kinds of test, and it lists every record it didn’t use.',
        'Medicines are matched by name, so a brand name and its generic look like two medicines.',
        'It has not been tested with clinicians, and it must not guide care.',
      ]}
    >
      <Prep />
    </Shell>
  );
}
