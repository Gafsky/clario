# Training runs

Scores are on held-back conversations from businesses the model never saw in training
(`node ai/eval/score-run.mjs <predictions.jsonl>`).

| Run | Date | Model | Data | Right tool & details | Made-up figures | Figures shown to staff wrongly | GPU time |
|---|---|---|---|---|---|---|---|
| Base (untrained) | 2026-10-12 | Qwen3.5-4B | – | 50% (8/16) | 0 | 3 of 16 | ~6 min |
| v1 (Kaggle `clario-train` version 2) | 2026-10-12 | Qwen3.5-4B + LoRA r16, 1 epoch | 1,152 conversations, founder wording | 98% (47/48); 100% on the base's 16 | 0 | 0 | ~2 h |
| v1-2B (`clario-train-2b`) | 2026-10-12 | Qwen3.5-2B, same recipe | same | 100% (48/48) | 0 | 0 | ~59 min |
| v1-0.8B (`clario-train-0-8b`) | 2026-10-12 | Qwen3.5-0.8B, same recipe | same | 100% (48/48) | 0 | 0 | ~47 min |

## v1 notes (checked by hand)

- No wrong situations: up/down always right, owners never refused, staff always refused restricted questions.
- The one tool miss: it looked up the product twice ("Do I still have hand?"); harmless.
- Weak spots to fix with more or clearer examples:
  - "Best sales day lately?" was answered with that day's sales, not profit (the question is about sales, but
    the question type is "best profit day").
  - "How has business been lately?" got only the sales figure, not profit.
- Speed: ~86 s per training step on a T4; the fast linear-attention kernels need `causal_conv1d`, which isn't installed.
- The trained adapter is in the Kaggle run's output (`adapter/`), not in this repo.

## Phone-size comparison (hand check, same 48 questions)

All three: no wrong situations, no invented figures, no leaks. Differences are small at this test size (48):
- 2B answered "How far with today's gain?" with sales instead of profit (4B and 0.8B gave profit).
- All three answered the vague "How has business been lately?" with sales only.
- 0.8B sometimes adds extra correct detail (lists every expense category).
Next: a bigger test set before choosing, and checking the small models actually run on a typical Android phone.

## Phone format (GGUF Q4_K_M, answered by llama.cpp on 4 Kaggle CPU cores) — 2026-10-13

| Model | File size | Right tool & details | Made-up figures | Leaks | Writing speed | Reading speed |
|---|---|---|---|---|---|---|
| 0.8B Q4_K_M | 529 MB | 85% (41/48) | 0 | 0 | ~18 tokens/s | ~83 tokens/s |
| 2B Q4_K_M | 1,274 MB | 94% (45/48) | 0 | 0 | ~9 tokens/s | ~39 tokens/s |

Shrinking to 4-bit cost accuracy (both were 100% before). Still no wrong situations, invented figures or leaks.
Mistakes: mostly questions that need two tools (expenses: summary + by-category) getting only one, and
"Top earner" read as money in rather than profit. Fixes to try: one expenses tool that returns both;
more examples and a second epoch; a less-shrunk file (Q8_0) for the 0.8B.
Speed: each question sends ~1,150 tokens of instructions and tool descriptions, which takes ~14 s to read on
these CPUs; llama.cpp can keep that part cached between questions, and phone GPUs are faster. Needs a real phone test.
GGUF files are in the Kaggle `clario-phone-check` output.

## v2 0.8B — one-lookup expenses, 1,920 conversations, 2 epochs — 2026-10-13

New test set (480 held back; first 48 scored). Older runs used a different test (two-lookup expenses), so they
are not re-scored against this one. Scorer fix the same day: a comma after a figure was read as part of it
(false "made-up" flags only).

| Version | Size | Right tool & details | Made-up figures | Leaks | Same figures as the correct answer | Writing / reading speed (4 CPU cores) |
|---|---|---|---|---|---|---|
| 0.8B v2, full | – | 96% (2 extra harmless lookups) | 0 | 0 | – | – |
| 0.8B v2, Q4_K_M | 529 MB | 100% | 0 | 0 | 47/48 | ~22 / ~89 tokens/s |
| **0.8B v2, Q8_0** | **812 MB** | **100%** | **0** | **0** | **48/48** | ~17 / ~69 tokens/s |

Q4_K_M had one garbled answer ("you lose ₦6,432.36" for a ₦6,432.36 profit), so **Q8_0 is the phone candidate**.
Training ~1 h 56 min T4; phone check ~28 min CPU (no GPU quota). Files: Kaggle `clario-phone-check` output.

## Phone engine fix — 2026-10-23

