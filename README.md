# Helpdesk Export Mapper
Live page: https://aamirtechs.github.io/helpdesk-export-mapper/

Re-map a Zendesk export's columns to Freshdesk or Intercom import format, values included, without spreadsheet surgery. It solves a recurring, specific job for the people who hit it every week, in one local page with no account and no upload.

## Features
- Pick a preset map: Zendesk to Freshdesk, Zendesk to Intercom, or Freshdesk to Zendesk.
- Values are transformed too: status and priority vocabularies are translated, dates are reformatted from any common export format, and tags are re-joined with your separator.
- Preview the first rows in the target format before you export anything.
- A downloadable validation report flags missing required fields, bad emails and bad dates before the target platform rejects the file. When validation finds issues, export all findings as a CSV with row, field, and message columns.
- Export the import-ready CSV plus a mapping JSON you can reuse on the next migration.

## How it works
Load or paste your input in the tool card, set the options, and run it. All parsing, checking and file generation happens locally in the page, and you download the result (a report, a converted file, or a corrected snippet) straight from the browser. It runs entirely in the browser.

## Privacy
Runs 100% in your browser. Your files never leave this device, nothing is uploaded,
and there is no tracking.

## Development
Core logic lives in `src/logic.js` and is shared by the page and the tests.
Run the tests with `npm test`.

## License
MIT, Copyright 2026 Amir Hussain.
