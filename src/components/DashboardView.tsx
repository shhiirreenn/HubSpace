import {
  ArrowRight,
  CalendarDays,
  Check,
  Edit3,
  Mail,
  Pin,
  PinOff,
  Plus,
  Sparkles,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type {
  ActiveTab,
  DepartmentConfig,
  DepartmentId,
  PomodoroSettings,
  ScopeId,
  TaskItem,
  YearlyProject,
} from '../types';
import {
  computeSuggestedPriorities,
  computeTodayTopPriorities,
  formatShortDate,
  formatTime12h,
  getDeptName,
  getIntensityTextClass,
  subtractDaysISO,
  todayISO,
} from '../utils/workspace';
import { PomodoroWidget } from './PomodoroWidget';

const DISMISSED_PRIORITIES_STORAGE_KEY = 'meridian_dismissed_priorities_v1';

function readDismissedToday(today: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(DISMISSED_PRIORITIES_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { date?: string; ids?: unknown };
    if (parsed.date === today && Array.isArray(parsed.ids)) {
      return new Set(parsed.ids.filter((id): id is string => typeof id === 'string'));
    }
  } catch {
    // Ignore storage read errors
  }
  return new Set();
}

function writeDismissedToday(today: string, ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      DISMISSED_PRIORITIES_STORAGE_KEY,
      JSON.stringify({ date: today, ids: Array.from(ids) })
    );
  } catch {
    // Ignore storage write errors
  }
}

