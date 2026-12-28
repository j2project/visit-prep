# Technical specification: Visit Prep

Version 0.1.0. A proof of concept on made-up data. Not for clinical use.

## 1. Purpose and scope

Test whether a clinician can check a summary sentence by sentence without slowing down.

**In scope:** one patient’s summary, the sources, checking each sentence, and copying the note.

**Out of scope:** a live AI model, a connection to a health record system, sign-in, and any advice about care.

## 2. Requirements

| ID | The app must | Checked by |
|---|---|---|
| V1 | Trace every sentence to a record that exists | Type and unit test |
| V2 | Show both values when records disagree, and choose neither | Unit test |
| V3 | Say where it looked when nothing was found | Unit test |
| V4 | Write nothing from an empty chart | Unit test |
| V5 | Put only checked sentences in the note | Unit and browser tests |
| V6 | Give the date of every result and every dose that disagrees | Unit test |
| V7 | Say “prescribed”, not “takes”, when only the order is known | Unit test |
| V8 | Meet WCAG 2.2 AA in automated checks, from 320 to 1440 px | Browser tests with axe |

## 3. How it’s built

React 19, strict TypeScript and Vite, with plain CSS. The only packages the finished app needs are `react` and `react-dom`.

| File | Job |
|---|---|
| `src/domain.ts` | Reads the records and writes the sentences. No React |
| `src/App.tsx` | The one screen |
| `src/system/` | J2Pro components, copied from `healthcare-ai-components` |

The rules are plain functions that take a state and return a new one. They know nothing about the screen, so they can be read and tested alone.

## 4. Interaction

| Moment | What happens |
|---|---|
| A new screen or panel | It glides in, in about a quarter of a second |
| A notification | It bounces in at the bottom. It leaves after six seconds, unless it offers Undo or reports a problem |
| First load on a slow connection | The app’s mark appears after 0.4 seconds |
| The person asks for less motion | The content is the same, with no movement and no staged wait |

## 5. Tests

| Layer | Tool | Covers |
|---|---|---|
| Rules | Vitest | Each rule in the table above, including what must be refused |
| Whole tasks | Playwright | The main path, keyboard use, focus and page titles |
| Accessibility | Playwright with axe | Each view in light and dark, on a phone and a laptop |
| Layout | Playwright | Five widths: no sideways scroll, no clipped text, full-size targets |

GitHub runs the same checks on every push, and publishes the demo only if they pass.

## 6. Design decisions

| Decision | Turned down | Why | What it gives up |
|---|---|---|---|
| Dates are in the sentence | Dates only in the source | A lab value without a date can mislead a tired reader | Longer sentences |
| A source is required for each sentence | A list of sources at the end | Nobody checks a list at the end | More marks inside the text |
| Two doses are shown as a disagreement | The newest record wins | The newest one may be the mistake | The clinician has one more thing to settle |
| “Not found” is a sentence of its own | Leaving it out | A gap that nobody mentions looks like good news | A longer summary |

## 7. What a real version would need

- A model that writes the sentences, with each one checked against its source before anyone sees it.
- Records from several clinics, with their duplicates and gaps.
- A review by clinicians, and a study of whether they still read the chart when it matters.
