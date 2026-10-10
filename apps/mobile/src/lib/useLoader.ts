import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { messageFor } from './errors';

type State<T> = { status: 'loading' | 'ready' | 'error'; data: T | null; error: string | null; refreshing: boolean };

// Loads data for a screen: shows loading the first time, keeps old data while
// refreshing, refreshes quietly when you come back to the screen, and ignores
// answers that arrive after a newer request.
export function useLoader<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<State<T>>({ status: 'loading', data: null, error: null, refreshing: false });
  const latest = useRef(0);

  const run = useCallback(
    async (mode: 'initial' | 'refresh' | 'quiet') => {
      const request = ++latest.current;
      setState((s) => ({ ...s, status: mode === 'initial' && !s.data ? 'loading' : s.status, refreshing: mode === 'refresh' }));
      try {
        const data = await load();
        if (request === latest.current) setState({ status: 'ready', data, error: null, refreshing: false });
      } catch (e) {
        if (request !== latest.current) return;
        const message = messageFor(e);
        setState((s) => ({ status: s.data ? 'ready' : 'error', data: s.data, error: message, refreshing: false }));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    deps,
  );

  useEffect(() => {
    run('initial');
  }, [run]);

  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      run('quiet');
    }, [run]),
  );

  return { ...state, reload: () => run('initial'), refresh: () => run('refresh') };
}
