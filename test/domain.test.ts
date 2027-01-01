import { describe, expect, it } from 'vitest';
import {
  EMPTY,
  age,
  answer,
  answersOf,
  buildSummary,
  canLeaveOut,
  day,
  left,
  markReady,
  noteParts,
  noteText,
  reopen,
  takeBack,
  unfamiliar,
} from '../src/domain';
import type { Resource, Sentence, State, Summary, Test } from '../src/domain';
import { DATE, TODAY, VISITS, summaryOf, visitById } from '../src/visits';

const visit = (id: string) => {
  const v = visitById(id);
  if (!v) throw new Error(`No visit ${id}`);
  return v;
};
const sentence = (s: Summary, id: string): Sentence => {
  const x = s.sentences.find((y) => y.id === id);
  if (!x) throw new Error(`No sentence ${id}`);
  return x;
};
const [walter, marisol, lena, amir] = ['walter', 'marisol', 'lena', 'amir'].map((id) =>
  summaryOf(visit(id)),
) as [Summary, Summary, Summary, Summary];
const without = (id: string, drop: string) =>
  buildSummary(
    visit(id).records.filter((r) => r.id !== drop),
    visit(id).lookFor,
    `Patient/${id}`,
  );
const changed = (id: string, record: string, change: object) =>
  buildSummary(
    visit(id).records.map((r): Resource => (r.id === record ? { ...r, ...change } : r)),
    visit(id).lookFor,
    `Patient/${id}`,
  );

/* Small charts for the cases the made-up morning doesn't have. */
const subject = { reference: 'Patient/x' },
  coded = (code: string) => ({
    coding: [
      { system: /^\d{6,}$/.test(code) ? 'http://snomed.info/sct' : 'http://loinc.org', code },
    ],
  });
const build = (records: readonly Resource[], lookFor: readonly Test[] = []) =>
  buildSummary(records, lookFor, 'Patient/x');
const order = (
  id: string,
  name: string,
  dose: string,
  on: string,
  more: object = {},
): Resource => ({
  resourceType: 'MedicationRequest',
  id,
  status: 'active',
  intent: 'order',
  subject,
  medicationCodeableConcept: { text: name },
  ...(dose ? { dosageInstruction: [{ text: dose }] } : {}),
  authoredOn: on,
  ...more,
});
const report = (
  id: string,
  name: string,
  dose: string,
  on: string,
  more: object = {},
): Resource => ({
  resourceType: 'MedicationStatement',
  id,
  status: 'active',
  subject,
  informationSource: subject,
  medicationCodeableConcept: { text: name },
  ...(dose ? { dosage: [{ text: dose }] } : {}),
  dateAsserted: on,
  ...more,
});
const result = (
  id: string,
  code: string,
  valueQuantity: object,
  on: string,
  more: object = {},
): Resource => ({
  resourceType: 'Observation',
  id,
  status: 'final',
  subject,
  code: { ...coded(code), text: 'A test' },
  effectiveDateTime: on,
  valueQuantity,
  ...more,
});
const allergy = (id: string, text: string, more: object = {}): Resource => ({
  resourceType: 'AllergyIntolerance',
  id,
  patient: subject,
  code: { text },
  recordedDate: '2020-01-02',
  ...more,
});
const about = (s: Summary, name: string) => s.sentences.filter((x) => x.about === name);

describe('every sentence can be traced', () => {
  it('to records that exist, and never to one on the unused list', () => {
    for (const v of VISITS) {
      const s = summaryOf(v),
        ids = new Set(v.records.map((r) => r.id)),
        unused = new Set(s.unused.map((r) => r.id));
      for (const x of s.sentences)
        for (const src of x.sources) {
          expect(ids.has(src.id)).toBe(true);
          expect(unused.has(src.id)).toBe(false);
        }
    }
  });
  it('or says where it looked', () => {
    for (const v of VISITS)
      for (const x of summaryOf(v).sentences)
        if (x.kind === 'missing') expect(x.searched).toMatch(/^Looked through/);
  });
  it('with a date for everything a record says', () => {
    for (const v of VISITS)
      for (const x of summaryOf(v).sentences)
        if (x.kind !== 'missing') expect(x.text).toMatch(/20\d\d/);
  });
  it('and every record is either behind a sentence or listed as unused', () => {
    for (const v of VISITS) {
      const s = summaryOf(v);
      expect(s.used + s.unused.length).toBe(v.records.length);
    }
  });
});

