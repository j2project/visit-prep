import { describe, expect, it } from 'vitest';
import { buildSummary, unfamiliar } from '../src/domain';
import type { Resource, Sentence, Test } from '../src/domain';

/* Small charts for cases the made-up morning doesn't have. */
const subject = { reference: 'Patient/x' };
const coded = (code: string) => ({
  coding: [{ system: /^\d{6,}$/.test(code) ? 'http://snomed.info/sct' : 'http://loinc.org', code }],
});
const build = (records: readonly Resource[], lookFor: readonly Test[] = []) =>
  buildSummary(records, lookFor, 'Patient/x');
const pressure = (id: string, top: number, bottom: number, on: string): Resource => ({
  resourceType: 'Observation',
  id,
  status: 'final',
  subject,
  code: coded('85354-9'),
  effectiveDateTime: on,
  component: [
    { code: coded('8480-6'), valueQuantity: { value: top, unit: 'mmHg' } },
    { code: coded('8462-4'), valueQuantity: { value: bottom, unit: 'mmHg' } },
  ],
});
const medicine = (
  type: string,
  id: string,
  name: string,
  dose: string,
  on: string,
  status: string,
) =>
  ({
    resourceType: type,
    id,
    status,
    subject,
    medicationCodeableConcept: { text: name },
    dosageInstruction: [{ text: dose }],
    authoredOn: on,
    dateAsserted: on,
  }) satisfies Resource;
const order = (id: string, name: string, dose: string, on = '2026-01-01', status = 'active') =>
  medicine('MedicationRequest', id, name, dose, on, status);
const report = (id: string, name: string, dose: string, on = '2026-02-01', status = 'active') =>
  medicine('MedicationStatement', id, name, dose, on, status);
const allergy = (id: string, text: string, more: object = {}): Resource => ({
  resourceType: 'AllergyIntolerance',
  id,
  patient: subject,
  code: { text },
  recordedDate: '2020-01-02',
  ...more,
});
const names = (s: { sentences: readonly Sentence[] }) =>
  s.sentences.filter((x) => x.id.startsWith('medicine')).map((x) => x.about);

it('counts every blood pressure of one day, and leaves none out', () => {
  const s = build(
    [
      pressure('a', 150, 92, '2026-11-03T09:00:00Z'),
      pressure('b', 146, 90, '2026-11-03T09:05:00Z'),
      pressure('c', 142, 88, '2026-11-03T09:10:00Z'),
      pressure('d', 130, 80, '2026-06-02T09:00:00Z'),
    ],
    ['bp'],
  );
  const bp = s.sentences.find((x) => x.id === 'bp');
  expect(bp?.text).toBe(
    'Blood pressure was measured 3 times on November 3, 2026: 142 over 88, 146 over 90 and 150 over 92.',
  );
  expect(bp?.sources.map((x) => x.id)).toEqual(['c', 'b', 'a']);
  expect(s.unused).toEqual([{ id: 'd', title: 'Observation', why: 'There’s a newer one' }]);
});

describe('the name of a medicine', () => {
  it('keeps a number that belongs to it', () =>
    expect(
      names(
        build([
          order('a', 'Vitamin B12 1000 mcg tablet', '1 tablet once a day'),
          order('b', 'Vitamin B6 50 mg', '1 tablet once a day'),
        ]),
      ),
    ).toEqual(['Vitamin b12', 'Vitamin b6']));
  it('leaves out the strength and the form', () =>
    expect(
      names(
        build([
          order('a', 'Metformin 500 mg tablet', '500 mg twice a day'),
          report('b', 'Metformin (oral)', '500 mg twice a day'),
          report('c', 'Metformin, extended', '500 mg twice a day', '2026-01-15'),
        ]),
      ),
    ).toEqual(['Metformin']));
  it('isn’t guessed when the record starts with a strength', () =>
    expect(build([order('a', '500 mg metformin', 'once a day')]).unused[0]?.why).toBe(
      'It doesn’t name the medicine',
    ));
});

it('reads “500mg” and “500 mg” as the same dose', () =>
  expect(
    build([
      order('a', 'Metformin', '500mg twice daily'),
      report('b', 'Metformin', '500 mg twice a day'),
    ]).sentences.find((x) => x.about === 'Metformin')?.kind,
  ).toBe('fact'));

describe('allergies', () => {
  const about = (...all: Resource[]) =>
    build(all)
      .sentences.filter((x) => x.about === 'Allergies')
      .map((x) => [x.kind, x.text]);
  it.each([
    ['No known allergies', 'no known allergies'],
    ['NKA', 'no known allergies'],
    ['No known drug allergies', 'no known drug allergies'],
    ['NKDA', 'no known drug allergies'],
  ])('reads “%s” as an answer, also without a code', (text, said) =>
    expect(about(allergy('a', text))).toEqual([
      ['fact', `On January 2, 2020 the chart recorded ${said}.`],
    ]),
  );
  it('doesn’t call a food allergy a contradiction of “no known drug allergies”', () =>
    expect(
      about(
        allergy('a', '', { code: coded('409137002') }),
        allergy('b', 'Peanut', { category: ['food'] }),
      ).map(([k]) => k),
    ).toEqual(['fact', 'fact']));
  it('still asks when the record doesn’t say what kind of allergy it is, or it is a drug', () => {
    expect(about(allergy('a', 'NKDA'), allergy('b', 'Peanut'))[0]?.[0]).toBe('conflict');
    expect(
      about(allergy('a', 'NKDA'), allergy('b', 'Penicillin', { category: ['medication'] }))[0]?.[0],
    ).toBe('conflict');
    expect(about(allergy('a', 'NKA'), allergy('b', 'Peanut', { category: ['food'] }))[0]?.[0]).toBe(
      'conflict',
    );
  });
});

it('says why a record wasn’t used', () => {
  const why = Object.fromEntries(
    build([
      order('new', 'Metformin', '500 mg twice a day', '2026-03-01'),
      order('ended', 'Metformin', '250 mg twice a day', '2025-03-01', 'stopped'),
      report('now', 'Metformin', '500 mg twice a day', '2026-04-01'),
      report('before', 'Metformin', '', '2025-04-01', 'not-taken'),
      allergy('late', 'NKA', { recordedDate: '2026-01-02' }),
      allergy('early', 'NKA'),
    ]).unused.map((u) => [u.id, u.why]),
  );
  expect(why).toEqual({
    ended: 'The order is no longer active',
    before: 'There’s a newer one',
    early: 'There’s a newer one',
  });
});

describe('a slip in a rewording', () => {
  const x = (text: string): Sentence => ({
    id: 'x',
    about: 'X',
    kind: 'fact',
    text,
    sources: [{ id: 'x', title: 'X', detail: text }],
  });
  const bp = x('Blood pressure was 142 over 88 on November 3, 2026.');
  const dose = x('Takes levothyroxine 75 mcg once a day.');
  it('isn’t reported for another way to write the same thing', () => {
    expect(unfamiliar('BP 142/88', bp)).toEqual([]);
    expect(unfamiliar('Takes 75mcg daily', dose)).toEqual([]);
  });
  it('is still reported when the number or the unit is wrong', () => {
    expect(unfamiliar('BP 88/142', bp)).toEqual(['88 over 142']);
    expect(unfamiliar('Takes 75mg daily', dose)).toEqual(['75 mg']);
  });
});
