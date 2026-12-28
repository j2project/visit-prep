<img src="public/favicon.svg" width="56" alt="">

# Visit Prep

A proof of concept: a short summary before a visit, where every sentence opens the health record it came from.

**[Try it](https://j2project.github.io/visit-prep/)** · [Technical specification](docs/technical-specification.md) · [Release notes](docs/releases/0.1.0.md)

![A short summary where each sentence opens the record behind it](docs/images/source-open.png)

> Demonstration with made-up data. Not for clinical use.

## The problem

A clinician has a few minutes to read a chart before the patient walks in. A summary helps only if it can be trusted, and a smooth paragraph hides the two things that matter most: where each fact came from, and what isn’t there.

## What I designed

Each sentence carries a small number that opens the record behind it. When two records disagree about a dose, both are shown and nothing is chosen. When a test can’t be found, the summary says so and says where it looked.

Only the sentences the clinician marks right go into the note.

## See it in two minutes

1. Open both sources behind the metformin sentence.
2. Look at the last item, where nothing was found.
3. Mark two sentences right, then copy the note.

## What this shows

| Skill | Where to look |
|---|---|
| Traceable by design | A sentence can’t be created without a source. The type requires one |
| Health data in its real shape | The records follow FHIR R4, the common format for exchanging health records |
| Fast work from a shared system | One screen, made almost entirely from [the component library](https://github.com/j2project/healthcare-ai-components) |

## Run it

You need Node 22 or newer. There’s no account to create and no key to add.

```console
npm install
npm run dev
```

`npm run check` runs everything: types, lint, unit tests, the build and the browser tests. The browser tests look for WCAG 2.2 AA problems in light and dark, and they check the layout at five widths from 320 to 1440 px. They use the Chrome on your computer.

## Limits

- This is one screen with one made-up patient. It must not guide care.
- Plain code writes the sentences. No AI model is running.
- The records are simplified. Real ones hold far more, and they’re messier.
- A clinician hasn’t reviewed it.

## Related work

The parts come from [Healthcare AI Components](https://github.com/j2project/healthcare-ai-components), which four prototypes share. See more at [j2pro.net/portfolio](https://j2pro.net/portfolio/).

## Credits

Designed and directed by Julian Gutierrez, built with AI coding tools, reviewed and tested. MIT license. Fonts: Inter and Space Grotesk, under the SIL Open Font License.