it('puts what needs a second look first, and then allergies', () => {
  expect(marisol.sentences.map((x) => x.kind)).toEqual([
    'conflict',
    'fact',
    'fact',
    'fact',
    'fact',
  ]);
  expect(lena.sentences.map((x) => x.kind)).toEqual(['missing', 'missing', 'fact', 'fact', 'fact']);
  expect(walter.sentences[0]?.about).toBe('Allergies');
});

describe('results', () => {
  it('compares the last two blood pressures in the right order', () =>
    expect(sentence(marisol, 'bp').text).toBe(
      'Blood pressure was 142 over 88 on November 3, 2026, up from 134 over 84 on June 2, 2026.',
    ));
  it('doesn’t say up or down when the two numbers moved apart', () => {
    const s = changed('marisol', 'marisol-bp-1', {
      component: [
        { code: coded('8480-6'), valueQuantity: { value: 134 } },
        { code: coded('8462-4'), valueQuantity: { value: 92 } },
      ],
    });
    expect(sentence(s, 'bp').text).toContain(', after 134 over 92');
  });
  it('gives two readings from one day side by side', () =>
    expect(
      sentence(changed('marisol', 'marisol-bp-1', { effectiveDateTime: '2026-11-03' }), 'bp').text,
    ).toBe('Blood pressure was measured twice on November 3, 2026: 142 over 88 and 134 over 84.'));
  it('takes “above” and “inside” from the lab’s own range', () => {
    expect(sentence(lena, 'tsh').text).toBe(
      'The last thyroid test (TSH) was 8.1 mIU/L on September 8, 2026, above the lab’s range of 0.4 to 4.5.',
    );
    expect(sentence(walter, 'potassium').text).toContain('inside the lab’s range of 3.5 to 5.1');
  });
  it('gives no opinion when the record has no range', () =>
    expect(sentence(marisol, 'a1c').text).toBe(
      'The last A1c, a three-month blood sugar average, was 7.9% on November 3, 2026.',
    ));
  it('finds a test by its code, whatever the clinic calls it', () => {
    expect(
      sentence(
        changed('marisol', 'marisol-a1c', {
          code: { ...coded('17856-6'), text: 'HbA1c (local lab)' },
        }),
        'a1c',
      ).kind,
    ).toBe('fact');
    expect(
      build([result('t', '11580-8', { value: 2 }, '2026-01-03')], ['tsh']).sentences.some(
        (x) => x.id === 'tsh' && x.kind === 'fact',
      ),
    ).toBe(true);
  });
  it('keeps the sign in “under 0.01”, and doesn’t compare it with a range', () => {
    const [x] = about(
      build(
        [
          result('t', '3016-3', { value: 0.01, unit: 'mIU/L', comparator: '<' }, '2026-01-03', {
            referenceRange: [{ low: { value: 0.4 } }],
          }),
        ],
        ['tsh'],
      ),
      'Thyroid test',
    );
    expect(x?.text).toBe('The last thyroid test (TSH) was under 0.01 mIU/L on January 3, 2026.');
  });
  it('says a newer result isn’t final, beside the last final one', () => {
    const both = about(
      build(
        [
          result('new', '2823-3', { value: 6.4, unit: 'mmol/L' }, '2027-01-03', {
            status: 'preliminary',
          }),
          result('old', '2823-3', { value: 4.4, unit: 'mmol/L' }, '2026-01-03'),
        ],
        ['potassium'],
      ),
      'Potassium',
    );
    expect(both.map((x) => x.kind)).toEqual(['pending', 'fact']);
    expect(both[0]?.text).toBe(
      'A potassium result of 6.4 mmol/L from January 3, 2027 isn’t final yet.',
    );
  });
  it('says when a test wasn’t found', () =>
    expect(sentence(without('marisol', 'marisol-kidney'), 'kidney')).toMatchObject({
      kind: 'missing',
      searched: expect.stringContaining('all 6 records') as unknown,
    }));
  it('never makes a date more exact than the record', () =>
    expect(['2026', '2026-10', '2026-10-03T23:30:00-08:00', undefined].map(day)).toEqual([
      '2026',
      'October 2026',
      'October 3, 2026',
      'a date nobody recorded',
    ]));
});

