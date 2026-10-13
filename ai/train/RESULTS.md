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
