import { Pause, Play, RotateCcw, Timer } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import type { DepartmentConfig, PomodoroSettings, TaskItem } from '../types';

type PomodoroPhase = 'focus' | 'shortBreak' | 'longBreak';

interface PomodoroWidgetProps {
  pomodoro: PomodoroSettings;
  tasks: TaskItem[];
  departments: [DepartmentConfig, DepartmentConfig];
  onCompleteSession: () => void;
  onUpdateSettings: (patch: Partial<PomodoroSettings>) => void;
  compact?: boolean;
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

export const PomodoroWidget: React.FC<PomodoroWidgetProps> = ({
  pomodoro,
  tasks,
  departments,
  onCompleteSession,
  onUpdateSettings,
  compact = false,
}) => {
  const [phase, setPhase] = useState<PomodoroPhase>('focus');
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(pomodoro.focusMinutes * 60);
  const [linkedTaskId, setLinkedTaskId] = useState<string>('');
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const phaseDurationSeconds = (p: PomodoroPhase): number => {
    if (p === 'focus') return pomodoro.focusMinutes * 60;
    if (p === 'shortBreak') return pomodoro.shortBreakMinutes * 60;
    return pomodoro.longBreakMinutes * 60;
  };

  useEffect(() => {
    if (!running) {
      setSecondsLeft(phaseDurationSeconds(phase));
    }
  }, [pomodoro.focusMinutes, pomodoro.shortBreakMinutes, pomodoro.longBreakMinutes, phase]);

  useEffect(() => {
    if (!running) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }

    intervalRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playGentleChime();
          if (phase === 'focus') {
            onCompleteSession();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running, phase, onCompleteSession]);

  const switchPhase = (nextPhase: PomodoroPhase) => {
    setRunning(false);
    setPhase(nextPhase);
    setSecondsLeft(phaseDurationSeconds(nextPhase));
  };

  const resetTimer = () => {
    setRunning(false);
    setSecondsLeft(phaseDurationSeconds(phase));
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const openTasks = tasks.filter((t) => t.status !== 'done');
  const totalSec = phaseDurationSeconds(phase);
  const progressPct = totalSec > 0 ? Math.round(((totalSec - secondsLeft) / totalSec) * 100) : 0;

  if (compact) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
        <Timer className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
        <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
          {mm}:{ss}
        </span>
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          aria-label={running ? 'Pause Pomodoro timer' : 'Start Pomodoro timer'}
          className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
        >
          {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Pomodoro Focus Timer"
      className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Focus Timer
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
              {pomodoro.sessionsCompletedToday}
            </span>{' '}
            focus blocks completed today
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          {(
            [
              ['focus', 'Focus'],
              ['shortBreak', 'Short Break'],
              ['longBreak', 'Long Break'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => switchPhase(key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                phase === key
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-[112px] flex-1">
          <div className="font-mono text-4xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
            {mm}:{ss}
          </div>
          <div className="mt-2 h-1.5 w-full max-w-[12rem] overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full bg-teal-600 transition-all duration-300 dark:bg-teal-400"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex max-w-full flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            {running ? (
              <>
                <Pause className="h-4 w-4" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Start Focus
              </>
            )}
          </button>
          <button
            type="button"
            onClick={resetTimer}
            aria-label="Reset Pomodoro timer"
            className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 dark:border-slate-800">
        <div>
          <label
            htmlFor="pomodoro-task-select"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            Working on task
          </label>
          <select
            id="pomodoro-task-select"
            value={linkedTaskId}
            onChange={(e) => setLinkedTaskId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="">General department work</option>
            {openTasks.map((t) => {
              const deptCode =
                t.departmentId === 'shared'
                  ? 'ALL'
                  : departments.find((d) => d.id === t.departmentId)?.code || '';
              return (
                <option key={t.id} value={t.id}>
                  [{deptCode}] {t.title}
                </option>
              );
            })}
          </select>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label
              htmlFor="pomo-focus-min"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Focus (m)
            </label>
            <input
              id="pomo-focus-min"
              type="number"
              min={5}
              max={90}
              value={pomodoro.focusMinutes}
              onChange={(e) =>
                onUpdateSettings({
                  focusMinutes: Math.max(5, Math.min(90, Number(e.target.value) || 25)),
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label
              htmlFor="pomo-short-min"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Short (m)
            </label>
            <input
              id="pomo-short-min"
              type="number"
              min={1}
              max={30}
              value={pomodoro.shortBreakMinutes}
              onChange={(e) =>
                onUpdateSettings({
                  shortBreakMinutes: Math.max(1, Math.min(30, Number(e.target.value) || 5)),
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label
              htmlFor="pomo-long-min"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Long (m)
            </label>
            <input
              id="pomo-long-min"
              type="number"
              min={5}
              max={45}
              value={pomodoro.longBreakMinutes}
              onChange={(e) =>
                onUpdateSettings({
                  longBreakMinutes: Math.max(5, Math.min(45, Number(e.target.value) || 15)),
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
      </div>
    </section>
  );
};