describe('records it won’t use', () => {
  it('leaves out a reading the clinic marked as a mistake', () => {
    expect(walter.unused).toEqual([
      { id: 'walter-bp-2', title: 'Blood pressure', why: 'The clinic marked it as a mistake' },
    ]);
    expect(sentence(walter, 'bp').text).not.toContain('228');
  });
  it('leaves out another patient’s record', () => {
    const s = changed('marisol', 'marisol-a1c', { subject: { reference: 'Patient/walter' } });
    expect(s.unused[0]?.why).toBe('It isn’t filed under this patient');
    expect(sentence(s, 'a1c').kind).toBe('missing');
  });
  it('leaves out a result with no value or no date', () => {
    expect(changed('marisol', 'marisol-a1c', { valueQuantity: undefined }).unused[0]?.why).toBe(
      'It has no value to read',
    );
    expect(changed('marisol', 'marisol-a1c', { effectiveDateTime: undefined }).unused[0]?.why).toBe(
      'It has no date',
    );
    expect(
      changed('lena', 'lena-bp-1', { component: [] })
        .sentences.map((x) => x.text)
        .join(),
    ).not.toContain('undefined');
  });
  it('lists what it can’t read, so nobody thinks it was considered', () =>
    expect(
      build([{ resourceType: 'Condition', id: 'c', subject, code: { text: 'Pregnancy' } }]).unused,
    ).toEqual([
      { id: 'c', title: 'Pregnancy', why: 'This summary doesn’t read this kind of record' },
    ]));
});

