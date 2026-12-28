# Changelog

Notable changes to Visit Prep. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [0.1.0] - Unreleased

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
