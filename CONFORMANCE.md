# OpenUI Lang 1.0 test results

Measured on Node 22.23.5 with `@openuidev/lang-core` 1.3.0 using `npm test`. The 145 tests include 59 program cases, 12 interaction cases, 58 prefix cases, an early speech check, two kitchen tests, one ingredient-scaling test and twelve renderer and adapter tests.

[Fixture source and license](tests/fixtures/README.md) · [Fixture format](tests/fixtures/1.0/README.md)

## Fixture matrix

Each row identifies the parameterized test by fixture ID. A dash means the fixture has no interaction file or no source program. The validation fixture contains rule cases only.

- [Program](tests/conformance/program.test.ts) checks the normalized evaluated tree, diagnostics, unresolved and orphaned names, completeness, and supplied state, edit, round-trip or validation expectations.
- [Interaction](tests/conformance/interactions.test.ts) supplies tool results, answers the prompted field by transcript and speaks the button label and confirmation when requested. It compares expected events, state and tool calls.
- [Prefix](tests/conformance/stream.test.ts) sends one UTF-16 code unit at a time and compares the planned speech at each prefix with the beginning of the batch transcript. At completion it compares delivered text with batch speech. Editing cases use the merged source. The harness checkpoints unique definitions at assignment boundaries and holds replaceable statements.

| Fixture ID | Program | Interaction | Prefix |
| --- | --- | --- | --- |
| `actions/001-several-actions` | Pass | Pass | Pass |
| `actions/002-one-action` | Pass | Pass | Pass |
| `actions/003-event-context-any-value` | Pass | Pass | Pass |
| `actions/004-event-form-state-per-action` | Pass | Pass | Pass |
| `actions/006-query-rerun-on-state` | Pass | Pass | Pass |
| `actions/007-mutation-run` | Pass | Pass | Pass |
| `actions/008-tool-not-found-stops-plan` | Pass | Pass | Pass |
| `actions/009-custom-action` | Pass | Pass | Pass |
| `actions/010-one-action-by-reference` | Pass | Pass | Pass |
| `actions/011-action-list-is-data` | Pass | — | Pass |
| `editing/001-replace-and-add` | Pass | — | Pass |
| `editing/002-delete-and-gc` | Pass | — | Pass |
| `editing/003-state-delete` | Pass | — | Pass |
| `editing/005-fenced-patch` | Pass | — | Pass |
| `editing/006-no-root-statement-no-gc` | Pass | — | Pass |
| `entry/001-root-statement` | Pass | — | Pass |
| `entry/002-first-calls-root-component` | Pass | — | Pass |
| `entry/003-root-component-later` | Pass | — | Pass |
| `entry/004-root-not-a-component` | Pass | — | Pass |
| `entry/005-first-is-state-declaration` | Pass | — | Pass |
| `entry/006-ternary-root-multiline` | Pass | — | Pass |
| `entry/007-no-root-component-call` | Pass | — | Pass |
| `errors/001-unknown-component-dropped` | Pass | — | Pass |
| `errors/002-unknown-function-null` | Pass | — | Pass |
| `errors/003-no-root-unresolved-root` | Pass | — | Pass |
| `errors/005-shape-missing-required-metric` | Pass | — | Pass |
| `errors/006-null-required-dropped` | Pass | — | Pass |
| `errors/007-type-mismatch-enum` | Pass | — | Pass |
| `errors/008-type-mismatch-bare-list` | Pass | — | Pass |
| `errors/009-excess-args-dropped` | Pass | — | Pass |
| `errors/010-inline-reserved-array` | Pass | — | Pass |
| `errors/012-validate-array-elements` | Pass | — | Pass |
| `errors/013-validate-component-slot-data` | Pass | — | Pass |
| `errors/014-function-literal-args` | Pass | — | Pass |
| `evaluation/001-kind-classify` | Pass | — | Pass |
| `evaluation/003-ref-cycle` | Pass | — | Pass |
| `evaluation/004-duplicate-later-wins` | Pass | — | Pass |
| `evaluation/005-op-coerce-values` | Pass | — | Pass |
| `evaluation/006-member-pluck-and-null` | Pass | — | Pass |
| `evaluation/008-builtin-sort-locale` | Pass | — | Pass |
| `evaluation/010-function-registered` | Pass | — | Pass |
| `evaluation/011-function-null-required-arg` | Pass | — | Pass |
| `evaluation/012-kind-query-dollar-name` | Pass | — | Pass |
| `grammar/003-fence-multiple-joined` | Pass | — | Pass |
| `grammar/004-comment-strip` | Pass | — | Pass |
| `grammar/005-lex-escapes` | Pass | — | Pass |
| `grammar/006-lex-minus-and-skip` | Pass | — | Pass |
| `grammar/008-expr-precedence-and-keys` | Pass | — | Pass |
| `grammar/009-member-digits-field` | Pass | — | Pass |
| `grammar/010-roundtrip-tree` | Pass | — | Pass |
| `state/001-store-auto-declare` | Pass | — | Pass |
| `state/002-binding-two-way` | Pass | Pass | Pass |
| `state/003-form-scope` | Pass | Pass | Pass |
| `state/004-form-page-level` | Pass | Pass | Pass |
| `state/005-validation-rules` | Pass | — | — |
| `streaming/001-worked-example` | Pass | — | Pass |
| `streaming/003-multiline-ternary-across-chunks` | Pass | — | Pass |
| `streaming/005-fence-arrives-late` | Pass | — | Pass |
| `streaming/006-truncated-string-escape` | Pass | — | Pass |

## Renderer checks

| Item | Test | Result |
| --- | --- | --- |
| Early static speech and partial strings | [Settled heading](tests/conformance/stream.test.ts) | Pass |
| Pagination, row selection and currency sorting | [Table navigation](tests/voice.test.ts) | Pass |
| Earcons, list summary and chart detail | [Structural sounds and chart points](tests/voice.test.ts) | Pass |
| Queue interruption | [In-flight cancellation](tests/voice.test.ts) | Pass |
| Synonyms and input disposal | [Typed input](tests/voice.test.ts) | Pass |
| Confirmation and form isolation | [Duplicate field names](tests/voice.test.ts) | Pass |
| Unknown components and replacements | [Unsupported component](tests/voice.test.ts) | Pass |
| Node transcript and speech failure | [Transcript-only and mocked TTS outage](tests/voice.test.ts) | Pass |
| Web Speech input and output | [Mocked recognition start and cancellation](tests/voice.test.ts) | Pass |
| Live stream decoding | [Fragmented mock SSE](tests/voice.test.ts) | Pass |
| Query and mutation failures | [Two rejected tool cases](tests/voice.test.ts) | Pass |
| Recipe selection, validation, review, retry and changed shopping list | [Kitchen conversation](tests/kitchen.test.ts) | Pass |
| Timer validation and confirmation | [Lemon recipe with simulated clock](tests/kitchen.test.ts) | Pass |

These results cover the vendored cases and listed checks. They do not establish full component coverage, recognition accuracy or live audio quality. The inline Query classification fixture intentionally exercises an unmapped component. Its runner filters only that specific upstream warning. The rejected query test checks the expected Core error log directly.
