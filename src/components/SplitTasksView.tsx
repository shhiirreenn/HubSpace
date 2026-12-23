import {
  Check,
  Download,
  Edit3,
  Mail,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import type {
  DepartmentConfig,
  ScopeId,
  TaskIntensity,
  TaskItem,
  TaskStatus,
} from '../types';
import {
  csvToTasks,
  formatShortDate,
  formatTime12h,
  getIntensityTextClass,
  normalizeToTime24,
  subtractDaysISO,
  tasksToCsv,
  todayISO,
  triggerFileDownload,
} from '../utils/workspace';
import { DatePickerField } from './DatePickerField';

interface SplitTasksViewProps {
  departments: [DepartmentConfig, DepartmentConfig];
  tasks: TaskItem[];
  defaultReminderEmail: string;
  onAddTask: (
    input: Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt' | 'reminderSent'>
  ) => void;
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => void;
  onDeleteTask: (id: string) => void;
  onMergeTasks: (incoming: TaskItem[]) => void;
  onSendReminderEmail: (task: TaskItem) => Promise<{ ok: boolean; note: string }>;
}

export const SplitTasksView: React.FC<SplitTasksViewProps> = ({
  departments,
  tasks,
  defaultReminderEmail,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onMergeTasks,
  onSendReminderEmail,
}) => {
  const [search, setSearch] = useState('');
  const [completionFilter, setCompletionFilter] = useState<'incomplete' | 'completed'>('incomplete');
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'in-progress'>('all');
  const [intensityFilter, setIntensityFilter] = useState<'all' | TaskIntensity>('all');
  const [mobileScopeTab, setMobileScopeTab] = useState<'all' | ScopeId>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // Add Task form state
  const [draftDept, setDraftDept] = useState<ScopeId>('dept-a');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftDueDate, setDraftDueDate] = useState(todayISO());
  const [draftTimeText, setDraftTimeText] = useState('');
  const [draftIntensity, setDraftIntensity] = useState<TaskIntensity>('medium');
  const [draftAssignee, setDraftAssignee] = useState('Me');
  const [draftEmailEnabled, setDraftEmailEnabled] = useState(Boolean(defaultReminderEmail));
  const [draftReminderEmail, setDraftReminderEmail] = useState(defaultReminderEmail);
  const [draftReminderDays, setDraftReminderDays] = useState<number>(3);
  const [draftReminderDate, setDraftReminderDate] = useState<string>(() =>
    subtractDaysISO(todayISO(), 3)
  );
  const [customReminderDate, setCustomReminderDate] = useState(false);
  const [draftTopPriority, setDraftTopPriority] = useState(false);

  const today = todayISO();

  const { incompleteCount, completedCount } = useMemo(() => {
    let inc = 0;
    let comp = 0;
    for (const t of tasks) {
      if (t.status === 'done') comp += 1;
      else inc += 1;
    }
    return { incompleteCount: inc, completedCount: comp };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (completionFilter === 'incomplete') {
        if (t.status === 'done') return false;
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      } else {
        if (t.status !== 'done') return false;
      }
      if (intensityFilter !== 'all' && t.intensity !== intensityFilter) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.description.toLowerCase().includes(q) &&
        !t.assignee.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [tasks, search, completionFilter, statusFilter, intensityFilter]);

  const sharedTasks = useMemo(
    () =>
      filteredTasks
        .filter((t) => t.departmentId === 'shared')
        .sort((a, b) => {
          if (a.status === 'done' && b.status !== 'done') return 1;
          if (a.status !== 'done' && b.status === 'done') return -1;
          return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
        }),
    [filteredTasks]
  );

  const openModalForScope = (scopeId: ScopeId) => {
    const initialDue = todayISO();
    setEditingTaskId(null);
    setDraftDept(scopeId);
    setDraftTitle('');
    setDraftDesc('');
    setDraftDueDate(initialDue);
    setDraftTimeText('');
    setDraftIntensity('medium');
    setDraftAssignee('Me');
    setDraftEmailEnabled(Boolean(defaultReminderEmail));
    setDraftReminderEmail(defaultReminderEmail);
    setDraftReminderDays(3);
    setDraftReminderDate(subtractDaysISO(initialDue, 3));
    setCustomReminderDate(false);
    setDraftTopPriority(false);
    setShowAddModal(true);
  };

  const openEditModal = (task: TaskItem) => {
    const daysBefore =
      typeof task.reminderDaysBefore === 'number' && !Number.isNaN(task.reminderDaysBefore)
        ? Math.max(0, task.reminderDaysBefore)
        : 3;
    const computedDefaultReminder = task.dueDate ? subtractDaysISO(task.dueDate, daysBefore) : '';
    const existingReminderDate = task.reminderDate || computedDefaultReminder;

    setEditingTaskId(task.id);
    setDraftDept(task.departmentId);
    setDraftTitle(task.title);
    setDraftDesc(task.description || '');
    setDraftDueDate(task.dueDate || '');
    setDraftTimeText(task.dueTime ? formatTime12h(task.dueTime) : '');
    setDraftIntensity(task.intensity);
    setDraftAssignee(task.assignee || 'Me');
    setDraftEmailEnabled(Boolean(task.emailReminderEnabled));
    setDraftReminderEmail(task.reminderEmail || defaultReminderEmail);
    setDraftReminderDays(daysBefore);
    setDraftReminderDate(existingReminderDate);
    setCustomReminderDate(
      Boolean(existingReminderDate && existingReminderDate !== computedDefaultReminder)
    );
    setDraftTopPriority(Boolean(task.isTopPriority));
    setShowAddModal(true);
  };

  const handleDueDateChange = (nextDate: string) => {
    setDraftDueDate(nextDate);
    if (!customReminderDate) {
      setDraftReminderDate(subtractDaysISO(nextDate, draftReminderDays));
    }
  };

  const handleReminderDaysChange = (rawVal: string) => {
    const parsed = Math.max(0, Math.min(60, Number(rawVal) || 0));
    setDraftReminderDays(parsed);
    setCustomReminderDate(false);
    setDraftReminderDate(subtractDaysISO(draftDueDate, parsed));
  };

  const handleReminderDateChange = (nextAlertDate: string) => {
    setDraftReminderDate(nextAlertDate);
    setCustomReminderDate(true);
    if (draftDueDate && nextAlertDate) {
      const dueMs = new Date(`${draftDueDate}T00:00:00`).getTime();
      const alertMs = new Date(`${nextAlertDate}T00:00:00`).getTime();
      if (!Number.isNaN(dueMs) && !Number.isNaN(alertMs)) {
        const diff = Math.max(0, Math.round((dueMs - alertMs) / (1000 * 60 * 60 * 24)));
        setDraftReminderDays(diff);
      }
    }
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim()) return;
    const dueTime = normalizeToTime24(draftTimeText);
    const resolvedReminderDate =
      draftReminderDate || subtractDaysISO(draftDueDate, draftReminderDays);

    if (editingTaskId) {
      const existing = tasks.find((t) => t.id === editingTaskId);
      const scheduleChanged =
        existing &&
        (existing.dueDate !== draftDueDate || existing.reminderDate !== resolvedReminderDate);
      onUpdateTask(editingTaskId, {
        departmentId: draftDept,
        title: draftTitle.trim(),
        description: draftDesc.trim(),
        dueDate: draftDueDate,
        dueTime,
        intensity: draftIntensity,
        assignee: draftAssignee.trim() || 'Me',
        emailReminderEnabled: draftEmailEnabled,
        reminderEmail: draftReminderEmail.trim(),
        reminderDaysBefore: draftReminderDays,
        reminderDate: resolvedReminderDate,
        reminderSent: scheduleChanged ? false : existing?.reminderSent,
        isTopPriority: draftTopPriority,
      });
      setShowAddModal(false);
      setEditingTaskId(null);
      setFeedback('Task updated.');
      setTimeout(() => setFeedback(''), 3500);
      return;
    }

    onAddTask({
      departmentId: draftDept,
      title: draftTitle.trim(),
      description: draftDesc.trim(),
      dueDate: draftDueDate,
      dueTime,
      intensity: draftIntensity,
      status: 'todo',
      assignee: draftAssignee.trim() || 'Me',
      emailReminderEnabled: draftEmailEnabled,
      reminderEmail: draftReminderEmail.trim(),
      reminderDaysBefore: draftReminderDays,
      reminderDate: resolvedReminderDate,
      isTopPriority: draftTopPriority,
    });
    setShowAddModal(false);
  };

  const handleEmailClick = async (task: TaskItem) => {
    const res = await onSendReminderEmail(task);
    setFeedback(res.note);
    setTimeout(() => setFeedback(''), 4500);
  };

  const handleExportTasksCsv = () => {
    triggerFileDownload(
      `hubspace-tasks-${todayISO()}.csv`,
      tasksToCsv(tasks),
      'text/csv;charset=utf-8'
    );
    setFeedback('Exported tasks to CSV.');
    setTimeout(() => setFeedback(''), 3500);
  };

  const handleImportTasksCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = csvToTasks(String(reader.result || ''));
      if (parsed.length === 0) {
        setFeedback('No valid task rows found in CSV.');
      } else {
        onMergeTasks(parsed);
        setFeedback(`Imported ${parsed.length} task(s) from CSV.`);
      }
      setTimeout(() => setFeedback(''), 4000);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const renderTaskRow = (task: TaskItem, isFullWidth = false) => {
    const isOverdue = task.status !== 'done' && task.dueDate && task.dueDate < today;
    const alertDays =
      typeof task.reminderDaysBefore === 'number' ? task.reminderDaysBefore : 3;
    const alertDateLabel = task.reminderDate ? formatShortDate(task.reminderDate) : '';
    const rowLayoutClass = isFullWidth
      ? 'flex flex-col gap-2.5 md:flex-row md:items-start md:justify-between md:gap-3'
      : 'flex flex-col gap-2.5 md:flex-row md:items-start md:justify-between md:gap-3 lg:flex-col lg:items-stretch lg:gap-2.5 2xl:flex-row 2xl:items-start 2xl:justify-between 2xl:gap-3';
    const actionsLayoutClass = isFullWidth
      ? 'flex items-center justify-between gap-2 pl-7.5 md:pl-0 md:justify-end md:gap-1 shrink-0'
      : 'flex items-center justify-between gap-2 pl-7.5 md:pl-0 md:justify-end md:gap-1 lg:pl-7.5 lg:justify-between lg:gap-2 2xl:pl-0 2xl:justify-end 2xl:gap-1 shrink-0';

    return (
      <li
        key={task.id}
        className="p-3.5 sm:p-4 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
      >
        <div className={rowLayoutClass}>
          <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() =>
                onUpdateTask(task.id, {
                  status: task.status === 'done' ? 'todo' : 'done',
                })
              }
              aria-label={`Toggle completion for ${task.title}`}
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                task.status === 'done'
                  ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-500'
                  : 'border-slate-300 text-transparent hover:border-teal-600 dark:border-slate-600'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
            </button>

            <div className="min-w-0 flex-1">
              <p
                className={`break-words text-sm font-medium ${
                  task.status === 'done'
                    ? 'line-through text-slate-400 dark:text-slate-500'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {task.title}
              </p>
              {task.description && (
                <p className="mt-1 break-words text-xs text-slate-600 dark:text-slate-400">
                  {task.description}
                </p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                <span
                  className={`font-mono tabular-nums ${
                    isOverdue ? 'font-semibold text-rose-600 dark:text-rose-400' : ''
                  }`}
                >
                  {isOverdue
                    ? `Overdue (${formatShortDate(task.dueDate)})`
                    : formatShortDate(task.dueDate)}
                  {task.dueTime ? ` · ${formatTime12h(task.dueTime)}` : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span className={getIntensityTextClass(task.intensity)}>
                  {task.intensity === 'high'
                    ? 'High intensity'
                    : task.intensity === 'medium'
                    ? 'Medium intensity'
                    : 'Low intensity'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{task.assignee}</span>
                {task.emailReminderEnabled && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {task.reminderSent
                        ? 'Email sent'
                        : alertDateLabel
                        ? `Alert ${alertDateLabel} at 7:00 AM (${alertDays} ${alertDays === 1 ? 'day' : 'days'} before)`
                        : `Alert at 7:00 AM (${alertDays} ${alertDays === 1 ? 'day' : 'days'} before)`}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className={actionsLayoutClass}>
            <select
              aria-label={`Status for ${task.title}`}
              value={task.status}
              onChange={(e) =>
                onUpdateTask(task.id, { status: e.target.value as TaskStatus })
              }
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="todo">To do</option>
              <option value="in-progress">In progress</option>
              <option value="done">Done</option>
            </select>

            <div className="flex items-center gap-0.5 sm:gap-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateTask(task.id, { isTopPriority: !task.isTopPriority })
                }
                title={
                  task.isTopPriority
                    ? 'Remove from Today Top Priorities'
                    : 'Pin to Today Top Priorities'
                }
                aria-label="Toggle Top Priority"
                className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                  task.isTopPriority
                    ? 'bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300'
                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                {task.isTopPriority ? (
                  <PinOff className="h-3.5 w-3.5" />
                ) : (
                  <Pin className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => openEditModal(task)}
                title="Edit task"
                aria-label={`Edit ${task.title}`}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleEmailClick(task)}
                title="Push reminder to email"
                aria-label={`Email reminder for ${task.title}`}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Mail className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onDeleteTask(task.id)}
                title="Delete task"
                aria-label={`Delete ${task.title}`}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </li>
    );
  };

  const renderDepartmentColumn = (dept: DepartmentConfig, isHiddenOnMobile: boolean) => {
    const deptTasks = filteredTasks
      .filter((t) => t.departmentId === dept.id)
      .sort((a, b) => {
        if (a.status === 'done' && b.status !== 'done') return 1;
        if (a.status !== 'done' && b.status === 'done') return -1;
        return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
      });

    return (
      <div
        key={dept.id}
        className={`${
          isHiddenOnMobile ? 'hidden lg:flex' : 'flex'
        } flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span
                className={`font-mono font-semibold ${
                  dept.id === 'dept-a'
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-teal-600 dark:text-teal-400'
                }`}
              >
                {dept.code}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{deptTasks.length} tasks</span>
            </div>
            <h3 className="break-words text-base font-semibold leading-snug text-slate-900 dark:text-slate-100">
              {dept.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => openModalForScope(dept.id)}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Task</span>
          </button>
        </div>

        {deptTasks.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {completionFilter === 'completed'
                ? `No completed tasks in ${dept.code}.`
                : `No incomplete tasks match the current filter in ${dept.code}.`}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {deptTasks.map((task) => renderTaskRow(task, false))}
          </ul>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-2.5 sm:gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
          <div
            role="group"
            aria-label="Filter by completion status"
            className="flex w-full sm:w-fit flex-nowrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800 shrink-0"
          >
            <button
              type="button"
              onClick={() => setCompletionFilter('incomplete')}
              className={`flex-1 sm:flex-none rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                completionFilter === 'incomplete'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              Incomplete ({incompleteCount})
            </button>
            <button
              type="button"
              onClick={() => setCompletionFilter('completed')}
              className={`flex-1 sm:flex-none rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                completionFilter === 'completed'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              Completed ({completedCount})
            </button>
          </div>

          <div className="relative w-full sm:flex-1 sm:min-w-[180px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks across departments & school..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div
            className={`grid gap-2 sm:flex sm:items-center sm:gap-2.5 ${
              completionFilter === 'incomplete' ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {completionFilter === 'incomplete' && (
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | 'todo' | 'in-progress')
                }
                className="w-full sm:w-auto rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="all">All Open</option>
                <option value="todo">To do</option>
                <option value="in-progress">In progress</option>
              </select>
            )}

            <select
              aria-label="Filter by intensity"
              value={intensityFilter}
              onChange={(e) => setIntensityFilter(e.target.value as 'all' | TaskIntensity)}
              className="w-full sm:w-auto rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="all">All Intensities</option>
              <option value="high">High intensity</option>
              <option value="medium">Medium intensity</option>
              <option value="low">Low intensity</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={handleExportTasksCsv}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import CSV</span>
          </button>
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleImportTasksCsv}
            className="hidden"
          />
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900 dark:border-teal-900 dark:bg-teal-950/60 dark:text-teal-200"
        >
          {feedback}
        </div>
      )}

      {/* Mobile Scope Filter (All | Primary | Secondary | General/Both) */}
      <div
        role="group"
        aria-label="Filter tasks by department"
        className="flex w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800 lg:hidden"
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
            onClick={() => setMobileScopeTab(key)}
            className={`min-h-[38px] flex-1 rounded-md px-2 py-1.5 text-center text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
              mobileScopeTab === key
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <span className="sm:hidden">{mobileLabel}</span>
            <span className="hidden sm:inline">{desktopLabel}</span>
          </button>
        ))}
      </div>

      {/* General School & Joint Both-Departments Tasks */}
      <div
        className={`${
          mobileScopeTab !== 'all' && mobileScopeTab !== 'shared' ? 'hidden lg:flex' : 'flex'
        } flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                SCHOOL-WIDE
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{sharedTasks.length} tasks</span>
            </div>
            <h3 className="truncate text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              General School &amp; Both Departments
            </h3>
          </div>
          <button
            type="button"
            onClick={() => openModalForScope('shared')}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Task</span>
          </button>
        </div>

        {sharedTasks.length === 0 ? (
          <div className="px-5 py-4 text-xs text-slate-500 dark:text-slate-400">
            {completionFilter === 'completed'
              ? 'No completed general school or shared tasks.'
              : 'No incomplete general school or shared tasks match the current filter.'}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {sharedTasks.map((task) => renderTaskRow(task, true))}
          </ul>
        )}
      </div>

      {/* Side-by-Side Split Task Columns */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {departments.map((dept) =>
          renderDepartmentColumn(dept, mobileScopeTab !== 'all' && mobileScopeTab !== dept.id)
        )}
      </div>

      {/* Add / Edit Task Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveTask}
            className="my-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingTaskId ? 'Edit Task' : 'Add Task'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setEditingTaskId(null);
                }}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              {/* Row 1: Department / Scope + Intensity */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Department / Scope
                  </label>
                  <select
                    value={draftDept}
                    onChange={(e) => setDraftDept(e.target.value as ScopeId)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="shared">General School / Both Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Intensity / Effort
                  </label>
                  <select
                    value={draftIntensity}
                    onChange={(e) => setDraftIntensity(e.target.value as TaskIntensity)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>

              {/* Row 2: Task Title */}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Task Title
                </label>
                <input
                  type="text"
                  required
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="e.g., Prepare occupational therapy room timetable"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {/* Row 3: Notes / Context */}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Notes / Context
                </label>
                <textarea
                  rows={2}
                  value={draftDesc}
                  onChange={(e) => setDraftDesc(e.target.value)}
                  placeholder="Optional details"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {/* Row 4: Due Date (Calendar Picker + Input), Due Time (Typed + AM/PM Dropdown), Owner */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Due Date
                  </label>
                  <div className="mt-1">
                    <DatePickerField
                      value={draftDueDate}
                      onChange={handleDueDateChange}
                      ariaLabel="Due Date"
                    />
                  </div>
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Due Time
                  </label>
                  <input
                    type="text"
                    aria-label="Due Time"
                    value={draftTimeText}
                    onChange={(e) => setDraftTimeText(e.target.value)}
                    onBlur={() => {
                      const normalized = normalizeToTime24(draftTimeText);
                      if (normalized) {
                        setDraftTimeText(formatTime12h(normalized));
                      }
                    }}
                    placeholder="e.g. 12pm or 9:30am"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Owner
                  </label>
                  <input
                    type="text"
                    value={draftAssignee}
                    onChange={(e) => setDraftAssignee(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Row 5: Email Reminder + When to Send Alert (default 3 days before due date) */}
              <div className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={draftEmailEnabled}
                    onChange={(e) => setDraftEmailEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-600"
                  />
                  <span>Enable automated email reminder via Google Apps Script</span>
                </label>

                {draftEmailEnabled && (
                  <div className="mt-3 space-y-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Recipient Email
                      </label>
                      <input
                        type="email"
                        value={draftReminderEmail}
                        onChange={(e) => setDraftReminderEmail(e.target.value)}
                        placeholder="hod-email@school.edu"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="task-reminder-days"
                          className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                        >
                          Send alert (days before due date)
                        </label>
                        <input
                          id="task-reminder-days"
                          type="number"
                          min={0}
                          max={60}
                          value={draftReminderDays}
                          onChange={(e) => handleReminderDaysChange(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Scheduled Alert Date
                        </label>
                        <div className="mt-1">
                          <DatePickerField
                            value={draftReminderDate}
                            onChange={handleReminderDateChange}
                            ariaLabel="Scheduled Email Alert Date"
                            align="right"
                          />
                        </div>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Scheduled email alerts push at <strong>7:00 AM</strong> (defaults to at least 3 days before due date)
                      {draftReminderDate
                        ? ` · Alert scheduled for ${formatShortDate(draftReminderDate)} at 7:00 AM`
                        : ''}
                      .
                    </p>
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={draftTopPriority}
                  onChange={(e) => setDraftTopPriority(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-600"
                />
                <span>Pin to Today&apos;s Top Priorities immediately</span>
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setEditingTaskId(null);
                }}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                {editingTaskId ? 'Save Changes' : 'Save Task'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
