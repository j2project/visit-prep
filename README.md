<img src="public/favicon.svg" width="56" alt="">

# Visit Prep

[![Check and publish](https://github.com/j2project/visit-prep/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/j2project/visit-prep/actions/workflows/check.yml)

Four patients, four short summaries. Every fact opens the health record behind it, and only what the clinician checks goes in the note.

**[Try it](https://j2project.github.io/visit-prep/)** · [Technical specification](docs/technical-specification.md) · [Design decisions](docs/design-decisions.md) · [Release notes](docs/releases/1.2.0.md)

![A summary with two records that disagree, beside the record that is open](docs/images/records-disagree.png)

> Demonstration with made-up data. Not for clinical use.

## The problem

A clinician has a few minutes to read a chart before the patient walks in. A summary helps only if it can be trusted, and a smooth paragraph hides the things that matter most: where each fact came from, which records disagree, and what isn’t there.

## What I designed

The summary is a list of single sentences. Each fact has a small number that opens the record behind it. When two records disagree about a dose, both are shown and nothing is chosen. When something can’t be found, that is a sentence too, and it says where the search looked. What needs a second look comes first.

The clinician goes through the sentences one by one: right, follow up, reword or leave out. If they type a dose that isn’t in the records, the app points at it before they save. Their words are filed as theirs, beside what the record said, so nobody mistakes one for the other later.

Every record is either behind a sentence or on a short list of records that weren’t used, with the reason. A reading the clinic marked as a mistake is on that list, and so is anything the app can’t read.

![Four visits, each with a word for what needs a second look](docs/images/morning.png)

## See it in two minutes

1. Open **Marisol V.** and read both records behind the metformin sentence.
2. Open **Lena K.** The last thyroid test is real, but it was done before the dose changed.
3. Reword a dose and change “mcg” to “mg”.
4. Finish a visit, then copy the note.

## What this shows

| Skill | Where to look |
|---|---|
| Traceable by design | A fact can’t be created without a record behind it. The type requires one. See `src/domain.ts` |
| Health data in its real shape | The records follow FHIR R4, with real LOINC and SNOMED CT codes. Stopped orders, unfinished results and records filed under someone else are handled and tested |
| Saying what isn’t known | “Not found”, “not final” and “records disagree” are kinds of sentence, and each says what to do next |
| Checking that means something | No “mark all right” button, and a slip in a dose is pointed out before it’s saved |

## Run it

You need Node 22 or newer. There’s no account to create and no key to add.

```console
npm ci
npm run dev
```

`npm run check` runs everything: formatting, types, lint, unit tests, the build and the browser tests. The browser tests look for WCAG 2.2 AA problems in light and dark, and they check the layout at five widths from 320 to 1440 px. They use the Chrome on your computer.

## Limits

- The four patients are made up. It must not guide care.
- Plain code writes the sentences. No AI model is running.
- It reads allergies, medicines and five kinds of test. Everything else is listed as not used.
- Medicines are matched by name, so a brand name and its generic look like two medicines.
- Nothing is saved. Reloading the page clears every answer.
- Clinicians haven’t tested or reviewed it.
- Automated accessibility checks pass, but nobody has gone through it with a screen reader yet.

## Related work

The parts come from [Healthcare AI Components](https://github.com/j2project/healthcare-ai-components), which four prototypes share. See more at [j2pro.net/portfolio](https://j2pro.net/portfolio/).

## Credits

Designed and directed by Julian Gutierrez, built with AI coding tools, reviewed and tested. MIT license. Fonts: Inter and Space Grotesk, under the SIL Open Font License.
