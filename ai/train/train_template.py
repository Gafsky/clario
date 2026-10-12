# Clario assistant - fine-tune run on Kaggle (free T4 GPU).
#
# Base model: Qwen/Qwen3.5-4B (Apache-2.0). Method: LoRA on a 4-bit copy
# (QLoRA), so it fits a 16 GB T4. The training conversations are embedded
# below (built by ai/generator from the founder's wording + simulated
# businesses). Outputs in /kaggle/working:
#   adapter/                 the trained LoRA weights (stay on Kaggle)
#   predictions_trained.jsonl, predictions_base.jsonl   answers on held-back examples
#   metrics.json, train_log.txt
# Scoring happens back in the repo with ai/eval/score.mjs.
import base64, gzip, json, os, re, subprocess, sys, time

os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")
T0 = time.time()
OUT = "/kaggle/working"
LOG = open(os.path.join(OUT, "train_log.txt"), "w")


def log(*a):
    msg = " ".join(str(x) for x in a)
    print(msg, flush=True)
    LOG.write(msg + "\n")
    LOG.flush()


subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-U", "transformers", "accelerate", "peft", "bitsandbytes"], check=True)
# Fast kernels for Qwen3.5's linear-attention layers; without them it still works, just slower.
fla = subprocess.run([sys.executable, "-m", "pip", "install", "-q", "flash-linear-attention"])

import torch
import transformers
from transformers import AutoModelForMultimodalLM, AutoTokenizer, AutoProcessor, BitsAndBytesConfig, Trainer, TrainingArguments, TrainerCallback
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training

BASE = "Qwen/Qwen3.5-4B"
CFG = __CONFIG__
DATA = json.loads(gzip.decompress(base64.b64decode("__DATA__")).decode("utf-8"))
TOOLS = DATA["tools"]

log("flash-linear-attention installed:", fla.returncode == 0)
log("torch", torch.__version__, "| transformers", transformers.__version__, "| gpu", torch.cuda.get_device_name(0) if torch.cuda.is_available() else "none")
log("train", len(DATA["train"]), "| eval", len(DATA["eval"]), "| config", json.dumps(CFG))

# ---------------------------------------------------------------- tokenizer
tok = AutoTokenizer.from_pretrained(BASE)
if not tok.chat_template:
    tok.chat_template = AutoProcessor.from_pretrained(BASE).chat_template
if tok.pad_token is None:
    tok.pad_token = tok.eos_token


def for_template(messages):
    # The chat template wants tool-call arguments as objects, not JSON strings.
    out = []
    for m in messages:
        m = dict(m)
        if m.get("tool_calls"):
            m["tool_calls"] = [{"type": "function", "id": c.get("id"), "function": {"name": c["function"]["name"], "arguments": json.loads(c["function"]["arguments"])}} for c in m["tool_calls"]]
            m["content"] = m.get("content") or ""
        out.append(m)
    return out


def render(messages, gen_prompt=False):
    return tok.apply_chat_template(for_template(messages), tools=TOOLS, tokenize=False, add_generation_prompt=gen_prompt, enable_thinking=False)


# --------------------------------------------------- training examples + mask
# Loss only on what Clario says (tool calls and answers), not on the question,
# the instructions or the tool results.
stats = {"exact_spans": 0, "marker_spans": 0, "too_long": 0}