interface DashboardViewProps {
  departments: [DepartmentConfig, DepartmentConfig];
  tasks: TaskItem[];
  yearlyProjects: YearlyProject[];
  pomodoro: PomodoroSettings;
  defaultReminderEmail: string;
  onUpdateDepartment: (id: DepartmentId, patch: Partial<DepartmentConfig>) => void;
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => void;
  onAddTask: (
    input: Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt' | 'reminderSent'>
  ) => void;
  onSendReminderEmail: (task: TaskItem) => Promise<{ ok: boolean; note: string }>;
  onCompletePomodoro: () => void;
  onUpdatePomodoro: (patch: Partial<PomodoroSettings>) => void;
  onNavigate: (tab: ActiveTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  departments,
  tasks,
  yearlyProjects,
  pomodoro,
  defaultReminderEmail,
  onUpdateDepartment,
  onUpdateTask,
  onAddTask,
  onSendReminderEmail,
  onCompletePomodoro,
  onUpdatePomodoro,
  onNavigate,
}) => {
  const [editingDeptId, setEditingDeptId] = useState<DepartmentId | null>(null);
  const [deptNameDraft, setDeptNameDraft] = useState('');
  const [deptCodeDraft, setDeptCodeDraft] = useState('');
  const [deptFocusDraft, setDeptFocusDraft] = useState('');

  const [quickPriorityTitle, setQuickPriorityTitle] = useState('');
  const [priorityDeptFilter, setPriorityDeptFilter] = useState<'all' | ScopeId>('all');
  const [emailToast, setEmailToast] = useState<string>('');

  const today = todayISO();

  const [dismissedIdsToday, setDismissedIdsToday] = useState<Set<string>>(() =>
    readDismissedToday(today)
  );

  const dismissForToday = (taskId: string) => {
    setDismissedIdsToday((prev) => {
      const next = new Set(prev);
      next.add(taskId);
      writeDismissedToday(today, next);
      return next;
    });
  };

  const restoreForToday = (taskId: string) => {
    setDismissedIdsToday((prev) => {
      if (!prev.has(taskId)) return prev;
      const next = new Set(prev);
      next.delete(taskId);
      writeDismissedToday(today, next);
      return next;
    });
  };

  const topPriorities = useMemo(
    () => computeTodayTopPriorities(tasks, dismissedIdsToday),
    [tasks, dismissedIdsToday]
  );

  const topPriorityIds = useMemo(
    () => new Set(topPriorities.map((entry) => entry.task.id)),
    [topPriorities]
  );

  const visibleTopPriorities = useMemo(
    () =>
      priorityDeptFilter === 'all'
        ? topPriorities
        : topPriorities.filter((entry) => entry.task.departmentId === priorityDeptFilter),
    [topPriorities, priorityDeptFilter]
  );

  const suggestedPriorities = useMemo(
    () => computeSuggestedPriorities(tasks, topPriorityIds),
    [tasks, topPriorityIds]
  );

  const upcomingDeadlines = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      departmentId: ScopeId;
      date: string;
      timeLabel: string;
      sourceLabel: string;
    }> = [];

    for (const t of tasks) {
      if (t.status !== 'done' && t.dueDate && t.dueDate >= today) {
        items.push({
          id: `task-${t.id}`,
          title: t.title,
          departmentId: t.departmentId,
          date: t.dueDate,
          timeLabel: t.dueTime ? formatTime12h(t.dueTime) : '',
          sourceLabel: 'Individual Task',
        });
      }
    }

    for (const proj of yearlyProjects) {
      for (const step of proj.checklist) {
        if (!step.done && step.dueDate && step.dueDate >= today) {
          items.push({
            id: `yp-${proj.id}-${step.id}`,
            title: step.text,
            departmentId: proj.departmentId,
            date: step.dueDate,
            timeLabel: '',
            sourceLabel: `Yearly · ${proj.title}`,
          });
        }
      }
    }

    return items
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);
  }, [tasks, yearlyProjects, today]);

  const startEditDept = (dept: DepartmentConfig) => {
    setEditingDeptId(dept.id);
    setDeptNameDraft(dept.name);
    setDeptCodeDraft(dept.code);
    setDeptFocusDraft(dept.leadFocus);
  };

  const saveEditDept = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDeptId || !deptNameDraft.trim()) return;
    onUpdateDepartment(editingDeptId, {
      name: deptNameDraft.trim(),
      code: deptCodeDraft.trim() || (editingDeptId === 'dept-a' ? 'DEPT A' : 'DEPT B'),
      leadFocus: deptFocusDraft.trim(),
    });
    setEditingDeptId(null);
  };

  const handleAddPriority = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPriorityTitle.trim()) return;
    const targetDept: ScopeId =
      priorityDeptFilter === 'all' ? 'shared' : priorityDeptFilter;
    onAddTask({
      departmentId: targetDept,
      title: quickPriorityTitle.trim(),
      description: '',
      dueDate: today,
      dueTime: '',
      intensity: 'high',
      status: 'todo',
      assignee: 'Me',
      emailReminderEnabled: Boolean(defaultReminderEmail),
      reminderEmail: defaultReminderEmail,
      reminderDaysBefore: 3,
      reminderDate: subtractDaysISO(today, 3),
      isTopPriority: true,
    });
    setQuickPriorityTitle('');
  };

  const handleTriggerEmail = async (task: TaskItem) => {
    const res = await onSendReminderEmail(task);
    setEmailToast(res.note);
    setTimeout(() => setEmailToast(''), 4500);
  };

  return (
    <div className="space-y-8">
      {emailToast && (
        <div
          role="status"
          className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900 dark:border-teal-900 dark:bg-teal-950/60 dark:text-teal-200"
        >
          {emailToast}
        </div>
      )}

      {/* Today's Top Priorities + Smart Suggested Priorities */}
      <section aria-label="Today's Focus" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Manual Top Priorities */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Today&apos;s Top Priorities
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Auto-includes overdue, due today, medium due tomorrow, high due in 3d &amp; pinned
              </p>
            </div>
            <span className="font-mono text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {priorityDeptFilter === 'all'
                ? `${topPriorities.length} active`
                : `${visibleTopPriorities.length} of ${topPriorities.length}`}
            </span>
          </div>

          <div
            role="group"
            aria-label="Filter top priorities by department"
            className="mt-3 flex w-full sm:w-fit flex-nowrap items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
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
                onClick={() => setPriorityDeptFilter(key)}
                className={`flex-1 sm:flex-none rounded-md px-2 sm:px-2.5 py-1 text-center text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                  priorityDeptFilter === key
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <span className="sm:hidden">{mobileLabel}</span>
                <span className="hidden sm:inline">{desktopLabel}</span>
              </button>
            ))}
          </div>

          <form onSubmit={handleAddPriority} className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={quickPriorityTitle}
              onChange={(e) => setQuickPriorityTitle(e.target.value)}
              placeholder="Add a top priority for today..."
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <button
              type="submit"
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Priority
            </button>
          </form>

          {visibleTopPriorities.length === 0 ? (
            <p className="mt-5 text-sm text-slate-500 dark:text-slate-400">
              {priorityDeptFilter === 'all'
                ? 'No urgent or pinned priorities for today. Add one above or pin a suggested item on the right.'
                : `No urgent or pinned priorities for ${getDeptName(departments, priorityDeptFilter)} today.`}
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {visibleTopPriorities.map(({ task, tier, diffDays }) => {
                const isOverdue = tier === 0;
                const dueLabel = isOverdue
                  ? `Overdue (${formatShortDate(task.dueDate)})`
                  : diffDays === 0
                  ? 'Due today'
                  : diffDays === 1
                  ? 'Due tomorrow'
                  : `Due ${formatShortDate(task.dueDate)}`;
                return (
                  <li key={task.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onUpdateTask(task.id, { status: 'done' })}
                        aria-label={`Mark "${task.title}" complete`}
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-300 text-transparent hover:border-teal-600 hover:text-teal-600 dark:border-slate-600"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {task.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-medium">
                            {getDeptName(departments, task.departmentId)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              isOverdue
                                ? 'font-semibold text-rose-600 dark:text-rose-400'
                                : ''
                            }
                          >
                            {dueLabel}
                            {task.dueTime && formatTime12h(task.dueTime)
                              ? ` · ${formatTime12h(task.dueTime)}`
                              : ''}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={`capitalize ${getIntensityTextClass(task.intensity)}`}>
                            {task.intensity} intensity
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTriggerEmail(task)}
                        title="Push reminder to email"
                        aria-label={`Send email reminder for ${task.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Mail className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (task.isTopPriority) {
                            onUpdateTask(task.id, { isTopPriority: false });
                          }
                          if (tier <= 2) {
                            dismissForToday(task.id);
                          }
                        }}
                        title={
                          tier <= 2
                            ? 'Hide from Today’s Top Priorities for today'
                            : 'Unpin from Top Priorities'
                        }
                        aria-label={
                          tier <= 2
                            ? `Hide ${task.title} from Today's Top Priorities for today`
                            : `Unpin ${task.title}`
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <PinOff className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Smart Suggested Priorities */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>Suggested Priorities</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ranked automatically by deadline urgency, intensity, and progress
              </p>
            </div>
          </div>

          {suggestedPriorities.length === 0 ? (
            <p className="mt-5 text-sm text-slate-500 dark:text-slate-400">
              No additional open tasks waiting to be prioritized.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {suggestedPriorities.map(({ task, reasons }) => (
                <li key={task.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {task.title}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-medium">
                        {getDeptName(departments, task.departmentId)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{reasons.join(' · ')}</span>
                      {task.dueTime && formatTime12h(task.dueTime) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatTime12h(task.dueTime)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      restoreForToday(task.id);
                      onUpdateTask(task.id, { isTopPriority: true });
                    }}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Pin className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    <span>Pin Today</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Focus Timer + Upcoming Deadlines */}
      <section aria-label="Focus Timer and Upcoming Deadlines" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <PomodoroWidget
          pomodoro={pomodoro}
          tasks={tasks}
          departments={departments}
          onCompleteSession={onCompletePomodoro}
          onUpdateSettings={onUpdatePomodoro}
        />

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                <CalendarDays className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>Upcoming Deadlines</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Deadlines from Individual Tasks and Yearly Tasks
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
            >
              <span>Tasks Calendar</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {upcomingDeadlines.length === 0 ? (
            <p className="mt-5 text-sm text-slate-500 dark:text-slate-400">
              No upcoming deadlines scheduled.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingDeadlines.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-medium">
                        {getDeptName(departments, item.departmentId)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{item.sourceLabel}</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                    <div>{formatShortDate(item.date)}</div>
                    {item.timeLabel && (
                      <div className="text-slate-400 dark:text-slate-500">{item.timeLabel}</div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Individual Tasks Summary (Primary Department, Secondary Department, General / School) */}
      <section aria-label="Individual Tasks Summary">
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
          >
            <span>Individual Tasks</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          {/* Department Cards (Primary, then Secondary) */}
          {departments.map((dept, index) => {
            const deptTasks = tasks.filter((t) => t.departmentId === dept.id);
            const openTasks = deptTasks.filter((t) => t.status !== 'done');
            const overdueCount = openTasks.filter((t) => t.dueDate && t.dueDate < today).length;
            const highIntensityCount = openTasks.filter((t) => t.intensity === 'high').length;
            const nextTasks = openTasks
              .slice()
              .sort(
                (a, b) =>
                  (a.dueDate || '9999').localeCompare(b.dueDate || '9999') ||
                  (a.dueTime || '23:59').localeCompare(b.dueTime || '23:59')
              )
              .slice(0, 3);
            const deptYearly = yearlyProjects.filter((p) => p.departmentId === dept.id);
            const totalChecks = deptYearly.reduce((sum, p) => sum + p.checklist.length, 0);
            const doneChecks = deptYearly.reduce(
              (sum, p) => sum + p.checklist.filter((c) => c.done).length,
              0
            );
            const accentText =
              index === 0
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-teal-600 dark:text-teal-400';

            return (
              <div
                key={dept.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span className={`font-mono font-semibold ${accentText}`}>
                        {dept.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{index === 0 ? 'Primary Department' : 'Additional Department'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => startEditDept(dept)}
                      aria-label={`Rename ${dept.name}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                  </div>
                  <h3 className="mt-1.5 w-full break-words text-base font-semibold leading-snug text-slate-900 dark:text-slate-100">
                    {dept.name}
                  </h3>
                  <p className="mt-0.5 w-full break-words text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {dept.leadFocus}
                  </p>

                  {/* Clean tabular metrics row with hairline dividers */}
                  <div className="mt-4 grid grid-cols-4 divide-x divide-slate-100 border-y border-slate-100 py-3 dark:divide-slate-800 dark:border-slate-800">
                    <div className="pr-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Open</div>
                      <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {openTasks.length}
                      </div>
                    </div>
                    <div className="px-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">High</div>
                      <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                        {highIntensityCount}
                      </div>
                    </div>
                    <div className="px-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Overdue</div>
                      <div
                        className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${
                          overdueCount > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {overdueCount}
                      </div>
                    </div>
                    <div className="pl-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Yearly
                      </div>
                      <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {doneChecks}/{totalChecks}
                      </div>
                    </div>
                  </div>

                  {/* Next 3 due tasks */}
                  <div className="mt-4">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Next priorities in {dept.code}
                    </div>
                    {nextTasks.length === 0 ? (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        All tasks cleared for this department.
                      </p>
                    ) : (
                      <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                        {nextTasks.map((t) => {
                          const timeLabel = t.dueTime ? formatTime12h(t.dueTime) : '';
                          return (
                            <li
                              key={t.id}
                              className="flex items-center justify-between gap-3 py-2 text-sm"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateTask(t.id, {
                                    status: t.status === 'done' ? 'todo' : 'done',
                                  })
                                }
                                className="flex min-h-[36px] min-w-0 flex-1 items-center gap-2.5 text-left"
                              >
                                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-slate-300 dark:border-slate-600" />
                                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                  {t.title}
                                </span>
                              </button>
                              <div className="shrink-0 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                <div>{formatShortDate(t.dueDate)}</div>
                                {timeLabel && (
                                  <div className="text-[11px] text-slate-400 dark:text-slate-500">
                                    {timeLabel}
                                  </div>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* General / School Card */}
          {(() => {
            const sharedTasks = tasks.filter((t) => t.departmentId === 'shared');
            const openTasks = sharedTasks.filter((t) => t.status !== 'done');
            const overdueCount = openTasks.filter((t) => t.dueDate && t.dueDate < today).length;
            const highIntensityCount = openTasks.filter((t) => t.intensity === 'high').length;
            const nextTasks = openTasks
              .slice()
              .sort(
                (a, b) =>
                  (a.dueDate || '9999').localeCompare(b.dueDate || '9999') ||
                  (a.dueTime || '23:59').localeCompare(b.dueTime || '23:59')
              )
              .slice(0, 3);
            const sharedYearly = yearlyProjects.filter((p) => p.departmentId === 'shared');
            const totalChecks = sharedYearly.reduce((sum, p) => sum + p.checklist.length, 0);
            const doneChecks = sharedYearly.reduce(
              (sum, p) => sum + p.checklist.filter((c) => c.done).length,
              0
            );

            return (
              <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <div className="flex min-h-[32px] items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                      GENERAL
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>School-Wide &amp; Both</span>
                  </div>
                  <h3 className="mt-1.5 w-full break-words text-base font-semibold leading-snug text-slate-900 dark:text-slate-100">
                    General / School
                  </h3>
                  <p className="mt-0.5 w-full break-words text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    School-wide tasks, joint coordination &amp; shared yearly tasks
                  </p>

                  {/* Clean tabular metrics row with hairline dividers */}
                  <div className="mt-4 grid grid-cols-4 divide-x divide-slate-100 border-y border-slate-100 py-3 dark:divide-slate-800 dark:border-slate-800">
                    <div className="pr-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Open</div>
                      <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {openTasks.length}
                      </div>
                    </div>
                    <div className="px-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">High</div>
                      <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                        {highIntensityCount}
                      </div>
                    </div>
                    <div className="px-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Overdue</div>
                      <div
                        className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${
                          overdueCount > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {overdueCount}
                      </div>
                    </div>
                    <div className="pl-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Yearly
                      </div>
                      <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {doneChecks}/{totalChecks}
                      </div>
                    </div>
                  </div>

                  {/* Next 3 due tasks */}
                  <div className="mt-4">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Next priorities in General / School
                    </div>
                    {nextTasks.length === 0 ? (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        All general school tasks cleared.
                      </p>
                    ) : (
                      <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                        {nextTasks.map((t) => {
                          const timeLabel = t.dueTime ? formatTime12h(t.dueTime) : '';
                          return (
                            <li
                              key={t.id}
                              className="flex items-center justify-between gap-3 py-2 text-sm"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateTask(t.id, {
                                    status: t.status === 'done' ? 'todo' : 'done',
                                  })
                                }
                                className="flex min-h-[36px] min-w-0 flex-1 items-center gap-2.5 text-left"
                              >
                                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-slate-300 dark:border-slate-600" />
                                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                  {t.title}
                                </span>
                              </button>
                              <div className="shrink-0 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                <div>{formatShortDate(t.dueDate)}</div>
                                {timeLabel && (
                                  <div className="text-[11px] text-slate-400 dark:text-slate-500">
                                    {timeLabel}
                                  </div>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </section>

      {/* Edit Department Modal */}
      {editingDeptId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={saveEditDept}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Customize Department Details
            </h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Department Name
                </label>
                <input
                  type="text"
                  required
                  value={deptNameDraft}
                  onChange={(e) => setDeptNameDraft(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Short Code (2–6 letters)
                </label>
                <input
                  type="text"
                  maxLength={8}
                  value={deptCodeDraft}
                  onChange={(e) => setDeptCodeDraft(e.target.value.toUpperCase())}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Core Lead Focus
                </label>
                <input
                  type="text"
                  value={deptFocusDraft}
                  onChange={(e) => setDeptFocusDraft(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingDeptId(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
