# Changelog

Notable changes to Visit Prep. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed

- A medicine report that doesn’t say who it came from is now labeled “Source not stated”. It was shown as what the patient reports.

- A blood pressure is shown in the unit its record gives, and “more than” or “less than” is kept. It was always written as mmHg.
- “Looked through” counts only the records that could be used, and says when notes weren’t searched.

- A report that names a different patient as its source isn’t used.
- A result with no unit says so, and isn’t compared with the lab’s range.
- A code counts only with its code system, so a clinic’s own code can’t pass for a standard one.
- A result is no longer compared with a lab range written in a different unit. The sentence says which unit the range is in.

- An allergy’s status is read only from its standard code list. One written another way no longer hides or changes the allergy, and the sentence says it couldn’t be read.

## [1.2.0] - 2026-12-30

### Added

- A contributing guide, a security policy and a pull request template.

### Changed

- The shared parts are version 1.2.0 of the library. A double-click on Undo takes back one change, a message that needs an answer stays, and the second half of a double-click presses nothing new.
- Prettier formats every file, the lint rules use type information, and GitHub measures how much of the rules the unit tests run.

### Fixed

- Three blood pressures on one day were described as two.
- A number inside a name was cut off, so vitamin B12 and vitamin B6 became one medicine that disagreed with itself.
- “500mg” and “500 mg” were reported as two different doses.
- “No known allergies” without a code was listed as an allergy.
- “No known drug allergies” beside a food allergy was reported as a contradiction. If the record doesn’t say what kind of allergy it is, the summary still asks.
- The list of unused records gave the wrong reason for an older patient report or allergy record.
- Without a clipboard in the browser, Copy note did nothing and didn’t say so.
- Typing “142/88” or “75mcg” was pointed out as if it weren’t in the record.
- If a screen breaks, a message and a button appear instead of an empty page.

### Known limits

- Two records of different types with the same ID aren’t told apart.

## [1.1.0] - 2026-12-28

### Added

- An opening band in mint, with a drawing of the morning on wide screens. A point fills in when its summary is ready.
- Colors for the band in light, dark and high contrast mode.

## [1.0.0] - 2026-12-27

The first full version.

### Added

- A morning of four visits: a clear chart, records that disagree, missing tests, and almost no records.
- Rewording, with a check for amounts, units, dates and frequencies that no record contains.
- Leaving a sentence out with a reason, and a list of records to correct.
- A list of the records that weren’t used, and why.
- Sentences for results that aren’t final, and for a test done before the dose changed.
- Handling for stopped, held and “do not give” orders, and for medicines the patient reports not taking.
- Allergy status, risk and reactions.
- A recap for each visit and for the morning.

### Changed

- What needs a second look now comes first.
- The note starts with the patient and the visit, and says when it isn’t finished.
- The clinician’s words are kept apart from the record’s.

### Fixed

- “1,000 mg twice daily” and “1000 mg twice a day” now count as the same dose.
- A double-click can no longer take back the answer it just gave.

### Known limits

- The four patients are made up. It must not guide care.
- Plain code writes the sentences. No AI model is running.
- It reads allergies, medicines and five kinds of test. Everything else is listed as not used.
- Medicines are matched by name, so a brand name and its generic look like two medicines.
- Nothing is saved. Reloading the page clears every answer.
- Clinicians haven’t tested or reviewed it.
- Automated accessibility checks pass, but nobody has gone through it with a screen reader yet.

## [0.1.0] - 2026-12-27

The first release, a proof of concept.

### Added

- A summary built from five made-up records in the FHIR format.
- Sources for each sentence, with the full record one step further.
- Sentences for records that disagree and for tests that weren’t found.
- A note made only from checked sentences.

### Known limits

- This is one screen with one made-up patient. It must not guide care.
- Plain code writes the sentences. No AI model is running.
- The records are simplified. Real ones hold far more, and they’re messier.
- A clinician hasn’t reviewed it.
