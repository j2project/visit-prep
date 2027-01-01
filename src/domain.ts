/**
 * Turns health records into sentences a clinician can check. No React here.
 * The records use FHIR, the common format for health records, version R4.
 *
 * 1. A fact can't exist without at least one record behind it. The type makes that a rule.
 * 2. When records disagree, both sides are shown. The code never picks a winner.
 * 3. When something wasn't found, that is its own kind of sentence, and it says where the search looked.
 * 4. Every record is either behind a sentence or on the list of records that weren't used, with the reason.
 * 5. Nothing reaches the note until a person has checked it, and the note says whose words it holds.
 */
export interface Resource {
  resourceType: string;
  id: string;
  [key: string]: unknown;
}
export interface Source {
  id: string;
  title: string;
  detail: string;
}
export type Sources = readonly [Source, ...Source[]];

/** `about` is the subject in a word or two: a title on the card, and a name for what is still unchecked. */
interface Base {
  id: string;
  about: string;
  text: string;
}
export type Sentence =
  | (Base & { kind: 'fact'; sources: Sources })
  | (Base & { kind: 'conflict'; sources: readonly [Source, Source, ...Source[]]; ask: string })
  | (Base & { kind: 'pending'; sources: Sources; ask: string })
  | (Base & { kind: 'missing'; sources: readonly Source[]; searched: string; ask: string });

export interface Unused {
  id: string;
  title: string;
  why: string;
}
export interface Summary {
  sentences: readonly Sentence[];
  used: number;
  unused: readonly Unused[];
}

interface Quantity {
  value?: number;
  unit?: string;
  code?: string;
  comparator?: string;
}
interface Coded {
  coding?: readonly { system?: string; code?: string; display?: string }[];
  text?: string;
}
interface Ref {
  reference?: string;
}
interface Observation extends Resource {
  code?: Coded;
  effectiveDateTime?: string;
  valueQuantity?: Quantity;
  component?: { code?: Coded; valueQuantity?: Quantity }[];
  referenceRange?: { low?: Quantity; high?: Quantity }[];
}
interface Medicine extends Resource {
  medicationCodeableConcept?: Coded;
  dosageInstruction?: { text?: string }[];
  dosage?: { text?: string }[];
  authoredOn?: string;
  dateAsserted?: string;
  intent?: string;
  doNotPerform?: boolean;
  informationSource?: Ref;
}
interface Allergy extends Resource {
  code?: Coded;
  category?: readonly string[];
  clinicalStatus?: Coded;
  verificationStatus?: Coded;
  criticality?: string;
  reaction?: { manifestation?: Coded[] }[];
  recordedDate?: string;
}

export type Test = 'bp' | 'a1c' | 'kidney' | 'potassium' | 'tsh';
/** Found by LOINC code, because two clinics can call the same test by different names. Some tests have more than one code. */
const TESTS: Record<
  Test,
  { codes: readonly string[]; title: string; say: string; none: string; ask: string; unit: boolean }
> = {
  bp: {
    codes: ['85354-9'],
    title: 'Blood pressure',
    say: 'Blood pressure',
    none: 'No blood pressure was found.',
    ask: 'Take a blood pressure.',
    unit: false,
  },
  a1c: {
    codes: ['4548-4', '17856-6'],
    title: 'A1c',
    say: 'The last A1c, a three-month blood sugar average,',
    none: 'No A1c was found.',
    ask: 'Decide whether to order an A1c.',
    unit: true,
  },
  kidney: {
    codes: ['98979-8', '62238-1'],
    title: 'Kidney function',
    say: 'Kidney function (eGFR)',
    none: 'No kidney test was found.',
    ask: 'Decide whether to order a kidney test.',
    unit: false,
  },
  potassium: {
    codes: ['2823-3', '6298-4'],
    title: 'Potassium',
    say: 'Potassium',
    none: 'No potassium test was found.',
    ask: 'Decide whether to order a potassium test.',
    unit: true,
  },
  tsh: {
    codes: ['3016-3', '11580-8'],
    title: 'Thyroid test',
    say: 'The last thyroid test (TSH)',
    none: 'No thyroid test (TSH) was found.',
    ask: 'Decide whether to order a thyroid test.',
    unit: true,
  },
};
const SYSTOLIC = '8480-6',
  DIASTOLIC = '8462-4';
/** After a new dose of the medicine, an older result no longer answers the question. */
const RECHECK: readonly { medicine: string; test: Test; name: string }[] = [
  { medicine: 'levothyroxine', test: 'tsh', name: 'thyroid test (TSH)' },
];
/** SNOMED CT codes that record an answer, "none known", and not a gap. */
const DRUGS_ONLY = 'no known drug allergies';
const NONE_KNOWN: Readonly<Record<string, string>> = {
  '716186003': 'no known allergies',
  '409137002': DRUGS_ONLY,
};

