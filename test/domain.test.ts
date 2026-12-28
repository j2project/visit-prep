import { describe, expect, it } from 'vitest';
import { RECORDS, buildSummary, noteText } from '../src/domain';

const all = buildSummary(RECORDS);
const find = (id: string) => all.find((s) => s.id === id);

describe('every sentence can be traced', () => {
  it('to a record that exists', () => {
    const ids = new Set(RECORDS.map((r) => r.id));
    for (const s of all) if (s.kind !== 'missing') for (const x of s.sources) expect(ids.has(x.id)).toBe(true);
  });
  it('or says where it looked when nothing was found', () => expect(find('kidney')).toMatchObject({ kind: 'missing', searched: expect.stringContaining('5 records') }));
});

describe('what it says', () => {
  it('compares the last two blood pressures in the right order', () => expect(find('bp')?.text).toBe('Blood pressure was 142 over 88 on November 3, 2026, up from 134 over 84 on June 2, 2026.'));
  it('shows both doses when they disagree, and picks neither', () => {
    const s = find('dose-med-1');
    expect(s?.kind).toBe('conflict');
    expect(s?.text).toContain('500 mg'); expect(s?.text).toContain('1,000 mg');
  });
  it('states one dose when the records agree', () => {
    const agreed = RECORDS.map((r) => (r.id === 'med-2' ? { ...r, dosage: [{ text: '500 mg twice a day' }] } : r));
    expect(buildSummary(agreed).find((s) => s.id === 'dose-med-1')).toMatchObject({ kind: 'fact', text: 'Takes metformin 500 mg twice a day.' });
  });
  it('says “prescribed”, not “takes”, when only the order is known', () => {
    expect(buildSummary(RECORDS.filter((r) => r.id !== 'med-2')).find((s) => s.id === 'dose-med-1')?.text).toBe('Prescribed metformin 500 mg twice a day.');
  });
  it('puts a date in every sentence about a result', () => {
    for (const id of ['bp', 'a1c', 'dose-med-1']) expect(find(id)?.text).toMatch(/2026/);
  });
  it('makes up nothing from an empty chart', () => expect(buildSummary([]).map((s) => s.kind)).toEqual(['missing']));
});

describe('the note', () => {
  it('is empty until a person checks something', () => expect(noteText(all, {})).toBe(''));
  it('holds only what was marked right', () => expect(noteText(all, { a1c: 'right', bp: 'wrong' })).toBe('The last A1c, a three-month blood sugar average, was 7.9% on November 3, 2026.'));
});