describe('medicines', () => {
  it('shows both doses when records disagree, and picks neither', () => {
    const x = sentence(marisol, 'medicine-metformin');
    expect(x.kind).toBe('conflict');
    expect(x.text).toBe(
      'The order from June 2, 2026 says metformin 500 mg twice a day. On December 15, 2026 the patient reported taking metformin 1,000 mg twice a day.',
    );
    expect(x.sources).toHaveLength(2);
  });
  it('shows two active orders that disagree', () =>
    expect(
      build([
        order('a', 'Lisinopril', '20 mg once a day', '2026-01-01'),
        order('b', 'Lisinopril', '10 mg once a day', '2026-02-01'),
      ]).sentences.find((x) => x.about === 'Lisinopril'),
    ).toMatchObject({ kind: 'conflict', sources: [{ id: 'b' }, { id: 'a' }] }));
  it('says so when the order and the report agree, however the dose is written', () => {
    expect(sentence(walter, 'medicine-lisinopril').text).toBe(
      'The order from July 14, 2026 and the report from December 21, 2026 agree: lisinopril 20 mg once a day.',
    );
    expect(
      about(
        build([
          order('a', 'Metformin 500 mg tablet', '1000 mg twice daily', '2026-01-01'),
          report('b', 'Metformin', '1,000 mg twice a day', '2026-02-01'),
        ]),
        'Metformin',
      )[0]?.kind,
    ).toBe('fact');
  });
  it('says “prescribed”, never “takes”, when only the order is known', () =>
    expect(sentence(without('walter', 'walter-reported'), 'medicine-lisinopril').text).toBe(
      'Prescribed lisinopril 20 mg once a day on July 14, 2026. Nothing here says whether the patient takes it.',
    ));
  it('says who said it when there is no order', () => {
    expect(sentence(amir, 'medicine-ibuprofen').text).toBe(
      'On December 22, 2026 the patient reported taking ibuprofen 400 mg when needed. This clinic has no order under that name.',
    );
    expect(
      about(
        build([
          report('b', 'Aspirin', '81 mg once a day', '2026-02-01', {
            informationSource: { reference: 'RelatedPerson/1' },
          }),
        ]),
        'Aspirin',
      )[0]?.text,
    ).toContain('someone close to the patient reported');
  });
  it('never guesses who said it', () => {
    const said = (informationSource: { reference: string } | undefined, status = 'active') =>
      about(
        build([
          report('b', 'Aspirin', '81 mg once a day', '2026-02-01', { informationSource, status }),
        ]),
        'Aspirin',
      )[0];
    for (const source of [undefined, { reference: 'Organization/1' }]) {
      const x = said(source);
      expect(x?.text).toContain('source not stated, lists aspirin 81 mg once a day');
      expect(x?.text).not.toContain('patient reported');
      expect(x?.sources[0]?.title).toBe('Source not stated');
    }
    expect(said(undefined, 'not-taken')?.text).toContain('source not stated, says aspirin is not');
    expect(said({ reference: 'Patient/x' })?.sources[0]?.title).toBe('What the patient reports');
    expect(said({ reference: 'PractitionerRole/1' })?.text).toContain('a clinician reported');
  });
  it('asks when the patient isn’t taking what was ordered', () => {
    const [x] = about(
      build([
        order('a', 'Warfarin', '5 mg once a day', '2026-01-01'),
        report('b', 'Warfarin', '', '2026-02-01', { status: 'not-taken' }),
      ]),
      'Warfarin',
    );
    expect(x).toMatchObject({
      kind: 'conflict',
      ask: 'Ask whether the patient takes warfarin, and settle the order.',
    });
    expect(x?.text).toContain('the patient reported not taking warfarin');
  });
  it('asks when the clinic ended an order and the patient still takes it', () => {
    const [x] = about(
      build([
        order('a', 'Warfarin', '5 mg once a day', '2026-01-01', { status: 'stopped' }),
        report('b', 'Warfarin', '5 mg once a day', '2026-02-01'),
      ]),
      'Warfarin',
    );
    expect(x?.kind).toBe('conflict');
    expect(x?.text).toContain('The clinic ended its order for warfarin');
  });
  it('never turns “don’t give” or “on hold” into a prescription', () => {
    expect(
      about(
        build([order('a', 'Ibuprofen', '', '2026-01-01', { doNotPerform: true })]),
        'Ibuprofen',
      )[0]?.text,
    ).toBe('The chart says not to give ibuprofen, written on January 1, 2026.');
    expect(
      about(
        build([order('a', 'Warfarin', '5 mg once a day', '2026-01-01', { status: 'on-hold' })]),
        'Warfarin',
      )[0]?.text,
    ).toBe('The order for warfarin from January 1, 2026 is on hold.');
  });
  it('keeps every line of a dose that has two', () =>
    expect(
      about(
        build([
          order('a', 'Insulin glargine', '', '2026-01-01', {
            dosageInstruction: [{ text: '20 units in the morning' }, { text: '30 units at night' }],
          }),
        ]),
        'Insulin glargine',
      )[0]?.text,
    ).toContain('20 units in the morning and 30 units at night'));
});

describe('a result that is too old to answer the question', () => {
  it('is called out when the dose changed after the test', () => {
    const x = sentence(lena, 'recheck-tsh');
    expect(x.text).toBe(
      'No thyroid test (TSH) was found since the levothyroxine dose changed on September 15, 2026.',
    );
    expect(x.sources).toHaveLength(2);
  });
  it('doesn’t call a renewal a new dose', () =>
    expect(
      sentence(
        changed('lena', 'lena-order-1', { dosageInstruction: [{ text: '75 mcg once daily' }] }),
        'recheck-tsh',
      ).text,
    ).toContain('since the levothyroxine order'));
  it('isn’t when the test came later', () =>
    expect(
      changed('lena', 'lena-tsh', { effectiveDateTime: '2026-11-10' }).sentences.some(
        (x) => x.id === 'recheck-tsh',
      ),
    ).toBe(false));
  it('isn’t said twice when there was never a test', () =>
    expect(
      without('lena', 'lena-tsh').sentences.filter((x) => x.text.includes('TSH')),
    ).toHaveLength(1));
});

