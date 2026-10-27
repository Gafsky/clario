# Clario assistant - phone format check on Kaggle (CPU only, no GPU quota).
#
# For each trained small model: merge the LoRA adapter into Qwen3.5, convert to
# GGUF (the format llama.cpp / llama.rn use on iPhone and Android), shrink it to
# 4-bit (Q4_K_M), then answer the same held-back questions with llama.cpp itself
# and record file size and speed. Outputs in /kaggle/working:
#   <name>-q4_k_m.gguf, predictions_<name>_q4.jsonl, phone_metrics.json, phone_log.txt
import urllib.error
import base64, glob, gzip, json, os, re, subprocess, sys, time, urllib.request

T0 = time.time()
OUT = "/kaggle/working"
LOG = open(os.path.join(OUT, "phone_log.txt"), "w")


def log(*a):
    msg = " ".join(str(x) for x in a)
    print(msg, flush=True)
    LOG.write(msg + "\n")
    LOG.flush()


def sh(cmd, **kw):
    log("$", cmd if isinstance(cmd, str) else " ".join(cmd))
    return subprocess.run(cmd, shell=isinstance(cmd, str), check=True, **kw)


LLAMA_REF = __LLAMA_REF__
MODELS = json.loads(__MODELS__)  # [{"name", "base", "kernel_slug", "quants", "trim"}]
CFG = json.loads(__CONFIG__)
DATA = json.loads(gzip.decompress(base64.b64decode("__DATA__")).decode("utf-8"))
TOOLS = DATA["tools"]
EVAL = DATA["eval"][: CFG["eval_n"]]

sh([sys.executable, "-m", "pip", "install", "-q", "-U", "transformers", "accelerate", "peft", "sentencepiece", "protobuf"])
# Kaggle's CPU image ships an old torchao that makes peft refuse to load adapters; it isn't needed here.
subprocess.run([sys.executable, "-m", "pip", "uninstall", "-y", "-q", "torchao"])
import torch
import transformers
from transformers import AutoModelForMultimodalLM, AutoTokenizer, AutoProcessor
from peft import PeftModel

log("torch", torch.__version__, "| transformers", transformers.__version__, "| cpus", os.cpu_count())

# llama.cpp: converter + quantizer + server (CPU build).
# The converter and engine must be the same llama.cpp release the app (llama.rn) bundles,
# or the phone cannot open the file.
sh(f"git clone --depth 1 --branch {LLAMA_REF} https://github.com/ggml-org/llama.cpp /tmp/llama.cpp")
sh([sys.executable, "-m", "pip", "install", "-q", "/tmp/llama.cpp/gguf-py"])
sh("cmake -S /tmp/llama.cpp -B /tmp/llama.cpp/build -DGGML_CUDA=OFF -DLLAMA_CURL=OFF -DCMAKE_BUILD_TYPE=Release > /dev/null")
sh(f"cmake --build /tmp/llama.cpp/build --target llama-quantize llama-server -j {os.cpu_count()} > /dev/null")
BIN = "/tmp/llama.cpp/build/bin"
log("llama.cpp built in", round(time.time() - T0), "s; commit", subprocess.run("git -C /tmp/llama.cpp rev-parse --short HEAD", shell=True, capture_output=True, text=True).stdout.strip())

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
        if fn:
            args = {p: parse_value(v) for p, v in re.findall(r"<parameter=([\w.-]+)>(.*?)</parameter>", fn.group(2), re.S)}
            calls.append({"name": fn.group(1), "arguments": args})
            continue
        try:
            j = json.loads(block)
            a = j.get("arguments", {})
            calls.append({"name": j.get("name"), "arguments": json.loads(a) if isinstance(a, str) else a})
        except Exception:
            calls.append({"name": None, "arguments": {}, "raw": block[:200]})
    return calls


def strip_think(text):
    return re.sub(r"<think>.*?</think>", "", text, flags=re.S).replace("<|im_end|>", "").replace("<|endoftext|>", "").strip()


