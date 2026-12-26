import { useCallback, useEffect, useRef, useState } from 'react';
import type { PomodoroSettings } from '../types';

export type PomodoroPhase = 'focus' | 'shortBreak' | 'longBreak';

export interface PomodoroController {
  phase: PomodoroPhase;
  running: boolean;
  secondsLeft: number;
  totalSeconds: number;
  linkedTaskId: string;
  setLinkedTaskId: (id: string) => void;
  toggleRunning: () => void;
  switchPhase: (nextPhase: PomodoroPhase) => void;
  resetTimer: () => void;
}

const RUNTIME_STORAGE_KEY = 'hubspace_pomodoro_runtime_v1';

interface StoredPomodoroRuntime {
  phase: PomodoroPhase;
  running: boolean;
  secondsLeft: number;
  endTimeMs: number | null;
  linkedTaskId: string;
}

function playGentleChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.85);
  } catch {
    // Audio playback blocked or unavailable
  }
}

function getDurationSeconds(pomodoro: PomodoroSettings, phase: PomodoroPhase): number {
  if (phase === 'focus') return pomodoro.focusMinutes * 60;
  if (phase === 'shortBreak') return pomodoro.shortBreakMinutes * 60;
  return pomodoro.longBreakMinutes * 60;
}

function loadRuntime(pomodoro: PomodoroSettings): StoredPomodoroRuntime {
  const fallback: StoredPomodoroRuntime = {
    phase: 'focus',
    running: false,
    secondsLeft: getDurationSeconds(pomodoro, 'focus'),
    endTimeMs: null,
    linkedTaskId: '',
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(RUNTIME_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredPomodoroRuntime>;
    const phase: PomodoroPhase =
      parsed.phase === 'shortBreak' || parsed.phase === 'longBreak' ? parsed.phase : 'focus';
    const linkedTaskId = typeof parsed.linkedTaskId === 'string' ? parsed.linkedTaskId : '';
    if (parsed.running && typeof parsed.endTimeMs === 'number') {
      const remaining = Math.max(0, Math.ceil((parsed.endTimeMs - Date.now()) / 1000));
      if (remaining > 0) {
        return {
          phase,
          running: true,
          secondsLeft: remaining,
          endTimeMs: parsed.endTimeMs,
          linkedTaskId,
        };
      }
      return {
        phase,
        running: false,
        secondsLeft: getDurationSeconds(pomodoro, phase),
        endTimeMs: null,
        linkedTaskId,
      };
    }
    const maxSec = getDurationSeconds(pomodoro, phase);
    const savedSec =
      typeof parsed.secondsLeft === 'number' && parsed.secondsLeft >= 0 && parsed.secondsLeft <= maxSec
        ? parsed.secondsLeft
        : maxSec;
    return {
      phase,
      running: false,
      secondsLeft: savedSec,
      endTimeMs: null,
      linkedTaskId,
    };
  } catch {
    return fallback;
  }
}

export function usePomodoroTimer(
  pomodoro: PomodoroSettings,
  onCompleteSession: () => void
): PomodoroController {
  const [runtime, setRuntime] = useState<StoredPomodoroRuntime>(() => loadRuntime(pomodoro));
  const onCompleteRef = useRef(onCompleteSession);
  onCompleteRef.current = onCompleteSession;

  const prevDurationsRef = useRef({
    focus: pomodoro.focusMinutes,
    shortBreak: pomodoro.shortBreakMinutes,
    longBreak: pomodoro.longBreakMinutes,
  });

  // Update secondsLeft if user edits the duration for the current phase while paused
  useEffect(() => {
    const prev = prevDurationsRef.current;
    const changed =
      prev.focus !== pomodoro.focusMinutes ||
      prev.shortBreak !== pomodoro.shortBreakMinutes ||
      prev.longBreak !== pomodoro.longBreakMinutes;
    prevDurationsRef.current = {
      focus: pomodoro.focusMinutes,
      shortBreak: pomodoro.shortBreakMinutes,
      longBreak: pomodoro.longBreakMinutes,
    };
    if (!changed) return;

    setRuntime((curr) => {
      if (curr.running) return curr;
      return {
        ...curr,
        secondsLeft: getDurationSeconds(pomodoro, curr.phase),
        endTimeMs: null,
      };
    });
  }, [pomodoro.focusMinutes, pomodoro.shortBreakMinutes, pomodoro.longBreakMinutes]);

  // Persist runtime state so reloading or switching views keeps the exact countdown
  useEffect(() => {
    try {
      window.localStorage.setItem(RUNTIME_STORAGE_KEY, JSON.stringify(runtime));
    } catch {
      // Ignore storage errors
    }
  }, [runtime]);

  // Tick accurately using wall-clock endTimeMs (survives background tab throttling)
  useEffect(() => {
    if (!runtime.running || !runtime.endTimeMs) return;

    const tick = () => {
      setRuntime((curr) => {
        if (!curr.running || !curr.endTimeMs) return curr;
        const remaining = Math.max(0, Math.ceil((curr.endTimeMs - Date.now()) / 1000));
        if (remaining <= 0) {
          playGentleChime();
          if (curr.phase === 'focus') {
            onCompleteRef.current();
          }
          return {
            ...curr,
            running: false,
            secondsLeft: 0,
            endTimeMs: null,
          };
        }
        if (remaining === curr.secondsLeft) return curr;
        return {
          ...curr,
          secondsLeft: remaining,
        };
      });
    };

    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [runtime.running, runtime.endTimeMs]);

  const toggleRunning = useCallback(() => {
    setRuntime((curr) => {
      if (curr.running) {
        const remaining = curr.endTimeMs
          ? Math.max(0, Math.ceil((curr.endTimeMs - Date.now()) / 1000))
          : curr.secondsLeft;
        return {
          ...curr,
          running: false,
          secondsLeft: remaining,
          endTimeMs: null,
        };
      }
      const startFrom =
        curr.secondsLeft > 0 ? curr.secondsLeft : getDurationSeconds(pomodoro, curr.phase);
      return {
        ...curr,
        running: true,
        secondsLeft: startFrom,
        endTimeMs: Date.now() + startFrom * 1000,
      };
    });
  }, [pomodoro]);

  const switchPhase = useCallback(
    (nextPhase: PomodoroPhase) => {
      setRuntime((curr) => ({
        ...curr,
        phase: nextPhase,
        running: false,
        secondsLeft: getDurationSeconds(pomodoro, nextPhase),
        endTimeMs: null,
      }));
    },
    [pomodoro]
  );

  const resetTimer = useCallback(() => {
    setRuntime((curr) => ({
      ...curr,
      running: false,
      secondsLeft: getDurationSeconds(pomodoro, curr.phase),
      endTimeMs: null,
    }));
  }, [pomodoro]);

  const setLinkedTaskId = useCallback((id: string) => {
    setRuntime((curr) => ({ ...curr, linkedTaskId: id }));
  }, []);

  return {
    phase: runtime.phase,
    running: runtime.running,
    secondsLeft: runtime.secondsLeft,
    totalSeconds: getDurationSeconds(pomodoro, runtime.phase),
    linkedTaskId: runtime.linkedTaskId,
    setLinkedTaskId,
    toggleRunning,
    switchPhase,
    resetTimer,
  };
}