describe('allergies', () => {
  const text = (...all: Resource[]) => about(build(all), 'Allergies').map((x) => x.text);
  it('names the reaction, and says when the risk is high', () => {
    expect(sentence(walter, 'allergy-walter-allergy').text).toBe(
      'Allergy on file: penicillin, with rash. Recorded March 5, 2019.',
    );
    expect(
      text(
        allergy('a', 'Penicillin', {
          criticality: 'high',
          reaction: [{ manifestation: [{ text: 'Rash' }, { text: 'Anaphylaxis' }] }],
        }),
      ),
    ).toEqual([
      'Allergy on file: penicillin, with rash and anaphylaxis, marked high risk. Recorded January 2, 2020.',
    ]);
  });
  it('says when nobody confirmed it', () =>
    expect(
      text(allergy('a', 'Penicillin', { verificationStatus: checkedAs('unconfirmed') }))[0],
    ).toMatch(/^Unconfirmed allergy on file/));
  it('tells “none known” apart from “never written down”', () => {
    expect(sentence(marisol, 'allergy')).toMatchObject({
      kind: 'fact',
      text: 'On June 2, 2026 the chart recorded no known allergies.',
    });
    expect(sentence(amir, 'allergy').kind).toBe('missing');
  });
  it('reads “none known” from the code alone', () =>
    expect(text(allergy('a', '', { code: coded('409137002') }))).toEqual([
      'On January 2, 2020 the chart recorded no known drug allergies.',
    ]));
  it('shows a chart that says both “none” and “penicillin”', () =>
    expect(
      about(
        build([allergy('a', '', { code: coded('716186003') }), allergy('b', 'Penicillin')]),
        'Allergies',
      )[0],
    ).toMatchObject({ kind: 'conflict', ask: 'Ask about allergies, and correct the chart.' }));
  it('doesn’t say “not found” about a record it couldn’t use', () =>
    expect(text(allergy('a', 'Penicillin', { verificationStatus: checkedAs('refuted') }))).toEqual([
      'The chart has an allergy record, but this summary can’t use it.',
    ]));
});

it('makes up nothing from an empty chart', () =>
  expect(build([], ['bp', 'a1c']).sentences.map((x) => x.kind)).toEqual([
    'missing',
    'missing',
    'missing',
  ]));

describe('checking', () => {
  const all = (id: string, s: Summary, from: State = EMPTY) =>
    s.sentences.reduce((acc, x) => answer(acc, id, x, { is: 'kept' }), from);
  it('can’t finish until every sentence has an answer', () => {
    const almost = takeBack(all('amir', amir), 'amir', 'bp');
    expect(markReady(almost, 'amir', amir)).toBe(almost);
    expect(left(amir, answersOf(almost, 'amir')).map((x) => x.id)).toEqual(['bp']);
    expect(markReady(all('amir', amir), 'amir', amir).ready.amir).toBe(true);
  });
  it('is no longer ready once an answer changes', () => {
    const ready = markReady(all('amir', amir), 'amir', amir);
    expect(
      answer(ready, 'amir', sentence(amir, 'bp'), {
        is: 'out',
        why: 'Not needed for this visit',
        note: '',
      }).ready.amir,
    ).toBe(false);
    expect(takeBack(ready, 'amir', 'bp').ready.amir).toBe(false);
    expect(reopen(ready, 'amir').ready.amir).toBe(false);
  });
  it('keeps each patient’s answers apart', () =>
    expect(answersOf(all('amir', amir), 'lena')).toEqual({}));
  it('refuses an empty rewording, and an unchanged one is just kept', () => {
    const bp = sentence(marisol, 'bp');
    expect(answer(EMPTY, 'marisol', bp, { is: 'reworded', text: '  ' })).toBe(EMPTY);
    expect(
      answersOf(answer(EMPTY, 'marisol', bp, { is: 'reworded', text: ` ${bp.text} ` }), 'marisol')
        .bp,
    ).toEqual({ is: 'kept' });
  });
  it('asks what is wrong with a record, and only when there is one', () => {
    expect(canLeaveOut(sentence(marisol, 'bp'), 'The record is wrong', ' ')).toBe(false);
    expect(canLeaveOut(sentence(marisol, 'bp'), 'The record is wrong', 'Wrong cuff')).toBe(true);
    expect(canLeaveOut(sentence(amir, 'bp'), 'The record is wrong', 'There is none')).toBe(false);
    expect(
      answer(EMPTY, 'marisol', sentence(marisol, 'bp'), {
        is: 'out',
        why: 'The record is wrong',
        note: '',
      }),
    ).toBe(EMPTY);
  });
});

