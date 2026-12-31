# Technical specification: Visit Prep

Version 1.2.0. A prototype on made-up data. Not for clinical use.

## 1. Purpose and scope

Show a summary that a clinician can check sentence by sentence before a visit, without having to trust it first.

**In scope:** a morning of four visits, a summary for each, the records behind it, checking, rewording, leaving out, and a note to copy.

**Out of scope:** a live AI model, a connection to a health record system, sign-in, storage, and any advice about care.

## 2. Requirements

| ID | The app must | Checked by |
|---|---|---|
| V1 | Trace every fact to a record that exists | Type and unit test |
| V2 | Show both sides when records disagree, and choose neither | Unit test |
| V3 | Say where it looked when nothing was found | Unit test |
| V4 | Write nothing from an empty chart | Unit test |
| V5 | Account for every record, as used or as not used with a reason | Unit test |
| V6 | Never use a record that was entered in error, belongs to someone else, or has no value | Unit test |
| V7 | Say when a newer result isn’t final yet | Unit test |
| V8 | Say “prescribed”, never “takes”, when only the order is known | Unit test |
| V9 | Point out a test that was done before the dose changed | Unit and browser tests |
| V10 | Tell “no known allergies” apart from “never written down”, with a code or without | Unit test |
| V11 | Take “above” and “below” only from the lab’s own range | Unit test |
| V12 | Put only checked sentences in the note | Unit and browser tests |
| V13 | Point out amounts, units, dates and frequencies that no record contains, and accept the same amount written another way | Unit and browser tests |
| V14 | Keep the clinician’s words apart from the record’s | Unit and browser tests |
| V15 | Ask what is wrong when a record is called wrong | Unit and browser tests |
| V16 | Mark an unfinished note as unfinished, in its first lines | Unit and browser tests |
| V17 | Refuse “ready” while a sentence is unchecked, and take it back when an answer changes | Unit and browser tests |
| V18 | Meet WCAG 2.2 AA in automated checks, light and dark, on a phone and a laptop, and fit 320 to 1440 px | Browser tests with axe |
| V19 | Fill in a visit’s point in the drawing when its summary is ready, and empty it when the morning starts again | Browser test |
| V20 | Show every blood pressure of the day, when there is more than one | Unit test |
| V21 | Say so when nothing was copied | Browser test |

## 3. How it’s built

React 19, strict TypeScript and Vite, with plain CSS. The only packages the finished app needs are `react` and `react-dom`.

```mermaid
flowchart LR
  F[FHIR records] --> U{Can it be used?}
  U -->|no| N[Listed, with the reason]
  U -->|yes| S[Sentences]
  S --> C[Clinician checks each one]
  C -->|right| R[From the record]
  C -->|follow up| A[To follow up]
  C -->|reword| W[In the clinician’s words]
  C -->|the record is wrong| X[Records to correct]
```

| File | Job |
|---|---|
| `src/domain.ts` | Reads the records, writes the sentences, and holds the rules for checking. No React |
| `src/visits.ts` | Four made-up patients, as FHIR R4 records |
| `src/Visit.tsx` | One visit: sentences, sources and the note |
| `src/App.tsx` | The morning, the routes and the answers |
| `src/system/` | J2Pro components, copied from `healthcare-ai-components` |

The rules are plain functions that take a state and return a new one. They know nothing about the screen, so they can be read and tested alone.

## 4. State

There are four kinds of sentence. The type decides what each one must have:

| Kind | Must have | In the note |
|---|---|---|
| Fact | At least one record | From the record |
| Records disagree | At least two records, and what to ask | To follow up |
| Not final | The unfinished result, and what to ask | To follow up |
| Not found | Where it looked, and what to do | To follow up |

An answer is kept, reworded, or left out with a reason. Changing one answer means the visit has to be marked ready again.

## 5. Data

The records are constants in `visits.ts`, in the shape of FHIR R4. The app reads these parts:

| Resource | What it reads |
|---|---|
| Observation | Status, date, value, unit and sign, blood pressure parts, and the lab’s range |
| MedicationRequest | Status, intent, name, dose lines, date, and “do not perform” |
| MedicationStatement | Status, name, dose, date, and who said it |
| AllergyIntolerance | Name, reactions, risk, whether it’s active and whether it’s confirmed |

Tests are found by LOINC code, because two clinics can call one test by different names. Only the theme is saved in the browser. Nothing is sent over a network.

## 6. Accessibility

- Each kind of sentence has a word, a drawing and a color.
- On a wide screen, opening a source moves focus to it, and a button leads back to the sentence.
- On a phone, the source opens over the summary, and focus returns to the number that opened it.
- After an answer, focus stays on the same sentence.
- There are no single-letter keys, so nothing is approved by a stray key.

Still to do: a full pass with a screen reader, and a test with people who use assistive technology.

## 7. Interaction

| Moment | What happens |
|---|---|
| A new screen or panel | It glides in, in about a quarter of a second |
| A notification | It bounces in at the bottom. It leaves after six seconds, unless it offers Undo or reports a problem |
| A chart is opened for the first time | Each step is named while the summary is built. Going back to it costs nothing |
| A job is finished | A check draws itself, then a recap says what was decided and what is still open |
| First load on a slow connection | The app’s mark appears after 0.4 seconds |
| The person asks for less motion | The content is the same, with no movement and no staged wait |

## 8. Tests

| Layer | Tool | Covers |
|---|---|---|
| Rules | Vitest | Each rule in the table above, including what must be refused |
| Whole tasks | Playwright | The main paths, a double-click in the wrong place, focus and page titles |
| Accessibility | Playwright with axe | Each view in light and dark, on a phone and a laptop |
| Layout | Playwright | Five widths: no sideways scroll, no clipped text, full-size targets |

GitHub runs the same checks on every push, and publishes the demo only if they pass.

## 9. What a real version would need

- A model that writes the sentences, with each one checked against its record before anyone sees it.
- Records from several clinics, with their duplicates and gaps, and medicines matched by code.
- A review of every rule by clinicians, and a privacy review.
- A study with clinicians. The first thing to measure is how often they mark a wrong sentence right.
