import { useEffect, useState } from 'react';
import { messageFor } from '@/lib/errors';
import { downloadModel, modelInstalled, removeOldModels, type DownloadProgress, type ModelDownload } from './engine';

// One AI download for the whole app, so it keeps going while the person uses
// other tabs and the Ask Clario screen picks it up again when they come back.
type State = { status: 'idle' | 'downloading' | 'installed'; progress: DownloadProgress | null; error: string | null };

let state: State = { status: 'idle', progress: null, error: null };
let started = false;
let current: ModelDownload | null = null;
const listeners = new Set<(s: State) => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const l of listeners) l(state);
}

// First use: check what's on the phone and clear AI files from older versions.
function init() {
  if (started) return;
  started = true;
  try {
    removeOldModels();
    state = { ...state, status: modelInstalled() ? 'installed' : 'idle' };
  } catch (e) {
    // No phone storage here (e.g. the web preview): treat the AI as not downloaded.
    console.warn('[assistant] could not check the AI file', e);
  }
}

export function startModelDownload() {
  init();
  if (current || state.status === 'installed') return;
  set({ status: 'downloading', progress: null, error: null });
  try {
    current = downloadModel((progress) => set({ progress }));
  } catch (e) {
    set({ status: 'idle', error: messageFor(e) });
    return;
  }
  current.done.then(
    () => {
      current = null;
      set({ status: 'installed', progress: null });
    },
    (e) => {
      current = null;
      set({ status: 'idle', progress: null, error: messageFor(e, 'The download stopped. Tap Download to try again.') });
    },
  );
}

export function cancelModelDownload() {
  current?.cancel();
  current = null;
  set({ status: 'idle', progress: null, error: null });
}

// After the AI file is added or removed some other way (test file picker, Remove).
export function refreshModelState() {
  if (!current) set({ status: modelInstalled() ? 'installed' : 'idle', progress: null });
}

export function useModelDownload(): State {
  init();
  const [s, setS] = useState(state);
  useEffect(() => {
    listeners.add(setS);
    setS(state);
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}
