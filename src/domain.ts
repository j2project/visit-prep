/**
 * Turns a small set of FHIR records into sentences a clinician can check. FHIR is the common format for health records, and these follow version R4.
 *
 * The type is the promise: a sentence can't exist without at least one record behind it.
 * When something wasn't found, that is its own kind of sentence, and it says where the search looked.
 */
export interface Resource { resourceType: string; id: string; [key: string]: unknown }

export interface Source { id: string; title: string; detail: string }
export type Sources = readonly [Source, ...Source[]];

export type Sentence =
  | { id: string; kind: 'fact'; text: string; sources: Sources }
  | { id: string; kind: 'conflict'; text: string; sources: readonly [Source, Source, ...Source[]] }
  | { id: string; kind: 'missing'; text: string; searched: string };

export type Mark = 'right' | 'wrong';

interface Observation extends Resource { code: { text: string }; effectiveDateTime: string; valueQuantity?: { value: number; unit: string }; component?: { code: { text: string }; valueQuantity: { value: number; unit: string } }[] }
interface Order extends Resource { medicationCodeableConcept: { text: string }; dosageInstruction: { text: string }[]; authoredOn: string }
interface Statement extends Resource { medicationCodeableConcept: { text: string }; dosage: { text: string }[]; dateAsserted: string }

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const observations = (all: readonly Resource[], name: string) => (all.filter((r) => r.resourceType === 'Observation') as Observation[]).filter((o) => o.code.text === name).sort((a, b) => b.effectiveDateTime.localeCompare(a.effectiveDateTime));

export function buildSummary(all: readonly Resource[]): readonly Sentence[] {
  const out: Sentence[] = [];

  const [bp, bpBefore] = observations(all, 'Blood pressure');
  if (bp) {
    // The top number is found by name, because records don't promise an order.
    const part = (o: Observation, name: string) => o.component?.find((c) => c.code.text === name)?.valueQuantity.value;
    const show = (o: Observation) => `${part(o, 'Systolic')} over ${part(o, 'Diastolic')}`;
    const src = (o: Observation): Source => ({ id: o.id, title: 'Blood pressure', detail: `${show(o)} mmHg, measured ${day(o.effectiveDateTime)}` });
    const top = (o: Observation) => part(o, 'Systolic') ?? 0;
    if (bpBefore) out.push({ id: 'bp', kind: 'fact', text: `Blood pressure was ${show(bp)} on ${day(bp.effectiveDateTime)}, ${top(bp) > top(bpBefore) ? 'up' : top(bp) < top(bpBefore) ? 'down' : 'the same as'}${top(bp) === top(bpBefore) ? '' : ' from'} ${show(bpBefore)} on ${day(bpBefore.effectiveDateTime)}.`, sources: [src(bp), src(bpBefore)] });
    else out.push({ id: 'bp', kind: 'fact', text: `Blood pressure was ${show(bp)} on ${day(bp.effectiveDateTime)}.`, sources: [src(bp)] });
  }

  const [sugar] = observations(all, 'Hemoglobin A1c');
  if (sugar?.valueQuantity) {
    const v = `${sugar.valueQuantity.value}${sugar.valueQuantity.unit}`;
    out.push({ id: 'a1c', kind: 'fact', text: `The last A1c, a three-month blood sugar average, was ${v} on ${day(sugar.effectiveDateTime)}.`, sources: [{ id: sugar.id, title: 'Hemoglobin A1c', detail: `${v}, ${day(sugar.effectiveDateTime)}` }] });
  }

  // The same medicine with two doses is shown as a disagreement. The code never picks a winner.
  const ordered = all.filter((r) => r.resourceType === 'MedicationRequest') as Order[];
  const taken = all.filter((r) => r.resourceType === 'MedicationStatement') as Statement[];
  for (const o of ordered) {
    const name = o.medicationCodeableConcept.text;
    const dose = o.dosageInstruction[0]?.text ?? 'with no dose written';
    const order: Source = { id: o.id, title: 'Medicine order', detail: `${name} ${dose}, ordered ${day(o.authoredOn)}` };
    const t = taken.find((m) => m.medicationCodeableConcept.text === name);
    const said = t?.dosage[0]?.text;
    if (t && said && said !== dose) out.push({ id: `dose-${o.id}`, kind: 'conflict', text: `The order from ${day(o.authoredOn)} says ${name.toLowerCase()} ${dose}. On ${day(t.dateAsserted)} the patient reported ${said}.`, sources: [order, { id: t.id, title: 'What the patient reports', detail: `${name} ${said}, reported ${day(t.dateAsserted)}` }] });
    else if (t && said) out.push({ id: `dose-${o.id}`, kind: 'fact', text: `Takes ${name.toLowerCase()} ${dose}.`, sources: [order, { id: t.id, title: 'What the patient reports', detail: `${name} ${said}, reported ${day(t.dateAsserted)}` }] });
    // An order proves what was prescribed. It doesn't prove that anyone takes it.
    else out.push({ id: `dose-${o.id}`, kind: 'fact', text: `Prescribed ${name.toLowerCase()} ${dose}.`, sources: [order] });
  }

  const [kidney] = observations(all, 'Kidney function');
  if (!kidney) out.push({ id: 'kidney', kind: 'missing', text: 'No kidney test was found.', searched: `Looked through ${all.length} records from this clinic. Another clinic may have one.` });
  return out;
}

/** Only sentences a person marked right can go into the note. */
export const noteText = (all: readonly Sentence[], marks: Readonly<Record<string, Mark>>) => all.filter((s) => marks[s.id] === 'right').map((s) => s.text).join(' ');

/** A made-up patient. */
export const PATIENT = { name: 'Marisol V.', age: 58, visit: 'Tomorrow, 9:20 AM', reason: 'Diabetes follow-up' };
const subject = { reference: 'Patient/marisol-v' };
const code = (loinc: string, text: string) => ({ coding: [{ system: 'http://loinc.org', code: loinc }], text });
const mmHg = (value: number) => ({ value, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' });
export const RECORDS: readonly Resource[] = [
  { resourceType: 'Observation', id: 'bp-2', status: 'final', subject, code: code('85354-9', 'Blood pressure'), effectiveDateTime: '2026-11-03', component: [{ code: code('8480-6', 'Systolic'), valueQuantity: mmHg(142) }, { code: code('8462-4', 'Diastolic'), valueQuantity: mmHg(88) }] },
  { resourceType: 'Observation', id: 'bp-1', status: 'final', subject, code: code('85354-9', 'Blood pressure'), effectiveDateTime: '2026-06-02', component: [{ code: code('8480-6', 'Systolic'), valueQuantity: mmHg(134) }, { code: code('8462-4', 'Diastolic'), valueQuantity: mmHg(84) }] },
  { resourceType: 'Observation', id: 'a1c-1', status: 'final', subject, code: code('4548-4', 'Hemoglobin A1c'), effectiveDateTime: '2026-11-03', valueQuantity: { value: 7.9, unit: '%', system: 'http://unitsofmeasure.org', code: '%' } },
  { resourceType: 'MedicationRequest', id: 'med-1', status: 'active', intent: 'order', subject, medicationCodeableConcept: { text: 'Metformin' }, dosageInstruction: [{ text: '500 mg twice a day' }], authoredOn: '2026-06-02' },
  { resourceType: 'MedicationStatement', id: 'med-2', status: 'active', subject, medicationCodeableConcept: { text: 'Metformin' }, dosage: [{ text: '1,000 mg twice a day' }], dateAsserted: '2026-12-15' },
];