def for_template(messages):
    out = []
    for m in messages:
        m = dict(m)
        if m.get("tool_calls"):
            m["tool_calls"] = [{"type": "function", "id": c.get("id"), "function": {"name": c["function"]["name"], "arguments": json.loads(c["function"]["arguments"])}} for c in m["tool_calls"]]
            m["content"] = m.get("content") or ""
        out.append(m)
    return out


# --------------------------------------------------------- vocabulary trimming
# Clario is English-only, but Qwen's vocabulary holds ~248k word-pieces for many
# languages, and its table is a large share of the file. This keeps the pieces
# that real English text uses (counted on a sample of English Wikipedia), every
# piece seen in Clario's conversations, every single byte and accented-letter /
# money-sign fragment (so any text can still be written, just in smaller
# pieces), and all special tokens.

ALLOWED_EXTRA = set("₦₵€£¥₹’‘“”—–…•°×÷±§©®™")


def _bytes_to_unicode():
    bs = list(range(ord("!"), ord("~") + 1)) + list(range(ord("¡"), ord("¬") + 1)) + list(range(ord("®"), ord("ÿ") + 1))
    cs = bs[:]
    n = 0
    for b in range(256):
        if b not in bs:
            bs.append(b)
            cs.append(256 + n)
            n += 1
    return {chr(c): b for b, c in zip(bs, cs)}


def _wanted(piece, u2b):
    try:
        raw = bytes(u2b[ch] for ch in piece)
    except KeyError:
        return False
    if len(raw) == 1:
        return True  # byte fallback: keeps every possible text writable
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        return len(raw) <= 3  # fragments of accented letters and symbols such as é or ₦
    # Single accented letters and money signs, so names like "Adéọlá" stay readable.
    return len(text) == 1 and (("À" <= text <= "ɏ") or text in ALLOWED_EXTRA)


def english_sample_ids(tok, megabytes=40):
    # Pieces used at least twice in ~40 MB of English Wikipedia text.
    import pyarrow.parquet as pq
    url = "https://huggingface.co/datasets/Salesforce/wikitext/resolve/main/wikitext-103-raw-v1/train-00000-of-00002.parquet"
    path = "/tmp/wikitext.parquet"
    urllib.request.urlretrieve(url, path)
    counts = {}
    size = 0
    for text in pq.read_table(path, columns=["text"]).column("text").to_pylist():
        if not text.strip():
            continue
        for i in tok(text, add_special_tokens=False)["input_ids"]:
            counts[i] = counts.get(i, 0) + 1
        size += len(text)
        if size > megabytes * 1_000_000:
            break
    return {i for i, c in counts.items() if c >= 2}


