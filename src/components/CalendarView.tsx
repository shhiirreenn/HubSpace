import { ArrowRight, Bell, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type {
  ActiveTab,
  DepartmentConfig,
  ScopeId,
  TaskItem,
  YearlyChecklistItem,
  YearlyProject,
} from '../types';
import {
  formatDayMonth,
  formatIntensityLabel,
  formatShortDate,
  formatTime12h,
  getDeptName,
  getIntensityTextClass,
  subtractDaysISO,
  todayISO,
} from '../utils/workspace';

interface CalendarViewProps {
  departments: [DepartmentConfig, DepartmentConfig];
  tasks: TaskItem[];
  yearlyProjects: YearlyProject[];
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => void;
  onUpdateYearlyProject: (id: string, patch: Partial<YearlyProject>) => void;
  onNavigate: (tab: ActiveTab) => void;
}

interface YearlyStepDeadline {
  project: YearlyProject;
  step: YearlyChecklistItem;
  dueDate: string;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  departments,
  tasks,
  yearlyProjects,
  onUpdateTask,
  onUpdateYearlyProject,
  onNavigate,
}) => {
  const today = todayISO();
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(today);
  const [scopeFilter, setScopeFilter] = useState<'all' | ScopeId>('all');
  const [showCompleted, setShowCompleted] = useState(false);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const monthLabel = currentMonth.toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });

  const calendarDays = useMemo(() => {
    const firstDayWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string; dayNum: number; inMonth: boolean }> = [];

    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push({ dateStr: `pad-start-${i}`, dayNum: 0, inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(month + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      cells.push({ dateStr: `${year}-${mStr}-${dStr}`, dayNum: d, inMonth: true });
    }
    return cells;
  }, [year, month]);

  const filteredTasks = useMemo(
    () =>
      tasks.filter((t) => {
        if (!t.dueDate) return false;
        if (!showCompleted && t.status === 'done') return false;
        if (scopeFilter !== 'all' && t.departmentId !== scopeFilter) return false;
        return true;
      }),
    [tasks, scopeFilter, showCompleted]
  );

  const filteredYearlySteps = useMemo<YearlyStepDeadline[]>(() => {
    const list: YearlyStepDeadline[] = [];
    for (const project of yearlyProjects) {
      if (scopeFilter !== 'all' && project.departmentId !== scopeFilter) continue;
      for (const step of project.checklist) {
        if (!step.dueDate) continue;
        if (!showCompleted && step.done) continue;
        list.push({ project, step, dueDate: step.dueDate });
      }
    }
    return list;
  }, [yearlyProjects, scopeFilter, showCompleted]);

  const dayTasks = useMemo(
    () =>
      filteredTasks
        .filter((t) => t.dueDate === selectedDate)
        .sort((a, b) => (a.dueTime || '23:59').localeCompare(b.dueTime || '23:59')),
    [filteredTasks, selectedDate]
  );

  const dayYearlySteps = useMemo(
    () => filteredYearlySteps.filter((entry) => entry.dueDate === selectedDate),
    [filteredYearlySteps, selectedDate]
  );

  const upcomingDeadlines = useMemo(() => {
    const items: Array<{
      key: string;
      date: string;
      timeSort: string;
      timeLabel: string;
      title: string;
      subtitle: string;
      source: 'task' | 'yearly';
    }> = [];

    for (const t of filteredTasks) {
      if (t.dueDate >= today && t.status !== 'done') {
        const formattedTime = t.dueTime ? formatTime12h(t.dueTime) : '';
        items.push({
          key: `t-${t.id}`,
          date: t.dueDate,
          timeSort: t.dueTime || '23:59',
          timeLabel: formattedTime,
          title: t.title,
          subtitle: `Individual Task · ${getDeptName(departments, t.departmentId)}`,
          source: 'task',
        });
      }
    }
    for (const entry of filteredYearlySteps) {
      if (entry.dueDate >= today && !entry.step.done) {
        items.push({
          key: `y-${entry.project.id}-${entry.step.id}`,
          date: entry.dueDate,
          timeSort: '23:59',
          timeLabel: '',
          title: entry.step.text,
          subtitle: `Yearly · ${entry.project.title}`,
          source: 'yearly',
        });
      }
    }

    return items
      .sort((a, b) => {
        const dateCmp = a.date.localeCompare(b.date);
        return dateCmp !== 0 ? dateCmp : a.timeSort.localeCompare(b.timeSort);
      })
      .slice(0, 5);
  }, [filteredTasks, filteredYearlySteps, today, departments]);

  const jumpToDate = (isoDate: string) => {
    setSelectedDate(isoDate);
    const parsed = new Date(`${isoDate}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      setCurrentMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    }
  };

  const toggleYearlyStepDone = (project: YearlyProject, stepId: string) => {
    onUpdateYearlyProject(project.id, {
      checklist: project.checklist.map((c) =>
        c.id === stepId ? { ...c, done: !c.done } : c
      ),
    });
  };

  return (
    <div className="space-y-5">
      {/* Filter & Legend Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Filter calendar by department"
            className="flex w-full sm:w-fit flex-nowrap items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          >
            {(
              [
                ['all', 'All', 'All', 'All departments & school-wide'],
                ['dept-a', departments[0].code, departments[0].code, departments[0].name],
                ['dept-b', departments[1].code, departments[1].code, departments[1].name],
                ['shared', 'General/Both', 'General / Both', 'General School / Both Departments'],
              ] as const
            ).map(([key, mobileLabel, desktopLabel, titleText]) => (
              <button
                key={key}
                type="button"
                title={titleText}
                onClick={() => setScopeFilter(key)}
                className={`flex-1 sm:flex-none rounded-md px-2 sm:px-3 py-1.5 text-center text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                  scopeFilter === key
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <span className="sm:hidden">{mobileLabel}</span>
                <span className="hidden sm:inline">{desktopLabel}</span>
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showCompleted}
              onChange={(e) => setShowCompleted(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-teal-600"
            />
            <span>Show completed</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium text-amber-700 dark:text-amber-300">Individual Tasks</span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-indigo-700 dark:text-indigo-300">
            Yearly Tasks
          </span>
        </div>
      </div>

      {/* Month Grid + Selected Day Deadlines */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Month Grid */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {monthLabel}
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}
                aria-label="Previous month"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                  setSelectedDate(today);
                }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}
                aria-label="Next month"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-1.5">
                {d}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1">
            {calendarDays.map((cell) => {
              if (!cell.inMonth) {
                return <div key={cell.dateStr} className="min-h-[68px] sm:min-h-[82px]" />;
              }
              const cellTasks = filteredTasks.filter((t) => t.dueDate === cell.dateStr);
              const cellYearly = filteredYearlySteps.filter((y) => y.dueDate === cell.dateStr);
              const hasOverdue =
                cell.dateStr < today &&
                (cellTasks.some((t) => t.status !== 'done') ||
                  cellYearly.some((y) => !y.step.done));
              const isSelected = cell.dateStr === selectedDate;
              const isToday = cell.dateStr === today;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  className={`flex min-h-[68px] sm:min-h-[82px] flex-col items-start justify-between rounded-lg border p-1.5 text-left transition-colors ${
                    isSelected
                      ? 'border-teal-600 bg-teal-50/70 dark:border-teal-400 dark:bg-teal-950/40'
                      : hasOverdue
                      ? 'border-rose-200 bg-rose-50/40 hover:bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/20 dark:hover:bg-rose-950/35'
                      : 'border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      isToday
                        ? 'text-teal-700 dark:text-teal-300'
                        : hasOverdue
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {(cellTasks.length > 0 || cellYearly.length > 0) && (
                    <div className="w-full space-y-0.5 text-[10px] leading-tight">
                      {cellTasks.length > 0 && (
                        <div className="truncate font-medium text-amber-700 dark:text-amber-300">
                          <span className="sm:hidden">{cellTasks.length}t</span>
                          <span className="hidden sm:inline">
                            {cellTasks.length} {cellTasks.length === 1 ? 'task' : 'tasks'}
                          </span>
                          {cellTasks.length === 1 &&
                            cellTasks[0].dueTime &&
                            formatTime12h(cellTasks[0].dueTime) && (
                              <span className="hidden xl:inline font-mono font-normal">
                                {' · '}
                                {formatTime12h(cellTasks[0].dueTime)}
                              </span>
                            )}
                        </div>
                      )}
                      {cellYearly.length > 0 && (
                        <div className="truncate font-medium text-indigo-700 dark:text-indigo-300">
                          <span className="sm:hidden">{cellYearly.length}y</span>
                          <span className="hidden sm:inline">{cellYearly.length} yearly</span>
                        </div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Deadlines Panel */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="shrink-0">
              <h3 className="text-base font-semibold whitespace-nowrap text-slate-900 dark:text-slate-100">
                {formatShortDate(selectedDate)}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-GB', {
                  weekday: 'long',
                })}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300 whitespace-nowrap"
              >
                <span>Individual Tasks</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('yearly')}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300 whitespace-nowrap"
              >
                <span>Yearly Tasks</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-5">
            {/* Individual Tasks Due on Selected Date */}
            <div>
              <h4 className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                Individual Tasks Deadlines ({dayTasks.length})
              </h4>
              {dayTasks.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  No Individual Tasks due on this date.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                  {dayTasks.map((t) => {
                    const isDone = t.status === 'done';
                    const isOverdue = !isDone && t.dueDate < today;
                    return (
                      <li key={t.id} className="flex items-start gap-2.5 py-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateTask(t.id, { status: isDone ? 'todo' : 'done' })
                          }
                          aria-label={isDone ? `Mark "${t.title}" open` : `Mark "${t.title}" done`}
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            isDone
                              ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-500'
                              : 'border-slate-300 text-transparent hover:border-teal-600 dark:border-slate-600'
                          }`}
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm font-medium ${
                              isDone
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {t.title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono font-medium text-teal-700 dark:text-teal-400">
                              {getDeptName(departments, t.departmentId)}
                            </span>
                            {t.dueTime && formatTime12h(t.dueTime) && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-200">
                                  {formatTime12h(t.dueTime)}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className={getIntensityTextClass(t.intensity)}>
                              {formatIntensityLabel(t.intensity)}
                            </span>
                            {isOverdue && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-rose-600 dark:text-rose-400">
                                  Overdue
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Yearly Tasks Deadlines on Selected Date */}
            <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
              <h4 className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                Yearly Tasks Deadlines ({dayYearlySteps.length})
              </h4>
              {dayYearlySteps.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  No Yearly Tasks due dates on this date.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                  {dayYearlySteps.map(({ project, step }) => {
                    const isOverdue = !step.done && Boolean(step.dueDate && step.dueDate < today);
                    return (
                      <li
                        key={`${project.id}-${step.id}`}
                        className="flex items-start gap-2.5 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => toggleYearlyStepDone(project, step.id)}
                          aria-label={
                            step.done ? `Mark "${step.text}" open` : `Mark "${step.text}" done`
                          }
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            step.done
                              ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-500'
                              : 'border-slate-300 text-transparent hover:border-teal-600 dark:border-slate-600'
                          }`}
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm font-medium ${
                              step.done
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {step.text}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono font-medium text-teal-700 dark:text-teal-400">
                              {getDeptName(departments, project.departmentId)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">
                              {project.title} (AY {project.academicYear})
                            </span>
                            {step.emailReminderEnabled && !step.reminderSent && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-0.5 text-teal-700 dark:text-teal-400">
                                  <Bell className="h-2.5 w-2.5" />
                                  <span>
                                    {step.dueDate
                                      ? `Alert ${formatDayMonth(subtractDaysISO(step.dueDate, 3))} · 7am`
                                      : 'Alert · 7am'}
                                  </span>
                                </span>
                              </>
                            )}
                            {isOverdue && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-rose-600 dark:text-rose-400">
                                  Overdue
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Quick Upcoming Deadlines Jumper */}
            {upcomingDeadlines.length > 0 && (
              <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Next Upcoming Deadlines
                </h4>
                <ul className="mt-2 space-y-1.5">
                  {upcomingDeadlines.map((item) => (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => jumpToDate(item.date)}
                        className="flex w-full items-start justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                            {item.title}
                          </div>
                          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {item.subtitle}
                          </div>
                        </div>
                        <div className="shrink-0 text-right font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                          <div>{formatShortDate(item.date)}</div>
                          {item.timeLabel && (
                            <div className="text-slate-400 dark:text-slate-500">
                              {item.timeLabel}
                            </div>
                          )}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
