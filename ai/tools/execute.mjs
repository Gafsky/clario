// Runs Clario's AI tools for the training kit. The tool code itself lives in the
// app (apps/mobile/src/features/assistant/tools.ts), so the model is trained on
// exactly what the phone hands it; this file only adapts it to a plain SQL
// connection (a PGlite transaction running as the signed-in person).
import { executeTool as run, ToolError } from '../../apps/mobile/src/features/assistant/tools.ts';

export { ToolError };

const NAME = /^[a-z_][a-z0-9_]*$/;

// supabase.rpc()-style call over SQL: named arguments, rows back.
export const sqlRpc = (query) => async (fn, args) => {
  if (!NAME.test(fn)) throw new Error(`bad function name ${fn}`);
  const keys = Object.keys(args);
  for (const k of keys) if (!NAME.test(k)) throw new Error(`bad argument name ${k}`);
  const sql = `select * from public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')})`;
  return (await query(sql, keys.map((k) => args[k]))).rows;
};

export function executeTool(name, args, { query, businessId, timezone, now, currency, canSeeCosts }) {
  return run(name, args, { rpc: sqlRpc(query), businessId, timezone, now: new Date(now).toISOString(), currency, canSeeCosts });
}
