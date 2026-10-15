# Clario's AI: training kit

Clario's assistant is our own fine-tuned model. It **never works out figures
itself**: it picks one of Clario's tools, the tool runs in the database *as the
person asking* (so their role's limits apply), and the model copies the
already-written figures ("₦12,400") into its answer.

## Pieces

| Path | What it does |
|---|---|
| `apps/mobile/src/features/assistant/` | The app's assistant code, shared with this kit: `tools.json` (the tools the model may call), `tools.ts` (runs them), `prompt.ts` (the instructions and how replies are read). |
| `tools/execute.mjs` | Runs a tool against Clario's database functions. Used by the generator now and by the server later. Money comes back formatted; comparisons and totals are worked out here, never by the model. |
| `generator/simulate.mjs` | Creates realistic businesses (shops, wholesalers, food, services…; Nigeria, Ghana, UK) with about a month of sales, credit sales, restocks, expenses, withdrawals and corrections, using Clario's real migrations in PGlite. Same seed → same business. |
| `generator/intents.mjs` | The question types, tagged by app stage: which tools to call, and which answer case applies given the real results (including "not allowed" for staff). |
| `voice/wording-form.html` | The Clario Wording Studio page (published privately at https://claude.ai/artifact/XYKHyeJe5Sb64Xp8mJQkoG) where the founder writes wording; `voice/import.mjs` turns what it saved into `voice.json`. |
| `voice/voice.json` | **The wording, written by people, not generated.** How customers ask each question, and how Clario answers each case. Figures and names are `{placeholders}`; numbers and money signs are rejected. |
| `generator/build-dataset.mjs` | Combines the wording with simulated businesses → training conversations (`ai/data/train.jsonl`, `eval.jsonl`, `coverage.json`; git-ignored). |
| `eval/score.mjs` | Grades a model version: right tools and arguments; every money figure in an answer copied from a tool result; no money figures in answers to staff who aren't allowed to see them. Any leak fails the run. |

## Commands (from the repo root)

```sh
npm run test:ai                                 # pipeline tests
npm run ai:generate -- --businesses 40          # build the dataset from voice.json
npm run ai:generate -- --stage 8                # only question types up to stage 8
npm run ai:score -- ai/data/eval.jsonl predictions.jsonl
```

`coverage.json → missing_wording` lists the cases that still need wording.

## Each new app stage

1. Add tools (and their database functions, with tests) for the new feature.
2. Add question types in `intents.mjs` with the new stage number.
3. Add wording for them in `voice.json`.
4. Rebuild the dataset, retrain, score. A model version ships only with zero leaks.

## Rules

- No figure is ever typed into wording or computed by the model.
- The model only sees what the asking person's role allows; the database enforces it.
- Real customer conversations are used for training only with their consent.
