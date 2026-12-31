/**
 * One made-up clinic morning. Every patient, date and result is invented.
 * The codes are real, and the records keep to the parts of FHIR this app reads. A real record holds far more.
 */
import { buildSummary } from './domain';
import type { Resource, Summary, Visit } from './domain';

export const TODAY = '2027-01-04';
export const DATE = 'Monday, January 4, 2027';

const LOINC = 'http://loinc.org',
  UCUM = 'http://unitsofmeasure.org',
  SNOMED = 'http://snomed.info/sct',
  HL7 = 'http://terminology.hl7.org/CodeSystem';
const code = (c: string, text: string, system = LOINC) => ({ coding: [{ system, code: c }], text });
const amount = (value: number, unit: string, ucum = unit) => ({
  value,
  unit,
  system: UCUM,
  code: ucum,
});

/** The records of one patient, so nobody has to repeat who they belong to. */
function chart(patient: string) {
  const subject = { reference: `Patient/${patient}` },
    id = (s: string) => `${patient}-${s}`;
  const category = (c: string) => [
    { coding: [{ system: `${HL7}/observation-category`, code: c }] },
  ];
  const result = (
    key: string,
    c: string,
    text: string,
    on: string,
    valueQuantity: object,
    range?: [low: object, high: object],
  ): Resource => ({
    resourceType: 'Observation',
    id: id(key),
    status: 'final',
    category: category('laboratory'),
    subject,
    code: code(c, text),
    effectiveDateTime: on,
    valueQuantity,
    ...(range ? { referenceRange: [{ low: range[0], high: range[1] }] } : {}),
  });
  const allergy = (what: object, on: string, more: object = {}): Resource => ({
    resourceType: 'AllergyIntolerance',
    id: id('allergy'),
    clinicalStatus: { coding: [{ system: `${HL7}/allergyintolerance-clinical`, code: 'active' }] },
    verificationStatus: {
      coding: [{ system: `${HL7}/allergyintolerance-verification`, code: 'confirmed' }],
    },
    patient: subject,
    code: what,
    ...more,
    recordedDate: on,
  });
  return {
    bp: (key: string, on: string, top: number, bottom: number, status = 'final'): Resource => ({
      resourceType: 'Observation',
      id: id(key),
      status,
      category: category('vital-signs'),
      subject,
      code: code('85354-9', 'Blood pressure'),
      effectiveDateTime: on,
      component: [
        { code: code('8480-6', 'Systolic'), valueQuantity: amount(top, 'mmHg', 'mm[Hg]') },
        { code: code('8462-4', 'Diastolic'), valueQuantity: amount(bottom, 'mmHg', 'mm[Hg]') },
      ],
    }),
    a1c: (on: string, value: number) =>
      result('a1c', '4548-4', 'Hemoglobin A1c', on, amount(value, '%')),
    kidney: (on: string, value: number) =>
      result(
        'kidney',
        '98979-8',
        'Kidney function (eGFR)',
        on,
        amount(value, 'mL/min/1.73 m²', 'mL/min/{1.73_m2}'),
      ),
    potassium: (on: string, value: number) =>
      result('potassium', '2823-3', 'Potassium', on, amount(value, 'mmol/L'), [
        amount(3.5, 'mmol/L'),
        amount(5.1, 'mmol/L'),
      ]),
    tsh: (on: string, value: number) =>
      result('tsh', '3016-3', 'Thyroid test (TSH)', on, amount(value, 'mIU/L', 'm[IU]/L'), [
        amount(0.4, 'mIU/L', 'm[IU]/L'),
        amount(4.5, 'mIU/L', 'm[IU]/L'),
      ]),
    order: (key: string, name: string, dose: string, on: string, status = 'active'): Resource => ({
      resourceType: 'MedicationRequest',
      id: id(key),
      status,
      intent: 'order',
      subject,
      medicationCodeableConcept: { text: name },
      dosageInstruction: [{ text: dose }],
      authoredOn: on,
    }),
    reports: (name: string, dose: string, on: string): Resource => ({
      resourceType: 'MedicationStatement',
      id: id('reported'),
      status: 'active',
      subject,
      medicationCodeableConcept: { text: name },
      dosage: [{ text: dose }],
      dateAsserted: on,
      informationSource: subject,
    }),
    allergy: (name: string, reaction: string, on: string) =>
      allergy({ text: name }, on, { reaction: [{ manifestation: [{ text: reaction }] }] }),
    noAllergies: (on: string) => allergy(code('716186003', 'No known allergy', SNOMED), on),
  };
}
const walter = chart('walter'),
  marisol = chart('marisol'),
  lena = chart('lena'),
  amir = chart('amir');