/** The same answers, when a clinic wrote them as text without a code. */
const NONE_WRITTEN =
  /^(?:(?:no known|nil known) (drug |medication |medicine )?allerg(?:y|ies)|nk(d)?a)\.?$/i;

/* ---------- Reading single values ---------- */

/** Says no more than the record does: a month stays a month. A time is dropped, and the date stays as the clinic wrote it. */
export function day(iso: string | undefined): string {
  const [, y, m, d] = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/.exec(iso ?? '') ?? [];
  if (!y) return 'a date nobody recorded';
  return new Date(Date.UTC(Number(y), Number(m ?? 1) - 1, Number(d ?? 1), 12)).toLocaleDateString(
    'en-US',
    {
      year: 'numeric',
      ...(m ? { month: 'long' } : {}),
      ...(d ? { day: 'numeric' } : {}),
      timeZone: 'UTC',
    },
  );
}
/** "On November 3, 2026" but "in November 2026". */
const on = (iso: string | undefined) =>
  /^\d{4}(-\d{2})?$/.test(iso ?? '') ? `in ${day(iso)}` : `on ${day(iso)}`;
const LOINC = 'http://loinc.org',
  SNOMED = 'http://snomed.info/sct';
/** A code means something only with the list it comes from. A clinic's own list can use the same numbers. */
const has = (c: Coded | undefined, codes: readonly string[], system = LOINC) =>
  Boolean(
    c?.coding?.some((x) => x.system === system && x.code !== undefined && codes.includes(x.code)),
  );
const nameOf = (c: Coded | undefined) => (c?.text ?? c?.coding?.[0]?.display ?? '').trim();
const newest = <T>(all: readonly T[], at: (x: T) => string | undefined) =>
  [...all].sort((a, b) => (at(b) ?? '').localeCompare(at(a) ?? ''));
/** An allergy’s status is read only from the standard list for it, wherever that stands among the codes. */
const statusOf = (c: Coded | undefined, list: 'clinical' | 'verification') =>
  c?.coding?.find(
    (x) => x.system === `http://terminology.hl7.org/CodeSystem/allergyintolerance-${list}`,
  )?.code;
/** A status that is there and can't be read is said, so a person looks. It never hides a record. */
const statusNote = (a: Allergy) =>
  (a.clinicalStatus && statusOf(a.clinicalStatus, 'clinical') === undefined) ||
  (a.verificationStatus && statusOf(a.verificationStatus, 'verification') === undefined)
    ? ' Its status is recorded in a way this tool can’t read.'
    : '';
/** "Under 0.01" and "0.01" are different results. Leaving the sign out would change what the lab said. */
const SIGN: Readonly<Record<string, string>> = {
  '<': 'under ',
  '<=': 'at most ',
  '>': 'over ',
  '>=': 'at least ',
};
const unitOf = (q: Quantity) => (q.unit ?? q.code ?? '').trim();
/** A unit can be left out of a sentence where everyone knows it. A missing one is always said. */
const amount = (q: Quantity, unit = true) => {
  const u = unitOf(q);
  const behind = !u ? ' (unit not recorded)' : unit ? `${u === '%' ? '' : ' '}${u}` : '';
  return `${q.comparator ? (SIGN[q.comparator] ?? `${q.comparator} `) : ''}${q.value}${behind}`;
};
const titleOf = (r: Resource) =>
  nameOf((r as Observation).code) ||
  ({
    MedicationRequest: 'Medicine order',
    MedicationStatement: 'Medicine report',
    AllergyIntolerance: 'Allergy record',
  }[r.resourceType] ??
    r.resourceType);
