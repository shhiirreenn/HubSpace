import { Pause, Play, RotateCcw, Timer } from 'lucide-react';
import React from 'react';
import type { PomodoroController } from '../hooks/usePomodoroTimer';
import type { DepartmentConfig, PomodoroSettings, TaskItem } from '../types';

interface PomodoroWidgetProps {
  pomodoro: PomodoroSettings;
  timer: PomodoroController;
  tasks: TaskItem[];
  departments: [DepartmentConfig, DepartmentConfig];
  onUpdateSettings: (patch: Partial<PomodoroSettings>) => void;
  compact?: boolean;
}

export const PomodoroWidget: React.FC<PomodoroWidgetProps> = ({
  pomodoro,
  timer,
  tasks,
  departments,
  onUpdateSettings,
  compact = false,
}) => {
  const {
    phase,
    running,
    secondsLeft,
    totalSeconds,
    linkedTaskId,
    setLinkedTaskId,
    toggleRunning,
    switchPhase,
    resetTimer,
  } = timer;

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const openTasks = tasks.filter((t) => t.status !== 'done');
  const progressPct =
    totalSeconds > 0 ? Math.round(((totalSeconds - secondsLeft) / totalSeconds) * 100) : 0;

  if (compact) {
    return (
      <div className="flex items-center gap-1.5 sm:gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1 sm:px-2.5 sm:py-1.5 dark:border-slate-800 dark:bg-slate-900">
        <Timer className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-teal-600 dark:text-teal-400 shrink-0" />
        <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
          {mm}:{ss}
        </span>
        <button
          type="button"
          onClick={toggleRunning}
          aria-label={running ? 'Pause Pomodoro timer' : 'Start Pomodoro timer'}
          className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-md bg-slate-900 text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
        >
          {running ? (
            <Pause className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
          ) : (
            <Play className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
          )}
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
            focus {pomodoro.sessionsCompletedToday === 1 ? 'block' : 'blocks'} completed today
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
            onClick={toggleRunning}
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
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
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
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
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
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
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
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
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