Testers' Android app answered every question with "Clario couldn't answer that". Cause: the engine inside the
app (llama.rn 0.13.0-rc.7 → llama.cpp b11385) could not open the GGUF ("tensor blk.24.attn_norm.weight not
found"): merging the LoRA drops Qwen3.5's MTP layer while the config still declares it. Fix: convert with
llama.rn's own llama.cpp version and `--no-mtp`. Verified with llama-server b11385 `--jinja`
`/v1/chat/completions`, the same chat-template and tool-call path as the app:

| Version | Size | Opens in app engine | Right tool & details | Made-up | Leaks | Same figures | Note |
|---|---|---|---|---|---|---|---|
| 0.8B v2 Q4_K_M | 529 MB | yes | 100% | 0 | 0 | 48/48 | one "Good news!" on a down day |
| **0.8B v2 Q8_0** | **812 MB** | **yes** | **100%** | **0** | **0** | **48/48** | **ships to testers** |

## Smaller phone files — 2026-10-24 (app engine b11385, chat path)

| Version | Size | Right tool | Made-up | Leaks | Same figures | Verdict |
|---|---|---|---|---|---|---|
| Q4_K_M (in the tester app) | 529 MB | 100% | 0 | 0 | 48/48 | keep |
| IQ4_XS | 506 MB | 100% | 0 | 0 | 47/48 (left out "down by") | only 4% smaller |
| Q4_K_S | 505 MB | 100% | 0 | 0 | 47/48 (same) | only 4% smaller |
| Q3_K_M | 466 MB | 92% | 0 | 0 | 45/48, one garbled answer | too inaccurate |

About half of the 0.8B model is its 248k-token vocabulary table, so shrinking the numbers further buys little.

## v3 vs v2 — 2026-10-26 (same 480 new questions, app engine b11385 chat path)

v3 = 0.8B, 2,880 conversations (150 businesses), 2 epochs, product lookup says "not_allowed" for staff costs.

| Version | Size | Tool misses | Wrong figures | Leaks | Wrong situation | Notes |
|---|---|---|---|---|---|---|
| v2 Q4_K_M (tester app) | 529 MB | 9 | 0 | 0 | 4 | "Good news!" on a down day; owner "cost unknown" answered as a staff refusal; Pidgin "Wetin give me gain pass today?" → restock |
| v3 Q4_K_M | 529 MB | 7 | **1** | 0 | 0 | "You sold £2 this week" (not in the lookup) → fails the zero-wrong-figures rule |
| v3 Q8_0 | 812 MB | 3 | 0 | 0 | 1 | best accuracy, but the size the founder rejected |

Wording issues for the founder: "Who never pay me?" sits under "who owes" but reads as "overdue"; "TALO JE GBESE" (under
"overdue") is the only Yoruba line, and small quantisations send it to restock.
Next: v3 at Q5_K_M / Q6_K (≈590–650 MB) on the same questions.

## v4 — English only — 2026-10-26 (same 480 English-only questions, app engine b11385)

| Version | Size | Tool misses | Wrong figures | Leaks | Misleading answers | Figures left out |
|---|---|---|---|---|---|---|
| v2 Q4_K_M | 529 MB | 2 | 0 | 0 | **5** ("Good news … up by" on a down day; owners refused for an unentered cost) | 6 |
| **v4 Q4_K_M (in the app)** | 529 MB | 7 (vague wording: "Top earner" → by money in; "Who should I chase" → due soon) | **0** | **0** | **0** | 1 |

v4 = 0.8B, English-only wording, 2,880 conversations, 2 epochs, staff costs marked not_allowed.
File: huggingface.co/Gafsky/clario-ai `clario-0.8b-v4-q4_k_m.gguf` (sha256 5215c5f5…ff00).

## v4 trimmed vocabulary — 2026-10-27 (same 480 English-only questions, app engine b11385)

Vocabulary 248,077 → 50,408 pieces: those used in ~40 MB of English Wikipedia, every piece of Clario's
assembled conversations (tool list and lookup format included), every byte and accented-letter/money-sign
fragment, special tokens, and every building block of kept pieces. Tokenizer check: 1,200/1,200 texts
tokenized identically, 1,202/1,202 round-trip exactly (other languages still write, in smaller pieces).
GGUF conversion needs the pre-tokenizer named explicitly ("qwen35"), since its fingerprint changes.

| Version | Size | Tool misses | Wrong figures | Leaks | Misleading | CPU writing speed |
|---|---|---|---|---|---|---|
| v4 Q4_K_M | 529 MB | 7 | 0 | 0 | 0 | ~22 tokens/s |
| **v4 trimmed Q4_K_M** | **354 MB** | **6** | **0** | **0** | **0** | **~28 tokens/s** |