export const VISITS: readonly Visit[] = [
  {
    id: 'walter',
    name: 'Walter B.',
    born: '1955-05-22',
    number: 'VP-1041',
    time: '8:40 AM',
    reason: 'Blood pressure follow-up',
    lookFor: ['bp', 'kidney', 'potassium'],
    records: [
      walter.bp('bp-3', '2026-10-20', 128, 76),
      walter.bp('bp-2', '2026-10-20', 228, 76, 'entered-in-error'),
      walter.bp('bp-1', '2026-07-14', 142, 84),
      walter.kidney('2026-10-20', 68),
      walter.potassium('2026-10-20', 4.4),
      walter.order('order', 'Lisinopril', '20 mg once a day', '2026-07-14'),
      walter.reports('Lisinopril', '20 mg once a day', '2026-12-21'),
      walter.allergy('Penicillin', 'Rash', '2019-03-05'),
    ],
  },
  {
    id: 'marisol',
    name: 'Marisol V.',
    born: '1968-04-09',
    number: 'VP-2207',
    time: '9:20 AM',
    reason: 'Diabetes follow-up',
    lookFor: ['bp', 'a1c', 'kidney'],
    records: [
      marisol.bp('bp-2', '2026-11-03', 142, 88),
      marisol.bp('bp-1', '2026-06-02', 134, 84),
      marisol.a1c('2026-11-03', 7.9),
      marisol.kidney('2026-06-02', 72),
      marisol.order('order', 'Metformin', '500 mg twice a day', '2026-06-02'),
      marisol.reports('Metformin', '1,000 mg twice a day', '2026-12-15'),
      marisol.noAllergies('2026-06-02'),
    ],
  },
  {
    id: 'lena',
    name: 'Lena K.',
    born: '1980-08-30',
    number: 'VP-3318',
    time: '10:00 AM',
    reason: 'Thyroid follow-up',
    lookFor: ['bp', 'tsh'],
    records: [
      lena.bp('bp-1', '2026-09-08', 118, 74),
      lena.tsh('2026-09-08', 8.1),
      lena.order('order-2', 'Levothyroxine', '75 mcg once a day', '2026-09-15'),
      lena.order('order-1', 'Levothyroxine', '50 mcg once a day', '2025-11-12', 'stopped'),
      lena.reports('Levothyroxine', '75 mcg once a day', '2026-12-18'),
    ],
  },
  {
    id: 'amir',
    name: 'Amir D.',
    born: '1992-02-11',
    number: 'VP-4452',
    time: '10:40 AM',
    reason: 'First visit',
    lookFor: ['bp'],
    records: [amir.reports('Ibuprofen', '400 mg when needed', '2026-12-22')],
  },
];

const SUMMARIES = new Map<string, Summary>(
  VISITS.map((v) => [v.id, buildSummary(v.records, v.lookFor, `Patient/${v.id}`)]),
);
export const visitById = (id: string) => VISITS.find((v) => v.id === id);
export function summaryOf(v: Visit): Summary {
  const s = SUMMARIES.get(v.id);
  if (!s) throw new Error(`No summary for ${v.id}`);
  return s;
}