def encode(ex):
    msgs = ex["messages"]
    full = render(msgs)
    spans = []
    ok = True
    for i, m in enumerate(msgs):
        if m["role"] != "assistant":
            continue
        prefix = render(msgs[:i], gen_prompt=True)
        upto = render(msgs[: i + 1])
        if not (upto.startswith(prefix) and full.startswith(upto)):
            ok = False
            break
        spans.append((len(prefix), len(upto)))
    if ok:
        stats["exact_spans"] += 1
    else:
        stats["marker_spans"] += 1
        spans = []
        for mm in re.finditer(r"<\|im_start\|>assistant\n", full):
            end = full.find("<|im_end|>", mm.end())
            spans.append((mm.end(), end + len("<|im_end|>") if end >= 0 else len(full)))
    enc = tok(full, return_offsets_mapping=True, add_special_tokens=False)
    ids = enc["input_ids"]
    labels = [-100] * len(ids)
    for k, (s, e) in enumerate(enc["offset_mapping"]):
        if any(a <= s < b for a, b in spans):
            labels[k] = ids[k]
    if len(ids) > CFG["max_len"]:
        stats["too_long"] += 1
        return None
    return {"input_ids": ids, "labels": labels}


train = [x for x in (encode(e) for e in DATA["train"]) if x]
lens = sorted(len(x["input_ids"]) for x in train)
log("encoded", len(train), "| mask", json.dumps(stats), "| tokens median", lens[len(lens) // 2], "max", lens[-1])
log("sample (first 600 chars):\n" + render(DATA["train"][0]["messages"])[:600])


def collate(batch):
    n = max(len(b["input_ids"]) for b in batch)
    ids = torch.full((len(batch), n), tok.pad_token_id)
    lab = torch.full((len(batch), n), -100)
    att = torch.zeros((len(batch), n), dtype=torch.long)
    for i, b in enumerate(batch):
        L = len(b["input_ids"])
        ids[i, :L] = torch.tensor(b["input_ids"])
        lab[i, :L] = torch.tensor(b["labels"])
        att[i, :L] = 1
    return {"input_ids": ids, "labels": lab, "attention_mask": att}


# --------------------------------------------------------------------- model
bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_compute_dtype=torch.float16, bnb_4bit_use_double_quant=True)
model = AutoModelForMultimodalLM.from_pretrained(BASE, quantization_config=bnb, device_map={"": 0}, dtype=torch.float16)
log("loaded model in", round(time.time() - T0), "s | class", type(model).__name__)

# ------------------------------------------------------------ generation/eval
TOOL_BLOCK = re.compile(r"<tool_call>(.*?)</tool_call>", re.S)


def parse_value(v):
    v = v.strip()
    try:
        return json.loads(v)
    except Exception:
        return v


def parse_calls(text):
    calls = []
    for block in TOOL_BLOCK.findall(text):
        block = block.strip()
        fn = re.search(r"<function=([\w.-]+)>(.*?)(?:</function>|$)", block, re.S)
        if fn:  # XML style
            args = {p: parse_value(v) for p, v in re.findall(r"<parameter=([\w.-]+)>(.*?)</parameter>", fn.group(2), re.S)}
            calls.append({"name": fn.group(1), "arguments": args})
            continue
        try:  # JSON style
            j = json.loads(block)
            a = j.get("arguments", {})
            calls.append({"name": j.get("name"), "arguments": json.loads(a) if isinstance(a, str) else a})
        except Exception:
            calls.append({"name": None, "arguments": {}, "raw": block[:200]})
    return calls


def strip_think(text):
    return re.sub(r"<think>.*?</think>", "", text, flags=re.S).replace("<|im_end|>", "").replace("<|endoftext|>", "").strip()


@torch.no_grad()
def generate(prompt):
    ids = tok(prompt, return_tensors="pt", add_special_tokens=False).to(model.device)
    out = model.generate(**ids, max_new_tokens=CFG["max_new_tokens"], do_sample=False, pad_token_id=tok.pad_token_id)
    return tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=False)


