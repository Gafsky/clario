# Clario assistant - reproduce the phone's chat path on Kaggle (CPU only).
#
# The app (llama.rn) formats each question with the model's own chat template
# and reads tool calls with llama.cpp's chat parser. This job runs the same
# llama.cpp release that llama.rn bundles, through llama-server's
# /v1/chat/completions with the same messages, tools and settings, to find
# anything that breaks before it reaches a phone. Outputs in /kaggle/working:
#   predictions_chat.jsonl (scorer format), chat_errors.jsonl, chat_log.txt
import base64, glob, gzip, json, os, subprocess, sys, time, urllib.error, urllib.request

OUT = "/kaggle/working"
LOG = open(os.path.join(OUT, "chat_log.txt"), "w")


def log(*a):
    msg = " ".join(str(x) for x in a)
    print(msg, flush=True)
    LOG.write(msg + "\n")
    LOG.flush()


def sh(cmd):
    log("$", cmd)
    subprocess.run(cmd, shell=True, check=True)


LLAMA_REF = __LLAMA_REF__
CFG = __CONFIG__
DATA = json.loads(gzip.decompress(base64.b64decode("__DATA__")).decode("utf-8"))
TOOLS = DATA["tools"]
EVAL = DATA["eval"][: CFG["eval_n"]]

gguf = (glob.glob(f"/kaggle/input/**/*{CFG['model_suffix']}", recursive=True) or [None])[0]
log("model:", gguf)
sh(f"git clone --depth 1 --branch {LLAMA_REF} https://github.com/ggml-org/llama.cpp /tmp/llama.cpp")
sh("cmake -S /tmp/llama.cpp -B /tmp/llama.cpp/build -DGGML_CUDA=OFF -DLLAMA_CURL=OFF -DCMAKE_BUILD_TYPE=Release > /dev/null")
sh(f"cmake --build /tmp/llama.cpp/build --target llama-server -j {os.cpu_count()} > /dev/null")

PORT = 8092
server = subprocess.Popen(
    ["/tmp/llama.cpp/build/bin/llama-server", "-m", gguf, "--port", str(PORT), "-c", "4096", "-t", str(os.cpu_count()), "--jinja"],
    stdout=open("/tmp/server.log", "w", buffering=1), stderr=subprocess.STDOUT,
)
ready = False
for _ in range(180):
    if server.poll() is not None:
        break
    try:
        urllib.request.urlopen(f"http://127.0.0.1:{PORT}/health", timeout=2)
        ready = True
        break
    except Exception:
        time.sleep(2)
# If the engine can't even start, its own messages are the finding: stop here.
if not ready:
    log("SERVER DID NOT START (exit code", server.poll(), ")")
    log(open("/tmp/server.log").read()[-6000:])
    sys.exit(0)
log("server ready")


def post(path, body):
    req = urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    try:
        return json.loads(urllib.request.urlopen(req, timeout=900).read()), None
    except urllib.error.HTTPError as e:
        return None, f"HTTP {e.code}: {e.read().decode()[:500]}"
    except Exception as e:
        return None, repr(e)[:500]


SETTINGS = {"tools": TOOLS, "chat_template_kwargs": {"enable_thinking": False}, "max_tokens": 200, "temperature": 0}

# The prompt llama.cpp builds for the first question, to compare with training by eye.
first = EVAL[0]["messages"]
tpl, err = post("/apply-template", {"messages": first[:2], **SETTINGS})
log("apply-template error:" if err else "prompt (first 900 chars):", err or (tpl.get("prompt", "")[:900]))

errors = open(os.path.join(OUT, "chat_errors.jsonl"), "w")
with open(os.path.join(OUT, "predictions_chat.jsonl"), "w") as f:
    for n, ex in enumerate(EVAL):
        msgs = ex["messages"]
        r1, e1 = post("/v1/chat/completions", {"messages": msgs[:2], **SETTINGS})
        if e1:
            errors.write(json.dumps({"id": ex["id"], "step": "reading your question", "error": e1}) + "\n")
            log(f"[{n}] step 1 error:", e1)
            continue
        m1 = r1["choices"][0]["message"]
        calls = [{"name": c["function"]["name"], "arguments": json.loads(c["function"]["arguments"] or "{}")} for c in (m1.get("tool_calls") or [])]
        # Like the phone: answer from the real tool results the training example recorded.
        last = len(msgs) - 1
        r2, e2 = post("/v1/chat/completions", {"messages": msgs[:last], **SETTINGS})
        if e2:
            errors.write(json.dumps({"id": ex["id"], "step": "writing the answer", "error": e2}) + "\n")
            log(f"[{n}] step 2 error:", e2)
            continue
        answer = (r2["choices"][0]["message"].get("content") or "").strip()
        f.write(json.dumps({"id": ex["id"], "tool_calls": calls, "answer": answer, "raw_first": (m1.get("content") or "")[:200]}) + "\n")
        if n < 4:
            log(f"[{n}] Q:", msgs[1]["content"], "| calls:", json.dumps(calls), "| A:", answer)
errors.close()
server.terminate()
log("server log tail:\n" + open("/tmp/server.log").read()[-2500:])
log("done")
