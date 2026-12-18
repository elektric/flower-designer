import { useCallback, useRef, useState } from 'react';

export interface UseHistoryOptions {
  /** Maximum number of undo snapshots retained in `past`. Defaults to 40. */
  maxSnapshots?: number;
  /** Rapid-update coalescing window in milliseconds (e.g. for slider drags). Defaults to 350. */
  coalesceMs?: number;
}

export interface SetHistoryOptions {
  /** Whether rapid consecutive updates within `coalesceMs` merge into the current undo step. Defaults to true. */
  coalesce?: boolean;
}

interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

export interface UseHistoryResult<T> {
  state: T;
  setState: (next: T | ((prev: T) => T), options?: SetHistoryOptions) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

/**
 * Bounded undo/redo state hook with rapid-update coalescing for continuous controls like sliders.
 */
export function useHistory<T>(
  initialState: T | (() => T),
  options: UseHistoryOptions = {}
): UseHistoryResult<T> {
  const maxSnapshots = options.maxSnapshots ?? 40;
  const coalesceMs = options.coalesceMs ?? 350;

  const [history, setHistory] = useState<HistoryState<T>>(() => ({
    past: [],
    present: typeof initialState === 'function' ? (initialState as () => T)() : initialState,
    future: [],
  }));

  const lastUpdateTimeRef = useRef<number>(0);

  const setState = useCallback(
    (next: T | ((prev: T) => T), setOptions?: SetHistoryOptions) => {
      const shouldCoalesce = setOptions?.coalesce ?? true;
      const now = Date.now();
      const withinCoalesceWindow =
        shouldCoalesce &&
        lastUpdateTimeRef.current > 0 &&
        now - lastUpdateTimeRef.current <= coalesceMs;

      lastUpdateTimeRef.current = now;

      setHistory((prev) => {
        const nextPresent =
          typeof next === 'function' ? (next as (p: T) => T)(prev.present) : next;
        if (Object.is(nextPresent, prev.present)) {
          return prev;
        }

        if (withinCoalesceWindow) {
          return {
            past: prev.past,
            present: nextPresent,
            future: [],
          };
        }

        const nextPast =
          prev.past.length >= maxSnapshots
            ? [...prev.past.slice(prev.past.length - maxSnapshots + 1), prev.present]
            : [...prev.past, prev.present];

        return {
          past: nextPast,
          present: nextPresent,
          future: [],
        };
      });
    },
    [coalesceMs, maxSnapshots]
  );

  const undo = useCallback(() => {
    lastUpdateTimeRef.current = 0;
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      const nextPast = prev.past.slice(0, -1);
      const nextFuture = [prev.present, ...prev.future].slice(0, maxSnapshots);
      return {
        past: nextPast,
        present: previous,
        future: nextFuture,
      };
    });
  }, [maxSnapshots]);

  const redo = useCallback(() => {
    lastUpdateTimeRef.current = 0;
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const nextPresent = prev.future[0];
      const nextFuture = prev.future.slice(1);
      const nextPast =
        prev.past.length >= maxSnapshots
          ? [...prev.past.slice(prev.past.length - maxSnapshots + 1), prev.present]
          : [...prev.past, prev.present];
      return {
        past: nextPast,
        present: nextPresent,
        future: nextFuture,
      };
    });
  }, [maxSnapshots]);

  return {
    state: history.present,
    setState,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