def predict(examples, path, label):
    t = time.time()
    model.eval()
    with open(os.path.join(OUT, path), "w") as f:
        for n, ex in enumerate(examples):
            msgs = ex["messages"]
            first = generate(render(msgs[:2], gen_prompt=True))
            calls = parse_calls(first)
            # The answer step always sees the correct tool results, so the
            # answer is judged on its own (copying figures, refusing staff).
            last = len(msgs) - 1
            answer = strip_think(generate(render(msgs[:last], gen_prompt=True)))
            f.write(json.dumps({"id": ex["id"], "tool_calls": calls, "answer": answer, "raw_first": first[:300]}) + "\n")
            if n < 3:
                log(f"[{label}] Q:", msgs[1]["content"], "| calls:", json.dumps(calls), "| A:", answer)
    log(label, "predictions:", len(examples), "in", round(time.time() - t), "s")


evalset = DATA["eval"][: CFG["eval_n"]]
if CFG["base_n"]:
    predict(evalset[: CFG["base_n"]], "predictions_base.jsonl", "base")

# --------------------------------------------------------------------- train
model = prepare_model_for_kbit_training(model, use_gradient_checkpointing=True, gradient_checkpointing_kwargs={"use_reentrant": False})
skip = ("visual", "vision", "lm_head", "mtp")
targets = sorted({name for name, mod in model.named_modules() if mod.__class__.__name__ in ("Linear", "Linear4bit") and not any(s in name for s in skip)})
log("LoRA on", len(targets), "linear layers, e.g.", targets[:4])
model = get_peft_model(model, LoraConfig(r=CFG["lora_r"], lora_alpha=CFG["lora_r"] * 2, lora_dropout=0.05, target_modules=targets, task_type="CAUSAL_LM"))
model.print_trainable_parameters()


class TimeGuard(TrainerCallback):
    # Stop training (and still evaluate + save) before using too much free GPU time.
    def on_step_end(self, args, state, control, **kw):
        if time.time() - T0 > CFG["train_budget_s"]:
            log("time budget reached at step", state.global_step)
            control.should_training_stop = True

    def on_log(self, args, state, control, logs=None, **kw):
        log("step", state.global_step, json.dumps(logs or {}), "| elapsed", round(time.time() - T0), "s")


args = TrainingArguments(
    output_dir=os.path.join(OUT, "ckpt"),
    per_device_train_batch_size=1,
    gradient_accumulation_steps=CFG["grad_accum"],
    num_train_epochs=CFG["epochs"],
    learning_rate=CFG["lr"],
    lr_scheduler_type="cosine",
    warmup_steps=5,
    logging_steps=10,
    save_strategy="no",
    fp16=True,
    report_to=[],
    remove_unused_columns=False,
    seed=7,
)
class ClarioTrainer(Trainer):
    # Scores only the positions where Clario speaks. The full vocabulary
    # (~250k words) at every position does not fit a 16 GB GPU.
    def compute_loss(self, model, inputs, return_outputs=False, num_items_in_batch=None):
        labels = inputs["labels"]
        keep = (labels[0, 1:] != -100).nonzero().squeeze(-1)  # positions that predict a Clario token
        out = model(input_ids=inputs["input_ids"], attention_mask=inputs["attention_mask"], logits_to_keep=keep)
        logits = out.logits[0]
        if logits.shape[0] != keep.shape[0]:  # model ignored logits_to_keep: fall back to slicing
            logits = logits[keep]
        targets = labels[0, keep + 1]
        loss = torch.nn.functional.cross_entropy(logits.float(), targets)
        return (loss, out) if return_outputs else loss


trainer = ClarioTrainer(model=model, args=args, train_dataset=train, data_collator=collate, callbacks=[TimeGuard()])
trainer.model_accepts_loss_kwargs = False
result = trainer.train()
log("trained:", json.dumps(result.metrics))
model.save_pretrained(os.path.join(OUT, "adapter"))

predict(evalset, "predictions_trained.jsonl", "trained")
json.dump({"config": CFG, "mask": stats, "train_metrics": result.metrics, "seconds": round(time.time() - T0), "transformers": transformers.__version__, "base_model": BASE}, open(os.path.join(OUT, "metrics.json"), "w"), indent=2)
log("done in", round(time.time() - T0), "s")