const list = (items: readonly string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

/** “Over” already stands between the two numbers, so a sign can’t use it. */
const PRESSURE_SIGN: Readonly<Record<string, string>> = {
  ...SIGN,
  '>': 'more than ',
  '<': 'less than ',
};
/** The record's own unit. The ways of writing millimeters of mercury become one. */
function pressureUnit(q: Quantity) {
  const unit = unitOf(q);
  return /^mm ?(\[hg\]|hg)$/i.test(unit) ? 'mmHg' : unit;
}
/** The top and bottom numbers are found by code, because records don't promise an order. */
function pressure(o: Observation) {
  const part = (code: string) => o.component?.find((c) => has(c.code, [code]))?.valueQuantity;
  const high = part(SYSTOLIC),
    low = part(DIASTOLIC),
    top = high?.value,
    bottom = low?.value;
  if (!high || !low || top === undefined || bottom === undefined) return null;
  const number = (q: Quantity) =>
    `${q.comparator ? (PRESSURE_SIGN[q.comparator] ?? `${q.comparator} `) : ''}${q.value}`;
  const unit = pressureUnit(high),
    numbers = `${number(high)} over ${number(low)}`,
    label = unit ? ` ${unit}` : ' (unit not recorded)';
  return {
    top,
    bottom,
    unit,
    mixed: unit !== pressureUnit(low),
    exact: !high.comparator && !low.comparator,
    // In a sentence the usual unit goes without saying. Any other one, or none, is said.
    show: unit === 'mmHg' ? numbers : `${numbers}${label}`,
    full: `${numbers}${label}`,
  };
}
/** The same medicine can be written with its strength or form behind the name. A number inside a word belongs to it: B12 isn’t B6. */
const medicineName = (m: Medicine) =>
  (
    /^(?!\d+(?:[.,]\d+)?(?:\s|mg|mcg|ml|g\b))(?:[^\s,(]|\s(?!\s*\d))+/.exec(
      nameOf(m.medicationCodeableConcept),
    )?.[0] ?? ''
  )
    .toLowerCase()
    .replace(/\b(tablets?|capsules?|oral)\b/g, '')
    .trim();
const doseOf = (m: Medicine) =>
  list((m.dosageInstruction ?? m.dosage ?? []).map((x) => x.text?.trim() ?? '').filter(Boolean));
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** "1000 mg twice daily" and "1,000 mg twice a day" are the same dose. */
const plain = (dose: string) =>
  dose
    .toLowerCase()
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/(\d)(?=(?:mcg|mg|g|ml|units?|mmol\/l|miu\/l)\b)/g, '$1 ')
    .replace(/\bdaily\b/g, 'a day')
    .replace(/\bone time\b/g, 'once')
    .replace(/\s+/g, ' ');

/** Records nobody should rely on, and the reason. Shown to the reader, never dropped in silence. */
function unusable(r: Resource, patient: string): string | null {
  const status = r.status,
    who = ((r.subject ?? r.patient) as Ref | undefined)?.reference;
  if (who !== patient) return 'It isn’t filed under this patient';
  if (
    status === 'entered-in-error' ||
    statusOf((r as Allergy).verificationStatus, 'verification') === 'entered-in-error'
  )
    return 'The clinic marked it as a mistake';
  switch (r.resourceType) {
    case 'Observation': {
      const o = r as Observation;
      if (!Object.values(TESTS).some((t) => has(o.code, t.codes)))
        return 'It isn’t one of the tests this summary reads';
      if (
        status !== 'final' &&
        status !== 'amended' &&
        status !== 'corrected' &&
        status !== 'preliminary'
      )
        return 'The result was never finished';
      if (has(o.code, TESTS.bp.codes) ? !pressure(o) : o.valueQuantity?.value === undefined)
        return 'It has no value to read';
      if (has(o.code, TESTS.bp.codes) && pressure(o)?.mixed)
        return 'Its two numbers don’t have the same unit';
      return o.effectiveDateTime ? null : 'It has no date';
    }
    case 'MedicationRequest': {
      const m = r as Medicine;
      if (!medicineName(m)) return 'It doesn’t name the medicine';
      if (m.intent === 'proposal' || m.intent === 'plan' || m.intent === 'option')
        return 'It’s a suggestion, and not an order';
      return status === 'active' ||
        status === 'on-hold' ||
        status === 'stopped' ||
        status === 'cancelled' ||
        status === 'completed'
        ? null
        : 'It isn’t a finished order';
    }
    case 'MedicationStatement': {
      if (!medicineName(r)) return 'It doesn’t name the medicine';
      const from = (r as Medicine).informationSource?.reference ?? '';
      if (/(^|\/)Patient\//.test(from) && from !== patient && !from.endsWith(`/${patient}`))
        return 'It names a different patient as its source';
      return status === 'active' || status === 'stopped' || status === 'not-taken'
        ? null
        : 'It doesn’t say whether the patient takes it now';
    }
    case 'AllergyIntolerance': {
      const a = r as Allergy,
        clinical = statusOf(a.clinicalStatus, 'clinical');
      if (statusOf(a.verificationStatus, 'verification') === 'refuted')
        return 'The clinic ruled this out';
      if (clinical === 'inactive' || clinical === 'resolved') return `It’s marked as ${clinical}`;
      return nameOf(a.code) || has(a.code, Object.keys(NONE_KNOWN), SNOMED)
        ? null
        : 'It doesn’t say what the allergy is';
    }
    default:
      return 'This summary doesn’t read this kind of record';
  }
}

/* ---------- Writing the sentences ---------- */

function aboutTest(t: Test, observations: readonly Observation[], searched: string): Sentence[] {
  const T = TESTS[t],
    all = newest(
      observations.filter((o) => has(o.code, T.codes)),
      (o) => o.effectiveDateTime,
    );
  const done = all.filter((o) => o.status !== 'preliminary'),
    [last, before] = done,
    [first] = all;
  const out: Sentence[] = [];
  const show = (o: Observation, unit = true) =>
    t === 'bp' ? (pressure(o)?.show ?? '') : amount(o.valueQuantity ?? {}, unit);
  const source = (o: Observation, more = ''): Source => ({
    id: o.id,
    title: T.title,
    detail: `${t === 'bp' ? `${pressure(o)?.full ?? ''}, measured` : `${show(o)},`} ${day(o.effectiveDateTime)}${more}`,
  });

  // A newer result that isn't final is news. It must not hide behind the older one, or behind "not found".
  if (first?.status === 'preliminary')
    out.push({
      id: `${t}-pending`,
      about: T.title,
      kind: 'pending',
      text: `A ${T.title.toLowerCase()} result of ${show(first)} from ${day(first.effectiveDateTime)} isn’t final yet.`,
      sources: [source(first, ', not final')],
      ask: 'Find out whether the final result is in.',
    });
  if (!last) {
    if (!first)
      out.push({
        id: t,
        about: T.title,
        kind: 'missing',
        text: T.none,
        sources: [],
        searched,
        ask: T.ask,
      });
    return out;
  }

  const now = t === 'bp' ? pressure(last) : null,
    was = now && before ? pressure(before) : null;
  if (now && before && was) {
    const today = done.filter((o) => day(o.effectiveDateTime) === day(last.effectiveDateTime)),
      sameDay = today.length > 1;
    // "Up" and "down" are only said when both numbers moved that way, or one did and the other stayed.
    const a = Math.sign(now.top - was.top),
      b = Math.sign(now.bottom - was.bottom);
    // Numbers in different units, or known only as “more than”, can’t be said to have gone up or down.
    const comparable = now.unit === was.unit && now.exact && was.exact;
    const move = !comparable
      ? 'after'
      : a + b > 0
        ? 'up from'
        : a + b < 0
          ? 'down from'
          : a === 0
            ? 'the same as'
            : 'after';
    out.push({
      id: t,
      about: T.title,
      kind: 'fact',
      text: sameDay
        ? `Blood pressure was measured ${today.length === 2 ? 'twice' : `${today.length} times`} ${on(last.effectiveDateTime)}: ${list(today.map((o) => show(o)))}.`
        : `${T.say} was ${now.show} ${on(last.effectiveDateTime)}, ${move} ${now.unit === was.unit ? was.show : was.full} ${on(before.effectiveDateTime)}.`,
      sources: [
        source(last),
        source(before),
        ...(sameDay ? today.slice(2).map((o) => source(o)) : []),
      ],
    });
    return out;
  }
  // Whether a result is high comes from the lab's own range in the record. This code has no opinion.
  const { value = 0, comparator } = last.valueQuantity ?? {},
    low = last.referenceRange?.[0]?.low?.value,
    high = last.referenceRange?.[0]?.high?.value;
  // Two numbers in different units can’t be compared. A range that names no unit is read in the result’s.
  const value_ = last.valueQuantity ?? {},
    names = (q: Quantity) => [q.unit, q.code].flatMap((u) => (u ? [u.trim()] : []));
  const other = [last.referenceRange?.[0]?.low, last.referenceRange?.[0]?.high].find(
    (q) => q && names(q).length > 0 && !names(q).some((u) => names(value_).includes(u)),
  );
  const range =
    now || comparator || !unitOf(value_) || (low === undefined && high === undefined)
      ? ''
      : other
        ? `, not compared with the lab’s range, which is in ${unitOf(other)}`
        : `, ${high !== undefined && value > high ? 'above' : low !== undefined && value < low ? 'below' : 'inside'} the lab’s range of ${low === undefined ? `up to ${high}` : high === undefined ? `${low} or more` : `${low} to ${high}`}`;
  out.push({
    id: t,
    about: T.title,
    kind: 'fact',
    text: `${T.say} was ${show(last, T.unit)} ${on(last.effectiveDateTime)}${range}.`,
    sources: [source(last, range)],
  });
  return out;
}

/** What one record says about one medicine. */
interface Voice {
  line: string;
  dose: string | null;
  src: Source;
  from: 'order' | 'report';
  at: string | undefined;
}

function voiceOf(m: Medicine, name: string): Voice {
  const dose = doseOf(m),
    order = m.resourceType === 'MedicationRequest',
    at = order ? m.authoredOn : m.dateAsserted,
    status = m.status;
  // Only the record can say who said it. When it doesn't, nobody gets the words put in their mouth.
  const from = m.informationSource?.reference ?? '';
  const who = from.startsWith('RelatedPerson')
    ? 'someone close to the patient'
    : from.startsWith('Practitioner')
      ? 'a clinician'
      : /(^|\/)Patient\//.test(from)
        ? 'the patient'
        : null;
  const src = (words: string): Source => ({
    id: m.id,
    title: order ? 'Medicine order' : who ? `What ${who} reports` : 'Source not stated',
    detail: `${nameOf(m.medicationCodeableConcept)} ${dose || 'with no dose written'}, ${words} ${day(at)}`,
  });
  if (order) {
    if (m.doNotPerform)
      return {
        line: `The chart says not to give ${name}, written ${on(at)}.`,
        dose: null,
        src: src('not to be given,'),
        from: 'order',
        at,
      };
    if (status === 'on-hold')
      return {
        line: `The order for ${name} from ${day(at)} is on hold.`,
        dose: null,
        src: src('on hold, ordered'),
        from: 'order',
        at,
      };
    if (status !== 'active')
      return {
        line: `The clinic ended its order for ${name} from ${day(at)}.`,
        dose: null,
        src: src('ended, ordered'),
        from: 'order',
        at,
      };
    return {
      line: `The order from ${day(at)} says ${name} ${dose || 'with no dose'}.`,
      dose,
      src: src('ordered'),
      from: 'order',
      at,
    };
  }
  const when = on(at),
    start = capital(when);
  if (status !== 'active')
    return {
      line: who
        ? `${start} ${who} reported not taking ${name}.`
        : `A report dated ${day(at)}, source not stated, says ${name} is not being taken.`,
      dose: null,
      src: { ...src('reported'), detail: `Not taking ${name}, reported ${day(at)}` },
      from: 'report',
      at,
    };
  return {
    line: who
      ? `${start} ${who} reported taking ${name} ${dose || 'with no dose given'}.`
      : `A report dated ${day(at)}, source not stated, lists ${name} ${dose || 'with no dose given'}.`,
    dose,
    src: src('reported'),
    from: 'report',
    at,
  };
}

function aboutMedicine(
  name: string,
  medicines: readonly Medicine[],
  observations: readonly Observation[],
  searched: string,
): Sentence[] {
  const mine = medicines.filter((m) => medicineName(m) === name);
  const orders = newest(
      mine.filter((m) => m.resourceType === 'MedicationRequest'),
      (m) => m.authoredOn,
    ),
    [report] = newest(
      mine.filter((m) => m.resourceType === 'MedicationStatement'),
      (m) => m.dateAsserted,
    );
  const live = orders.filter((o) => o.status === 'active' || o.status === 'on-hold'),
    ended = orders.filter((o) => !live.includes(o));
  // An ended order matters when the patient still reports taking the medicine and no other order explains it.
  const spoken = [
    ...live,
    ...(live.length === 0 && ended[0] && report?.status === 'active' ? [ended[0]] : []),
    ...(report ? [report] : []),
  ];
  const voices = spoken.map((m) => voiceOf(m, name)),
    [first, second, ...rest] = voices;
  if (!first) return [];
  const id = `medicine-${name.replace(/\W+/g, '-')}`,
    about = capital(name),
    out: Sentence[] = [];
  const agree = voices.every(
    (v) => v.dose !== null && v.dose !== '' && plain(v.dose) === plain(first.dose ?? ''),
  );
  const nobodyTakesIt = voices.every((v) => v.dose === null);

  if (second && !agree && !nobodyTakesIt)
    out.push({
      id,
      about,
      kind: 'conflict',
      text: voices.map((v) => v.line).join(' '),
      sources: [first.src, second.src, ...rest.map((v) => v.src)],
      ask: voices.some((v) => v.dose === null)
        ? `Ask whether the patient takes ${name}, and settle the order.`
        : `Ask which ${name} dose is right.`,
    });
  else if (second && agree && report)
    out.push({
      id,
      about,
      kind: 'fact',
      text: `The order from ${day(first.at)} and the report from ${day(report.dateAsserted)} agree: ${name} ${first.dose}.`,
      sources: [first.src, second.src, ...rest.map((v) => v.src)],
    });
  // An order proves what was prescribed. It doesn't prove that anyone takes it.
  else if (first.dose !== null && first.from === 'order')
    out.push({
      id,
      about,
      kind: 'fact',
      text: `Prescribed ${name} ${first.dose || 'with no dose written'} ${on(first.at)}. Nothing here says whether the patient takes it.`,
      sources: [first.src, ...voices.slice(1).map((v) => v.src)],
    });
  else
    out.push({
      id,
      about,
      kind: 'fact',
      text: `${voices.map((v) => v.line).join(' ')}${first.dose !== null ? ' This clinic has no order under that name.' : ''}`,
      sources: [first.src, ...voices.slice(1).map((v) => v.src)],
    });

  const rule = RECHECK.find((r) => r.medicine === name),
    order = live[0];
  const test =
    rule &&
    newest(
      observations.filter((o) => has(o.code, TESTS[rule.test].codes)),
      (o) => o.effectiveDateTime,
    )[0];
  if (
    rule &&
    order?.authoredOn &&
    test?.effectiveDateTime &&
    order.authoredOn > test.effectiveDateTime
  ) {
    const old = orders[orders.indexOf(order) + 1],
      changed = old && doseOf(old) && doseOf(order) && plain(doseOf(old)) !== plain(doseOf(order));
    out.push({
      id: `recheck-${rule.test}`,
      about: TESTS[rule.test].title,
      kind: 'missing',
      text: `No ${rule.name} was found since ${changed ? `the ${name} dose changed` : `the ${name} order`} ${on(order.authoredOn)}.`,
      sources: [voiceOf(order, name).src, ...(changed ? [voiceOf(old, name).src] : [])],
      searched,
      ask: TESTS[rule.test].ask,
    });
  }
  return out;
}

function aboutAllergies(all: readonly Allergy[], searched: string, unread: boolean): Sentence[] {
  const saysNone = (a: Allergy) => {
    const code = Object.keys(NONE_KNOWN).find((c) => has(a.code, [c], SNOMED));
    if (code) return NONE_KNOWN[code];
    const [written, drug, d] = NONE_WRITTEN.exec(nameOf(a.code)) ?? [];
    return written && (drug || d ? DRUGS_ONLY : 'no known allergies');
  };
  const known = all.filter((a) => !saysNone(a)),
    [none] = newest(all.filter(saysNone), (a) => a.recordedDate);
  const say = (a: Allergy) => {
    const reactions = (a.reaction ?? [])
      .flatMap((r) => (r.manifestation ?? []).map((m) => nameOf(m).toLowerCase()))
      .filter(Boolean);
    const sure = statusOf(a.verificationStatus, 'verification'),
      unsure = sure === 'unconfirmed' || sure === 'presumed';
    return `${unsure ? 'Unconfirmed allergy' : 'Allergy'} on file: ${nameOf(a.code).toLowerCase()}, ${reactions.length ? `with ${list(reactions)}` : 'with no reaction written down'}${a.criticality === 'high' ? ', marked high risk' : ''}. Recorded ${day(a.recordedDate)}.${statusNote(a)}`;
  };
  const source = (a: Allergy, text: string): Source => ({
    id: a.id,
    title: 'Allergy record',
    detail: text,
  });
  const noneText =
    none &&
    `${capital(on(none.recordedDate))} the chart recorded ${saysNone(none)}.${statusNote(none)}`;
  // “No known drug allergies” says nothing about peanuts. Without a category in the record, a person has to look.
  const isDrug = (a: Allergy) =>
    !a.category?.length || a.category.some((c) => c === 'medication' || c === 'biologic');
  const against = none && saysNone(none) === DRUGS_ONLY ? known.filter(isDrug) : known;
  const [first, ...rest] = known;
  const noneFact = (source_: Source, text: string): Sentence => ({
    id: 'allergy',
    about: 'Allergies',
    kind: 'fact',
    text,
    sources: [source_],
  });
  if (first && none && noneText && against.length > 0)
    return [
      {
        id: 'allergy',
        about: 'Allergies',
        kind: 'conflict',
        text: `${known.map(say).join(' ')} ${noneText}`,
        sources: [
          source(first, say(first)),
          source(none, noneText),
          ...rest.map((a) => source(a, say(a))),
        ],
        ask: 'Ask about allergies, and correct the chart.',
      },
    ];
  if (first || (none && noneText))
    return [
      ...known.map((a): Sentence => ({
        id: `allergy-${a.id}`,
        about: 'Allergies',
        kind: 'fact',
        text: say(a),
        sources: [source(a, say(a))],
      })),
      ...(none && noneText ? [noneFact(source(none, noneText), noneText)] : []),
    ];
  return [
    {
      id: 'allergy',
      about: 'Allergies',
      kind: 'missing',
      text: unread
        ? 'The chart has an allergy record, but this summary can’t use it.'
        : 'No allergy record was found.',
      sources: [],
      searched: unread
        ? 'Look under “Records it didn’t use” for the reason.'
        : `${searched} No record doesn’t mean no allergies.`,
      ask: 'Ask about allergies.',
    },
  ];
}

const NOTES: readonly string[] = ['DocumentReference', 'Composition', 'ClinicalImpression'];

export function buildSummary(
  all: readonly Resource[],
  lookFor: readonly Test[],
  patient: string,
): Summary {
  const good = all.filter((r) => !unusable(r, patient));
  const of = <T extends Resource>(...types: string[]) =>
    good.filter((r) => types.includes(r.resourceType)) as T[];
  // Only what the rules can use was searched. Notes are text, and nothing here reads them.
  const whole = all.length === 1 ? 'the 1 record' : `all ${all.length} records`,
    part = `${good.length} of ${all.length} records`,
    notes = all.some((r) => NOTES.includes(r.resourceType)) ? ' Notes weren’t searched.' : '';
  const searched = `Looked through ${good.length === all.length ? whole : part} from this clinic.${notes} Another clinic may have one.`;
  const byCode = `${searched} Tests are found by their code, so one filed under a code this tool doesn’t know won’t show up.`;
  const observations = of<Observation>('Observation'),
    medicines = of<Medicine>('MedicationRequest', 'MedicationStatement');
  const sentences = [
    ...aboutAllergies(
      of<Allergy>('AllergyIntolerance'),
      searched,
      all.some((r) => r.resourceType === 'AllergyIntolerance'),
    ),
    ...lookFor.flatMap((t) => aboutTest(t, observations, byCode)),
    ...[...new Set(medicines.map(medicineName))].flatMap((name) =>
      aboutMedicine(name, medicines, observations, byCode),
    ),
  ];
  // What needs a second look comes first, because the end of a list is the part people skim.
  const order = { conflict: 0, pending: 1, missing: 2, fact: 3 } as const;
  sentences.sort((a, b) => order[a.kind] - order[b.kind]);

  const cited = new Set(sentences.flatMap((x) => x.sources.map((s) => s.id)));
  const whyNot = (r: Resource) =>
    unusable(r, patient) ??
    (r.resourceType === 'Observation'
      ? lookFor.some((t) => has((r as Observation).code, TESTS[t].codes))
        ? 'There’s a newer one'
        : 'It wasn’t looked for in this kind of visit'
      : r.resourceType === 'MedicationRequest' && r.status !== 'active'
        ? 'The order is no longer active'
        : 'There’s a newer one');
  return {
    sentences,
    used: cited.size,
    unused: all
      .filter((r) => !cited.has(r.id))
      .map((r) => ({ id: r.id, title: titleOf(r), why: whyNot(r) })),
  };
}

/* ---------- Checking ---------- */

export const OUT_REASONS = [
  'The record is wrong',
  'The sentence doesn’t match its record',
  'Not needed for this visit',
] as const;
export type OutReason = (typeof OUT_REASONS)[number];
export type Answer =
  { is: 'kept' } | { is: 'reworded'; text: string } | { is: 'out'; why: OutReason; note: string };
export type Answers = Readonly<Record<string, Answer>>;
export interface State {
  answers: Readonly<Record<string, Answers>>;
  ready: Readonly<Record<string, boolean>>;
}
export const EMPTY: State = { answers: {}, ready: {} };

export interface Visit {
  id: string;
  name: string;
  born: string;
  number: string;
  time: string;
  reason: string;
  lookFor: readonly Test[];
  records: readonly Resource[];
}

export const answersOf = (s: State, visit: string): Answers => s.answers[visit] ?? {};
export const left = (summary: Summary, answers: Answers) =>
  summary.sentences.filter((x) => !answers[x.id]);
const put = (s: State, visit: string, answers: Answers): State => ({
  answers: { ...s.answers, [visit]: answers },
  ready: { ...s.ready, [visit]: false },
});

/** Calling a record wrong has to say how, or nobody could correct it. A sentence with no record behind it can't have a wrong one. */
export const canLeaveOut = (x: Sentence, why: OutReason, note: string) =>
  why !== 'The record is wrong' || (x.sources.length > 0 && note.trim() !== '');

/** Changing any answer means the visit has to be marked ready again. */
export function answer(s: State, visit: string, x: Sentence, a: Answer): State {
  if (a.is === 'out' && !canLeaveOut(x, a.why, a.note)) return s;
  if (a.is === 'reworded') {
    const text = a.text.trim();
    if (!text) return s;
    a = text === x.text ? { is: 'kept' } : { is: 'reworded', text };
  }
  return put(s, visit, { ...answersOf(s, visit), [x.id]: a });
}
export function takeBack(s: State, visit: string, id: string): State {
  if (!answersOf(s, visit)[id]) return s;
  return put(
    s,
    visit,
    Object.fromEntries(Object.entries(answersOf(s, visit)).filter(([k]) => k !== id)),
  );
}
export const markReady = (s: State, visit: string, summary: Summary): State =>
  left(summary, answersOf(s, visit)).length > 0 || s.ready[visit]
    ? s
    : { ...s, ready: { ...s.ready, [visit]: true } };
export const reopen = (s: State, visit: string): State =>
  s.ready[visit] ? { ...s, ready: { ...s.ready, [visit]: false } } : s;

const DATES =
  /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)(?: \d{1,2},)? \d{4}\b/g;
const PARTS =
  /\d+(?:\.\d+)? over \d+(?:\.\d+)?|\d+(?:\.\d+)?(?:\s*(?:mcg|mg|g|ml|units?|mmol\/l|miu\/l|%))?|\b(?:once|twice|(?:two|three|four|\d) times) a (?:day|week)\b|\bevery \w+ hours?\b/gi;
const parts = (t: string) =>
  plain(t.replace(DATES, ' '))
    // “142/88” is how most people write a blood pressure. A date such as 11/03/2026 isn’t one.
    .replace(/(?<![\d/])(\d{2,3})\/(\d{2,3})(?![\d/])/g, '$1 over $2')
    .match(PARTS)
    ?.map((p) => p.trim()) ?? [];
/** Amounts, units and "how often" that no record behind the sentence contains. A slip in a dose looks just like a dose. */
export function unfamiliar(text: string, x: Sentence): readonly string[] {
  const known = [x.text, ...x.sources.map((s) => s.detail)].join(' ');
  const amounts = new Set(parts(known)),
    dates = new Set(known.match(DATES) ?? []);
  // A bare number counts as known when a record has it with a unit. The other way round is how a wrong unit slips in.
  const bare = new Set([...amounts].map((p) => p.split(' ')[0]));
  return [
    ...new Set([
      ...(text.match(DATES) ?? []).filter((d) => !dates.has(d)),
      ...parts(text)
        .filter((p) => !amounts.has(p) && !(/^[\d.]+$/.test(p) && bare.has(p)))
        .map((p) => p.replace(/^\d{4,}(?= )/, (n) => Number(n).toLocaleString('en-US'))),
    ]),
  ];
}

/* ---------- The note ---------- */

export interface NoteParts {
  record: readonly string[];
  words: readonly string[];
  ask: readonly string[];
  fix: readonly string[];
  unchecked: readonly string[];
}
export function noteParts(summary: Summary, answers: Answers): NoteParts {
  const record: string[] = [],
    words: string[] = [],
    ask: string[] = [],
    fix: string[] = [],
    unchecked: string[] = [];
  for (const x of summary.sentences) {
    const a = answers[x.id];
    if (!a) unchecked.push(x.about);
    // The clinician's words never pass for the record's, and what the record said stays beside them.
    else if (a.is === 'reworded')
      words.push(
        `${a.text} (${x.kind === 'conflict' ? 'The records still disagree' : 'The draft said'}: ${x.text})`,
      );
    else if (a.is === 'kept') {
      if (x.kind === 'fact') record.push(x.text);
      else ask.push(`${x.text} ${x.ask}`);
    } else if (a.why === 'The record is wrong')
      fix.push(
        `${x.about}: ${a.note.trim()} (The record behind this: ${x.sources.map((s) => s.detail).join('; ')})`,
      );
  }
  return { record, words, ask, fix, unchecked };
}

export const NOTE_HEADINGS = {
  ask: 'To follow up',
  record: 'From the record',
  words: 'In the clinician’s words',
  fix: 'Records to correct',
} as const;
export const NOTE_ORDER = ['ask', 'record', 'words', 'fix'] as const;
export const age = (born: string, today: string) =>
  Number(today.slice(0, 4)) - Number(born.slice(0, 4)) - (today.slice(5) < born.slice(5) ? 1 : 0);
/** The first lines say who and when, and what is still unchecked, so a copied note can't pass for a finished one. */
export function noteText(visit: Visit, date: string, p: NoteParts): string {
  const head = [
    `${visit.name}, born ${day(visit.born)}, record ${visit.number}`,
    `${visit.reason}, ${date}, ${visit.time}`,
  ];
  if (p.unchecked.length > 0)
    head.push(`NOT FINISHED. Still unchecked: ${list([...new Set(p.unchecked)])}.`);
  return [
    head.join('\n'),
    ...NOTE_ORDER.flatMap((k) =>
      p[k].length ? [`${NOTE_HEADINGS[k]}\n${p[k].map((t) => `- ${t}`).join('\n')}`] : [],
    ),
  ].join('\n\n');
}