def trim_vocabulary(model, tok):
    t0 = time.time()
    tj = json.loads(tok.backend_tokenizer.to_str())
    vocab = tj["model"]["vocab"]
    u2b = _bytes_to_unicode()
    keep = {i for p, i in vocab.items() if _wanted(p, u2b)}
    english = english_sample_ids(tok)
    log(f"English sample uses {len(english)} pieces")
    keep |= english
    # Everything Clario's own conversations use, assembled exactly as the phone
    # does — including the tool list and the model's own lookup format
    # (<tool_call><function=…><parameter=…>), which only appear once assembled.
    for ex in DATA["eval"] + DATA.get("train", []):
        full = tok.apply_chat_template(for_template(ex["messages"]), tools=TOOLS, tokenize=False, enable_thinking=False)
        keep.update(tok(full, add_special_tokens=False)["input_ids"])
        prompt = tok.apply_chat_template(for_template(ex["messages"][:2]), tools=TOOLS, tokenize=False, add_generation_prompt=True, enable_thinking=False)
        keep.update(tok(prompt, add_special_tokens=False)["input_ids"])
    added = {a["id"]: a for a in tj.get("added_tokens", [])}
    keep.update(added.keys())
    # A piece is only reachable if the pieces it is merged from are kept too
    # ("ch" + "ase" -> "chase"), so keep every building block of every kept piece.
    made_from = {}
    for m in tj["model"]["merges"]:
        a, b = m.split(" ", 1) if isinstance(m, str) else m
        made_from.setdefault(a + b, (a, b))
    piece_of = {i: p for p, i in vocab.items()}
    stack = [piece_of[i] for i in keep if i in piece_of]
    while stack:
        parts = made_from.get(stack.pop())
        if not parts:
            continue
        for part in parts:
            pid = vocab.get(part)
            if pid is not None and pid not in keep:
                keep.add(pid)
                stack.append(part)
    old_ids = sorted(keep)
    remap = {old: new for new, old in enumerate(old_ids)}
    id_to_piece = {i: p for p, i in vocab.items()}
    tj["model"]["vocab"] = {id_to_piece[o]: remap[o] for o in old_ids if o in id_to_piece}
    merges = tj["model"]["merges"]
    kept_pieces = tj["model"]["vocab"]

    def mparts(m):
        return m.split(" ", 1) if isinstance(m, str) else m

    tj["model"]["merges"] = [m for m in merges if (lambda a, b: a in kept_pieces and b in kept_pieces and (a + b) in kept_pieces)(*mparts(m))]
    for a in tj.get("added_tokens", []):
        a["id"] = remap[a["id"]]
    cfg = {"added_tokens_decoder": {str(remap[i]): {k: v for k, v in a.items() if k != "id"} for i, a in added.items()}}

    idx = torch.tensor(old_ids, dtype=torch.long)
    emb = model.get_input_embeddings()
    new_emb = torch.nn.Embedding(len(old_ids), emb.weight.shape[1])
    new_emb.weight.data = emb.weight.data[idx].clone()
    out = model.get_output_embeddings()
    tied = out is not None and out.weight.data_ptr() == emb.weight.data_ptr()
    model.set_input_embeddings(new_emb)
    if out is not None:
        new_out = torch.nn.Linear(out.weight.shape[1], len(old_ids), bias=False)
        new_out.weight.data = new_emb.weight.data if tied else out.weight.data[idx].clone()
        model.set_output_embeddings(new_out)
    for c in [model.config, getattr(model.config, "text_config", None)]:
        if c is not None and hasattr(c, "vocab_size"):
            c.vocab_size = len(old_ids)
    log(f"vocabulary trimmed: {len(vocab) + len(added)} -> {len(old_ids)} entries ({len(tj['model']['merges'])} of {len(merges)} merges kept, tied={tied}) in {round(time.time() - t0)} s")
    return model, tj, cfg


def check_trimmed_tokenizer(orig, merged_dir):
    # Every conversation must turn into the same word-pieces as before, and any
    # text at all (other languages included) must still round-trip exactly.
    new = AutoTokenizer.from_pretrained(merged_dir)
    texts = [m.get("content") or "" for ex in DATA["eval"][:200] for m in ex["messages"]]
    # Whole conversations as the phone assembles them (tool list, lookup format, answers).
    texts += [orig.apply_chat_template(for_template(ex["messages"]), tools=TOOLS, tokenize=False, enable_thinking=False) for ex in DATA["eval"][:200]]
    texts += ["Ẹ kú àárọ̀ 你好 Привет ₦12,400 £3.50 GH₵70", json.dumps(TOOLS)]
    same = sum(orig.convert_ids_to_tokens(orig(t, add_special_tokens=False)["input_ids"]) == new.convert_ids_to_tokens(new(t, add_special_tokens=False)["input_ids"]) for t in texts[:-2])
    roundtrip = sum(new.decode(new(t, add_special_tokens=False)["input_ids"]) == t for t in texts)
    log(f"tokenizer check: identical pieces {same}/{len(texts) - 2}, exact round-trip {roundtrip}/{len(texts)}")
    if same != len(texts) - 2 or roundtrip != len(texts):
        raise SystemExit("trimmed tokenizer changed how text is read; stopping")


