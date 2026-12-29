# Changelog

Notable changes to Visit Prep. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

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
