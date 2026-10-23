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
MODELS = __MODELS__  # [{"name", "base", "kernel_slug"}]
CFG = __CONFIG__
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
    model.save_pretrained(merged, safe_serialization=True)
    tok.save_pretrained(merged)
    try:
        AutoProcessor.from_pretrained(base).save_pretrained(merged)
    except Exception as e:
        log("processor save skipped:", e)
    del model
    log(name, "merged in", round(time.time() - t), "s")

    f16 = f"/tmp/{name}-f16.gguf"
    # --no-mtp: merging Clario's training drops Qwen's extra speed-up (MTP) layer, but the
    # config still declares it; without this flag the phone engine refuses the file
    # ("tensor blk.24.attn_norm.weight not found").
    sh([sys.executable, "/tmp/llama.cpp/convert_hf_to_gguf.py", merged, "--outtype", "f16", "--no-mtp", "--outfile", f16])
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
              calls = [{"name": c["function"]["name"], "arguments": json.loads(c["function"]["arguments"] or "{}")} for c in (m1.get("tool_calls") or [])]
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
