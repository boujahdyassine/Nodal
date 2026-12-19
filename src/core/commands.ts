import { cloneMap } from './graph';
import type { MindMap } from './types';

export interface CommandHistory {
  past: MindMap[];
  future: MindMap[];
  maxEntries: number;
}

export function createHistory(maxEntries = 100): CommandHistory {
  return { past: [], future: [], maxEntries };
}

/**
 * Push a snapshot before mutating `current` so undo restores it cleanly.
 */
export function recordSnapshot(history: CommandHistory, snapshot: MindMap): CommandHistory {
  const past = [...history.past, cloneMap(snapshot)];
  if (past.length > history.maxEntries) {
    past.shift();
  }
  return {
    ...history,
    past,
    future: [],
  };
}

export function canUndo(history: CommandHistory): boolean {
  return history.past.length > 0;
}

export function canRedo(history: CommandHistory): boolean {
  return history.future.length > 0;
}

export function undo(
  history: CommandHistory,
  current: MindMap,
): { history: CommandHistory; map: MindMap } | null {
  if (history.past.length === 0) return null;
  const previous = history.past[history.past.length - 1];
  const past = history.past.slice(0, -1);
  const future = [cloneMap(current), ...history.future];
  return {
    history: { ...history, past, future },
    map: cloneMap(previous),
  };
}

export function redo(
  history: CommandHistory,
  current: MindMap,
): { history: CommandHistory; map: MindMap } | null {
  if (history.future.length === 0) return null;
  const next = history.future[0];
  const future = history.future.slice(1);
  const past = [...history.past, cloneMap(current)];
  return {
    history: { ...history, past, future },
    map: cloneMap(next),
  };
}