describe('a slip in a rewording', () => {
  const dose = sentence(lena, 'medicine-levothyroxine'),
    metformin = sentence(marisol, 'medicine-metformin');
  it('is pointed out for the wrong unit, amount, or how often', () => {
    expect(unfamiliar('Takes 75 mg once a day.', dose)).toEqual(['75 mg']);
    expect(unfamiliar('Takes 15 mcg once a day.', dose)).toEqual(['15 mcg']);
    expect(unfamiliar('Takes 75 mcg three times a day.', dose)).toEqual(['three times a day']);
    expect(unfamiliar('Takes 10,000 mg twice a day.', metformin)).toEqual(['10,000 mg']);
  });
  it('is pointed out for a wrong date or a blood pressure the wrong way round', () => {
    expect(unfamiliar('Since October 15, 2026.', dose)).toEqual(['October 15, 2026']);
    expect(unfamiliar('Blood pressure was 88 over 142.', sentence(marisol, 'bp'))).toEqual([
      '88 over 142',
    ]);
  });
  it('isn’t reported for the same dose written another way', () => {
    expect(unfamiliar('Takes 75 mcg daily.', dose)).toEqual([]);
    expect(unfamiliar('Takes 1000 mg twice daily.', metformin)).toEqual([]);
  });
});

describe('the note', () => {
  const none = { record: [], words: [], ask: [], fix: [] };
  it('is empty until a person checks something', () =>
    expect(noteParts(marisol, {})).toEqual({
      ...none,
      unchecked: marisol.sentences.map((x) => x.about),
    }));
  it('keeps what is known, what to follow up and what to correct apart', () => {
    const parts = noteParts(marisol, {
      a1c: { is: 'kept' },
      'medicine-metformin': { is: 'kept' },
      bp: { is: 'out', why: 'The record is wrong', note: 'Wrong arm cuff' },
      allergy: { is: 'out', why: 'Not needed for this visit', note: '' },
    });
    expect(parts.record).toEqual([sentence(marisol, 'a1c').text]);
    expect(parts.ask[0]).toMatch(/Ask which metformin dose is right\.$/);
    expect(parts.fix[0]).toMatch(
      /^Blood pressure: Wrong arm cuff \(The record behind this: 142 over 88 mmHg/,
    );
    expect(parts.unchecked).toEqual(['Kidney function']);
  });
  it('never files the clinician’s words as the record’s, and keeps what the record said beside them', () => {
    const parts = noteParts(marisol, {
      'medicine-metformin': { is: 'reworded', text: 'Takes 1,000 mg twice a day.' },
    });
    expect(parts.record).toEqual([]);
    expect(parts.words[0]).toMatch(
      /^Takes 1,000 mg twice a day\. \(The records still disagree: The order from June 2/,
    );
  });
  it('starts with who and when, and says when it isn’t finished', () =>
    expect(noteText(visit('amir'), DATE, noteParts(amir, { bp: { is: 'kept' } }))).toBe(
      'Amir D., born February 11, 1992, record VP-4452\nFirst visit, Monday, January 4, 2027, 10:40 AM\nNOT FINISHED. Still unchecked: Allergies and Ibuprofen.\n\nTo follow up\n- No blood pressure was found. Take a blood pressure.',
    ));
  it('counts age by the birthday', () =>
    expect([age('1968-04-09', TODAY), age('1968-01-04', TODAY), age('1968-01-05', TODAY)]).toEqual([
      58, 59, 58,
    ]));
});

describe('a blood pressure in the units the record gives', () => {
  const bp = (
    id: string,
    on: string,
    top: object,
    bottom: object = top,
    more: object = {},
  ): Resource => ({
    resourceType: 'Observation',
    id,
    status: 'final',
    subject,
    code: { ...coded('85354-9'), text: 'Blood pressure' },
    effectiveDateTime: on,
    component: [
      { code: coded('8480-6'), valueQuantity: { value: 16, ...top } },
      { code: coded('8462-4'), valueQuantity: { value: 10, ...bottom } },
    ],
    ...more,
  });
  const read = (...records: Resource[]) => build(records, ['bp']);
  const said = (...records: Resource[]) => {
    const x = sentence(read(...records), 'bp');
    return [x.text, x.sources[0].detail];
  };

  it('shows mmHg as before, however the unit is written', () => {
    for (const unit of [{ unit: 'mmHg' }, { unit: 'mm[Hg]' }, { code: 'mm[Hg]' }])
      expect(said(bp('a', '2026-02-01', unit))).toEqual([
        'Blood pressure was 16 over 10 on February 1, 2026.',
        '16 over 10 mmHg, measured February 1, 2026',
      ]);
  });
  it('never calls another unit mmHg', () =>
    expect(said(bp('a', '2026-02-01', { unit: 'kPa' }))).toEqual([
      'Blood pressure was 16 over 10 kPa on February 1, 2026.',
      '16 over 10 kPa, measured February 1, 2026',
    ]));
  it('says when no unit was recorded', () =>
    expect(said(bp('a', '2026-02-01', {}))).toEqual([
      'Blood pressure was 16 over 10 (unit not recorded) on February 1, 2026.',
      '16 over 10 (unit not recorded), measured February 1, 2026',
    ]));
  it('lists a record whose two numbers have different units', () => {
    const s = read(bp('a', '2026-02-01', { unit: 'kPa' }, { unit: 'mmHg' }));
    expect(sentence(s, 'bp').kind).toBe('missing');
    expect(s.unused).toEqual([
      { id: 'a', title: 'Blood pressure', why: 'Its two numbers don’t have the same unit' },
    ]);
  });
  it('keeps “more than” and “less than”', () =>
    expect(
      said(
        bp('a', '2026-02-01', { unit: 'mmHg', comparator: '>' }, { unit: 'mmHg', comparator: '<' }),
      )[0],
    ).toBe('Blood pressure was more than 16 over less than 10 on February 1, 2026.'));
  it('doesn’t say up or down across units', () =>
    expect(
      said(bp('a', '2026-01-01', { unit: 'mmHg' }), bp('b', '2026-02-01', { unit: 'kPa' }))[0],
    ).toBe(
      'Blood pressure was 16 over 10 kPa on February 1, 2026, after 16 over 10 mmHg on January 1, 2026.',
    ));
});

describe('saying how much was searched', () => {
  const searched = (...more: Resource[]) => {
    const x = sentence(
      build([report('b', 'Aspirin', '81 mg once a day', '2026-02-01'), ...more], ['a1c']),
      'a1c',
    );
    return x.kind === 'missing' ? x.searched : '';
  };
  const note = { resourceType: 'DocumentReference', id: 'n', status: 'current', subject };
  it('says all when every record could be used', () =>
    expect(searched()).toContain('Looked through the 1 record from this clinic.'));
  it('counts only what it could use, and says notes weren’t searched', () => {
    expect(searched(note)).toContain(
      'Looked through 1 of 2 records from this clinic. Notes weren’t searched.',
    );
    expect(searched({ ...note, resourceType: 'Immunization' })).not.toContain('Notes');
  });
});

describe('a report that names another patient as its source', () => {
  const from = (reference: string) =>
    build([
      report('b', 'Aspirin', '81 mg once a day', '2026-02-01', {
        informationSource: { reference },
      }),
    ]);
  it('isn’t used, and says why', () => {
    const s = from('Patient/someone-else');
    expect(s.sentences.some((x) => x.id === 'medicine-aspirin')).toBe(false);
    expect(s.unused.map((u) => u.why)).toEqual(['It names a different patient as its source']);
  });
  it('is used when it names this patient, also by a full address', () => {
    for (const reference of ['Patient/x', 'https://records.example/fhir/Patient/x'])
      expect(sentence(from(reference), 'medicine-aspirin').text).toContain('the patient reported');
  });
});

describe('a result with no unit', () => {
  const range = { referenceRange: [{ low: { value: 4 }, high: { value: 6 } }] };
  const said = (code: string, test: Test, value: object) =>
    sentence(build([result('r', code, value, '2026-02-01', range)], [test]), test);
  it('says the unit is missing, and doesn’t compare it with a range', () => {
    for (const [code, test] of [
      ['4548-4', 'a1c'],
      ['98979-8', 'kidney'],
    ] as const) {
      const x = said(code, test, { value: 7.2 });
      expect(x.text).toContain('7.2 (unit not recorded) on February 1, 2026.');
      expect(x.text).not.toContain('range');
      expect(x.sources[0].detail).toContain('7.2 (unit not recorded),');
    }
  });
  it('takes the unit from the code when that is all there is', () =>
    expect(said('4548-4', 'a1c', { value: 7.2, code: '%' }).text).toContain('was 7.2% on'));
});

describe('a code from a clinic’s own list', () => {
  const own = (code: string, system?: string) => ({
    coding: [{ ...(system ? { system } : {}), code }],
  });
  it('doesn’t pass for the standard test', () => {
    for (const code of [own('4548-4', 'http://clinic.example/codes'), own('4548-4')]) {
      const s = build(
        [result('r', '4548-4', { value: 7, unit: '%' }, '2026-02-01', { code })],
        ['a1c'],
      );
      expect(sentence(s, 'a1c').kind).toBe('missing');
      expect(s.unused.map((u) => u.why)).toEqual(['It isn’t one of the tests this summary reads']);
    }
  });
  it('doesn’t pass for “no known allergies”', () => {
    const s = build([
      allergy('a', 'Kiwi', {
        code: { ...own('716186003', 'http://clinic.example/codes'), text: 'Kiwi' },
      }),
    ]);
    expect(sentence(s, 'allergy-a').text).toContain('Allergy on file: kiwi');
  });
});

describe('a lab range written in another unit', () => {
  const read = (value: object, low: object, high?: object) =>
    sentence(
      build(
        [
          result('r', '2823-3', value, '2026-02-01', {
            referenceRange: [{ low, ...(high ? { high } : {}) }],
          }),
        ],
        ['potassium'],
      ),
      'potassium',
    );
  const value = { value: 4.4, unit: 'mmol/L', code: 'mmol/L' };
  it('isn’t compared, and says which unit the range is in', () => {
    for (const [low, high] of [
      [
        { value: 13.7, unit: 'mg/dL' },
        { value: 20.7, unit: 'mg/dL' },
      ],
      [
        { value: 3.5, unit: 'mmol/L' },
        { value: 20.7, unit: 'mg/dL' },
      ],
    ] as const) {
      const x = read(value, low, high);
      expect(x.text).toContain('not compared with the lab’s range, which is in mg/dL');
      expect(x.text).not.toMatch(/above|below|inside/);
      expect(x.sources[0].detail).toContain('which is in mg/dL');
    }
  });
  it('is compared when the units match, or the range names none', () => {
    expect(read(value, { value: 3.5, code: 'mmol/L' }).text).toContain('inside the lab’s range');
    expect(read(value, { value: 5 }).text).toContain('below the lab’s range');
  });
});

const HL7 = 'http://terminology.hl7.org/CodeSystem/allergyintolerance';
function checkedAs(code: string, system = `${HL7}-verification`) {
  return { coding: [{ system, code }] };
}

describe('an allergy status from a clinic’s own list', () => {
  const own = 'http://clinic.example/codes',
    unread = 'Its status is recorded in a way this tool can’t read.';
  const said = (more: object) => build([allergy('a', 'Penicillin', more)]);
  it('neither hides the allergy nor counts as checked, and says so', () => {
    for (const more of [
      { verificationStatus: checkedAs('refuted', own) },
      { verificationStatus: checkedAs('entered-in-error', own) },
      { clinicalStatus: checkedAs('inactive', own) },
    ]) {
      const s = said(more);
      expect(sentence(s, 'allergy-a').text).toContain('Allergy on file: penicillin');
      expect(sentence(s, 'allergy-a').text).toContain(unread);
    }
  });
  it('is read when the standard code stands beside the clinic’s own', () => {
    const both = {
      coding: [
        { system: own, code: '9' },
        { system: `${HL7}-verification`, code: 'refuted' },
      ],
    };
    expect(said({ verificationStatus: both }).unused[0]?.why).toBe('The clinic ruled this out');
  });
  it('says nothing extra when the status is standard or absent', () => {
    for (const more of [{}, { clinicalStatus: checkedAs('active', `${HL7}-clinical`) }])
      expect(sentence(said(more), 'allergy-a').text).not.toContain(unread);
  });
  it('says so beside “no known allergies” too', () =>
    expect(
      sentence(
        build([
          allergy('a', '', {
            code: coded('716186003'),
            verificationStatus: checkedAs('refuted', own),
          }),
        ]),
        'allergy',
      ).text,
    ).toContain(unread));
});
