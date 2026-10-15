// What Clario's model is told before each question, and how its replies are
// read. The training kit (ai/generator/build-dataset.mjs) imports this same
// file, so the phone sends exactly the instructions the model was trained on.

export const DEFAULT_SYSTEM_PROMPT =
  'You are Clario, the assistant inside a business app. Answer only from tool results. ' +
  'Copy figures exactly as tools give them; never calculate or guess figures. ' +
  'If a tool says not_allowed, say the person’s role can’t see that, without hinting at the figure.';

export type AskerRole = 'owner' | 'staff';

// today: the person's calendar day (YYYY-MM-DD); currency: e.g. NGN.
export function systemMessage(base: string, today: string, currency: string, role: AskerRole): string {
  return `${base}\nToday is ${today}. Currency: ${currency}. The person asking is the ${role}.`;
}

export type ParsedCall = { name: string | null; arguments: Record<string, unknown> };

const TOOL_BLOCK = /<tool_call>([\s\S]*?)<\/tool_call>/g;

function parseValue(v: string): unknown {
  const s = v.trim();
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}

// Tool calls written by the model, in either of Qwen's formats:
//   <tool_call><function=get_summary><parameter=period>today</parameter></function></tool_call>
//   <tool_call>{"name": "get_summary", "arguments": {"period": "today"}}</tool_call>
export function parseToolCalls(text: string): ParsedCall[] {
  const calls: ParsedCall[] = [];
  for (const m of text.matchAll(TOOL_BLOCK)) {
    const block = m[1].trim();
    const fn = /<function=([\w.-]+)>([\s\S]*?)(?:<\/function>|$)/.exec(block);
    if (fn) {
      const args: Record<string, unknown> = {};
      for (const p of fn[2].matchAll(/<parameter=([\w.-]+)>([\s\S]*?)<\/parameter>/g)) args[p[1]] = parseValue(p[2]);
      calls.push({ name: fn[1], arguments: args });
      continue;
    }
    try {
      const j = JSON.parse(block) as { name?: string; arguments?: unknown };
      const a = typeof j.arguments === 'string' ? JSON.parse(j.arguments) : j.arguments;
      calls.push({ name: j.name ?? null, arguments: (a as Record<string, unknown>) ?? {} });
    } catch {
      calls.push({ name: null, arguments: {} });
    }
  }
  return calls;
}

// The answer as the person should see it: no thinking block, no end markers.
export function cleanAnswer(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/<tool_call>[\s\S]*?<\/tool_call>/g, '')
    .replace(/<\|im_end\|>|<\|endoftext\|>/g, '')
    .trim();
}