# Runs llama.cpp's converter, telling it the trimmed vocabulary is still "qwen35"
# when its fingerprint check (which hashes a test sentence) no longer matches.
WRAPPER_SOURCE = """import runpy, sys
sys.path.insert(0, '/tmp/llama.cpp')
import conversion.base as cb
_orig = cb.TextModel.get_vocab_base_pre
def _pre(self, tokenizer):
    try:
        return _orig(self, tokenizer)
    except NotImplementedError:
        return 'qwen35'
cb.TextModel.get_vocab_base_pre = _pre
sys.argv = ['convert_hf_to_gguf.py'] + sys.argv[1:]
runpy.run_path('/tmp/llama.cpp/convert_hf_to_gguf.py', run_name='__main__')
"""


metrics = {"llama_cpp_cpu_threads": os.cpu_count(), "models": {}}

for M in MODELS:
    name, base = M["name"], M["base"]
    t = time.time()
    found = glob.glob(f"/kaggle/input/**/{M['kernel_slug']}/**/adapter_config.json", recursive=True) or glob.glob("/kaggle/input/**/adapter_config.json", recursive=True)
    adapters = [os.path.dirname(p) for p in found if M["kernel_slug"] in p] or [os.path.dirname(p) for p in found]
    log(name, "adapter candidates:", adapters)
    adapter = adapters[0]

    tok = AutoTokenizer.from_pretrained(base)
    if not tok.chat_template:
        tok.chat_template = AutoProcessor.from_pretrained(base).chat_template
    model = AutoModelForMultimodalLM.from_pretrained(base, dtype=torch.float32)
    model = PeftModel.from_pretrained(model, adapter).merge_and_unload()
    merged = f"/tmp/{name}-merged"
    if M.get("trim"):
        model, tok_json, tok_cfg = trim_vocabulary(model, tok)
    model.save_pretrained(merged, safe_serialization=True)
    tok.save_pretrained(merged)
    try:
        AutoProcessor.from_pretrained(base).save_pretrained(merged)
    except Exception as e:
        log("processor save skipped:", e)
    if M.get("trim"):
        # The trimmed tokenizer replaces the original files the saves above wrote.
        json.dump(tok_json, open(os.path.join(merged, "tokenizer.json"), "w"), ensure_ascii=False)
        for stale in ("vocab.json", "merges.txt", "added_tokens.json"):
            if os.path.exists(os.path.join(merged, stale)):
                os.remove(os.path.join(merged, stale))
        cfg_path = os.path.join(merged, "tokenizer_config.json")
        cfg = json.load(open(cfg_path))
        cfg.update(tok_cfg)
        json.dump(cfg, open(cfg_path, "w"), ensure_ascii=False, indent=2)
        check_trimmed_tokenizer(tok, merged)
    del model
    log(name, "merged in", round(time.time() - t), "s")

    f16 = f"/tmp/{name}-f16.gguf"
    # --no-mtp: merging Clario's training drops Qwen's extra speed-up (MTP) layer, but the
    # config still declares it; without this flag the phone engine refuses the file
    # ("tensor blk.24.attn_norm.weight not found").
    convert_args = [merged, "--outtype", "f16", "--no-mtp", "--outfile", f16]
    if M.get("trim"):
        # The converter recognises Qwen's vocabulary by encoding a test sentence and
        # hashing the result; trimming changes that hash. The rules for splitting
        # text are unchanged, so it is told directly that this is still "qwen35".
        wrapper = "/tmp/convert_trimmed.py"
        open(wrapper, "w").write(WRAPPER_SOURCE)
        sh([sys.executable, wrapper] + convert_args)
    else:
        sh([sys.executable, "/tmp/llama.cpp/convert_hf_to_gguf.py"] + convert_args)
    for quant in M.get("quants", ["Q4_K_M"]):
      t = time.time()
      tag = f"{name}-{quant.lower()}"
      q4 = os.path.join(OUT, f"{tag}.gguf")
      sh([f"{BIN}/llama-quantize", f16, q4, quant], stdout=subprocess.DEVNULL)
      size_mb = round(os.path.getsize(q4) / 1e6)
      log(tag, "size:", size_mb, "MB")

      # Answer the held-back questions the way the phone does: llama.cpp's own
      # chat template (--jinja) and tool-call parser, same messages and settings.
      port = 8091
      server = subprocess.Popen([f"{BIN}/llama-server", "-m", q4, "--port", str(port), "-c", "4096", "-t", str(os.cpu_count()), "--jinja"],
                                stdout=open(f"/tmp/{tag}-server.log", "w", buffering=1), stderr=subprocess.STDOUT)
      ready = False
      for _ in range(180):
          if server.poll() is not None:
              break
          try:
              urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=2)
              ready = True
              break
          except Exception:
              time.sleep(2)
      if not ready:
          log(tag, "ENGINE COULD NOT LOAD THE FILE:\n" + open(f"/tmp/{tag}-server.log").read()[-4000:])
          metrics["models"][tag] = {"base": base, "quant": quant, "size_mb": size_mb, "loads": False}
          continue

      SETTINGS = {"tools": TOOLS, "chat_template_kwargs": {"enable_thinking": False}, "max_tokens": CFG["max_new_tokens"], "temperature": 0}

      def chat(messages):
          body = json.dumps({"messages": messages, **SETTINGS}).encode()
          req = urllib.request.Request(f"http://127.0.0.1:{port}/v1/chat/completions", data=body, headers={"Content-Type": "application/json"})
          try:
              r = json.loads(urllib.request.urlopen(req, timeout=900).read())
              return r["choices"][0]["message"], r.get("timings", {}), None
          except urllib.error.HTTPError as e:
              return None, {}, f"HTTP {e.code}: {e.read().decode()[:400]}"

      speeds, prefill, failures = [], [], 0
      with open(os.path.join(OUT, f"predictions_{tag}.jsonl"), "w") as f:
          for n, ex in enumerate(EVAL):
              msgs = ex["messages"]
              m1, t1, e1 = chat(msgs[:2])
              m2, t2, e2 = chat(msgs[: len(msgs) - 1]) if not e1 else (None, {}, None)
              if e1 or e2:
                  failures += 1
                  log(f"[{tag}] {ex['id']} FAILED:", e1 or e2)
                  continue
              for tm in (t1, t2):
                  if tm.get("predicted_per_second"):
                      speeds.append(tm["predicted_per_second"])
                  if tm.get("prompt_per_second"):
                      prefill.append(tm["prompt_per_second"])
              calls = []
              for c in m1.get("tool_calls") or []:
                  try:
                      calls.append({"name": c["function"]["name"], "arguments": json.loads(c["function"]["arguments"] or "{}")})
                  except Exception:
                      calls.append({"name": None, "arguments": {}, "raw": str(c)[:200]})  # garbled: counts as wrong
              if not calls:
                  calls = parse_calls(m1.get("content") or "")
              answer = strip_think(m2.get("content") or "")
              f.write(json.dumps({"id": ex["id"], "tool_calls": calls, "answer": answer}) + "\n")
              if n < 3:
                  log(f"[{tag}] Q:", msgs[1]["content"], "| calls:", json.dumps(calls), "| A:", answer)
      server.terminate()
      server.wait()
      med = lambda xs: sorted(xs)[len(xs) // 2] if xs else None
      metrics["models"][tag] = {"base": base, "quant": quant, "size_mb": size_mb, "loads": True, "failures": failures, "llama_cpp": LLAMA_REF, "cpu_tokens_per_s_median": med(speeds), "cpu_prompt_tokens_per_s_median": med(prefill), "seconds": round(time.time() - t)}
      log(tag, json.dumps(metrics["models"][tag]))
    os.remove(f16)

json.dump(metrics, open(os.path.join(OUT, "phone_metrics.json"), "w"), indent=2)
log("done in", round(time.time() - T0), "s")
