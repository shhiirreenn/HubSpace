import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Bell,
  Calendar,
  Check,
  Edit3,
  Mail,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type {
  DepartmentConfig,
  ScopeId,
  TaskItem,
  YearlyChecklistItem,
  YearlyProject,
} from '../types';
import {
  formatDayMonth,
  formatShortDate,
  generateId,
  getDeptName,
  subtractDaysISO,
  todayISO,
} from '../utils/workspace';
import { DatePickerField } from './DatePickerField';

interface YearlyProjectsViewProps {
  departments: [DepartmentConfig, DepartmentConfig];
  projects: YearlyProject[];
  defaultReminderEmail: string;
  onAddProject: (input: Omit<YearlyProject, 'id' | 'updatedAt'>) => void;
  onUpdateProject: (id: string, patch: Partial<YearlyProject>) => void;
  onDeleteProject: (id: string) => void;
  onRolloverProject: (id: string, nextAcademicYear: string) => void;
  onSendChecklistStepReminder: (
    project: YearlyProject,
    step: YearlyChecklistItem
  ) => Promise<{ ok: boolean; note: string }>;
  onPromoteToTask: (
    input: Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt' | 'reminderSent'>
  ) => void;
}

type YearlySortOption = 'year-desc' | 'year-asc' | 'month-asc' | 'title-asc';

interface NewStepDraft {
  text: string;
  dueDate: string;
  emailReminderEnabled: boolean;
  showDateOptions: boolean;
}

interface ModalStepDraft {
  id: string;
  text: string;
  placeholder?: string;
  done: boolean;
  owner?: string;
  dueDate: string;
  emailReminderEnabled: boolean;
  reminderSent?: boolean;
  promotedToTask?: boolean;
  originalDueDate?: string;
}

const EMPTY_STEP_DRAFT: NewStepDraft = {
  text: '',
  dueDate: '',
  emailReminderEnabled: false,
  showDateOptions: false,
};

const DEFAULT_STEP_PLACEHOLDERS = [
  'e.g., Draft event proposal & manpower plan',
  'e.g., Confirm classroom/venue accessibility',
  'e.g., Brief teachers & allied health staff',
  'e.g., Archive post-event reflection notes',
];

function createDefaultModalSteps(): ModalStepDraft[] {
  return DEFAULT_STEP_PLACEHOLDERS.map((placeholder) => ({
    id: generateId('yc'),
    text: '',
    placeholder,
    done: false,
    dueDate: '',
    emailReminderEnabled: false,
  }));
}

const MONTHS_ORDER = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

function monthRank(monthLabel: string): number {
  const lower = (monthLabel || '').trim().toLowerCase();
  const idx = MONTHS_ORDER.findIndex((m) => lower.startsWith(m.slice(0, 3)));
  return idx === -1 ? 99 : idx;
}

function getNextYear(academicYear: string): string {
  const match = /(\d{4})/.exec(academicYear);
  const yearNum = match ? Number(match[1]) : new Date().getFullYear();
  return String(yearNum + 1);
}

export const YearlyProjectsView: React.FC<YearlyProjectsViewProps> = ({
  departments,
  projects,
  defaultReminderEmail,
  onAddProject,
  onUpdateProject,
  onDeleteProject,
  onRolloverProject,
  onSendChecklistStepReminder,
  onPromoteToTask,
}) => {
  const currentYearNum = new Date().getFullYear();
  const currentYearStr = String(currentYearNum);
  const today = todayISO();

  const [scopeFilter, setScopeFilter] = useState<'all' | ScopeId>('all');
  const [yearFilter, setYearFilter] = useState<string>(currentYearStr);
  const [sortBy, setSortBy] = useState<YearlySortOption>('year-desc');

  // Add / Edit Yearly Project Modal
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [departmentId, setDepartmentId] = useState<ScopeId>('shared');
  const [academicYear, setAcademicYear] = useState(currentYearStr);
  const [targetMonth, setTargetMonth] = useState('March');
  const [peopleInvolved, setPeopleInvolved] = useState('HOD and DHOD');
  const [notes, setNotes] = useState('');
  const [isNewlyInitiated, setIsNewlyInitiated] = useState(true);
  const [autoRecreateNextYear, setAutoRecreateNextYear] = useState(true);
  const [modalSteps, setModalSteps] = useState<ModalStepDraft[]>(createDefaultModalSteps);

  // Per-project inline new step drafts
  const [newStepDrafts, setNewStepDrafts] = useState<Record<string, NewStepDraft>>({});

  // Inline edit for an existing checklist step
  const [editingStepKey, setEditingStepKey] = useState<string | null>(null);
  const [editStepText, setEditStepText] = useState('');
  const [editStepDueDate, setEditStepDueDate] = useState('');
  const [editStepReminder, setEditStepReminder] = useState(false);

  // Push reminder & status feedback
  const [sendingStepKey, setSendingStepKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const showToast = (text: string, ok = true) => {
    setFeedback({ ok, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const dropdownYears = useMemo(() => {
    const set = new Set<string>();
    let maxYear = currentYearNum + 5;
    for (const p of projects) {
      const yrNum = Number(p.academicYear);
      if (!Number.isNaN(yrNum) && yrNum > 0) {
        set.add(String(yrNum));
        if (yrNum + 1 > maxYear) maxYear = yrNum + 1;
      }
    }
    for (let y = currentYearNum - 1; y <= maxYear; y++) {
      set.add(String(y));
    }
    if (academicYear) set.add(academicYear);
    return Array.from(set).sort((a, b) => Number(a) - Number(b));
  }, [currentYearNum, academicYear, projects]);

  const filterYears = useMemo(() => {
    const set = new Set<string>([currentYearStr, String(currentYearNum + 1)]);
    for (const p of projects) {
      if (p.academicYear) set.add(p.academicYear);
    }
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [projects, currentYearNum, currentYearStr]);

  const filteredAndSorted = useMemo(() => {
    const list = projects.filter((p) => {
      if (scopeFilter !== 'all' && p.departmentId !== scopeFilter) return false;
      if (yearFilter !== 'all' && p.academicYear !== yearFilter) return false;
      return true;
    });

    return list.slice().sort((a, b) => {
      const yearA = Number(a.academicYear) || 0;
      const yearB = Number(b.academicYear) || 0;
      if (sortBy === 'year-desc') {
        if (yearB !== yearA) return yearB - yearA;
        return monthRank(a.targetMonth) - monthRank(b.targetMonth);
      }
      if (sortBy === 'year-asc') {
        if (yearA !== yearB) return yearA - yearB;
        return monthRank(a.targetMonth) - monthRank(b.targetMonth);
      }
      if (sortBy === 'month-asc') {
        const diff = monthRank(a.targetMonth) - monthRank(b.targetMonth);
        if (diff !== 0) return diff;
        return yearB - yearA;
      }
      return a.title.localeCompare(b.title);
    });
  }, [projects, scopeFilter, yearFilter, sortBy]);

  const openAddModal = () => {
    setEditingProjectId(null);
    setTitle('');
    setDepartmentId('shared');
    setAcademicYear(currentYearStr);
    setTargetMonth('March');
    setPeopleInvolved('HOD and DHOD');
    setNotes('');
    setIsNewlyInitiated(true);
    setAutoRecreateNextYear(true);
    setModalSteps(createDefaultModalSteps());
    setShowProjectModal(true);
  };

  const openEditModal = (project: YearlyProject) => {
    setEditingProjectId(project.id);
    setTitle(project.title);
    setDepartmentId(project.departmentId);
    setAcademicYear(project.academicYear || currentYearStr);
    setTargetMonth(project.targetMonth || '');
    setPeopleInvolved(project.peopleInvolved || 'HOD and DHOD');
    setNotes(project.notes || '');
    setIsNewlyInitiated(Boolean(project.isNewlyInitiated));
    setAutoRecreateNextYear(project.autoRecreateNextYear !== false);
    setModalSteps(
      project.checklist.map((c) => ({
        id: c.id,
        text: c.text,
        done: c.done,
        owner: c.owner,
        dueDate: c.dueDate || '',
        emailReminderEnabled: Boolean(c.emailReminderEnabled),
        reminderSent: c.reminderSent,
        promotedToTask: c.promotedToTask,
        originalDueDate: c.dueDate || '',
      }))
    );
    setShowProjectModal(true);
  };

  const updateModalStep = (stepId: string, patch: Partial<ModalStepDraft>) => {
    setModalSteps((prev) =>
      prev.map((s) => (s.id === stepId ? { ...s, ...patch } : s))
    );
  };

  const addModalStepRow = () => {
    setModalSteps((prev) => [
      ...prev,
      {
        id: generateId('yc'),
        text: '',
        done: false,
        dueDate: '',
        emailReminderEnabled: false,
      },
    ]);
  };

  const removeModalStepRow = (stepId: string) => {
    setModalSteps((prev) => prev.filter((s) => s.id !== stepId));
  };

  const moveModalStepRow = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    setModalSteps((prev) => {
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = prev.slice();
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const handleSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const cleanedSteps: YearlyChecklistItem[] = modalSteps
      .filter((s) => s.text.trim().length > 0)
      .map((s) => {
        const dueDate = s.dueDate.trim() || undefined;
        const dueDateChanged = (s.originalDueDate || '') !== (dueDate || '');
        return {
          id: s.id || generateId('yc'),
          text: s.text.trim(),
          done: s.done,
          owner: s.owner,
          dueDate,
          emailReminderEnabled: dueDate ? s.emailReminderEnabled : false,
          reminderSent: dueDateChanged ? false : s.reminderSent,
          promotedToTask: s.promotedToTask,
        };
      });

    if (editingProjectId) {
      onUpdateProject(editingProjectId, {
        departmentId,
        title: title.trim(),
        academicYear: academicYear || currentYearStr,
        targetMonth: targetMonth.trim() || 'Term 1',
        peopleInvolved: peopleInvolved.trim() || 'HOD and DHOD',
        notes: notes.trim(),
        isNewlyInitiated,
        autoRecreateNextYear,
        checklist: cleanedSteps,
      });
      setShowProjectModal(false);
      setEditingProjectId(null);
      showToast(`Updated "${title.trim()}".`);
      return;
    }

    onAddProject({
      departmentId,
      title: title.trim(),
      academicYear: academicYear || currentYearStr,
      targetMonth: targetMonth.trim() || 'Term 1',
      peopleInvolved: peopleInvolved.trim() || 'HOD and DHOD',
      notes: notes.trim(),
      isNewlyInitiated,
      autoRecreateNextYear,
      checklist: cleanedSteps,
    });
    setShowProjectModal(false);
  };

  const toggleChecklistItem = (project: YearlyProject, itemId: string) => {
    const nextChecklist = project.checklist.map((item) =>
      item.id === itemId ? { ...item, done: !item.done } : item
    );
    const wasComplete =
      project.checklist.length > 0 && project.checklist.every((c) => c.done);
    const isNowComplete =
      nextChecklist.length > 0 && nextChecklist.every((c) => c.done);

    onUpdateProject(project.id, { checklist: nextChecklist });

    if (!wasComplete && isNowComplete && project.autoRecreateNextYear !== false) {
      const nextYear = getNextYear(project.academicYear);
      const existsAlready = projects.some(
        (p) =>
          p.title.trim().toLowerCase() === project.title.trim().toLowerCase() &&
          p.departmentId === project.departmentId &&
          p.academicYear === nextYear
      );
      if (!existsAlready) {
        showToast(
          `Completed "${project.title}" (${project.academicYear}) — automatically recreated fresh checklist for ${nextYear}.`
        );
      }
    }
  };

  const getDraft = (projectId: string): NewStepDraft =>
    newStepDrafts[projectId] ?? EMPTY_STEP_DRAFT;

  const updateDraft = (projectId: string, patch: Partial<NewStepDraft>) => {
    setNewStepDrafts((prev) => ({
      ...prev,
      [projectId]: { ...(prev[projectId] ?? EMPTY_STEP_DRAFT), ...patch },
    }));
  };

  const addChecklistStep = (project: YearlyProject) => {
    const draft = getDraft(project.id);
    const text = draft.text.trim();
    if (!text) return;
    const newItem: YearlyChecklistItem = {
      id: generateId('yc'),
      text,
      done: false,
      dueDate: draft.dueDate || undefined,
      emailReminderEnabled: draft.dueDate ? draft.emailReminderEnabled : false,
      reminderSent: false,
    };
    onUpdateProject(project.id, {
      checklist: [...project.checklist, newItem],
    });
    setNewStepDrafts((prev) => ({ ...prev, [project.id]: EMPTY_STEP_DRAFT }));
  };

  const startStepEdit = (projectId: string, step: YearlyChecklistItem) => {
    setEditingStepKey(`${projectId}:${step.id}`);
    setEditStepText(step.text);
    setEditStepDueDate(step.dueDate || '');
    setEditStepReminder(Boolean(step.emailReminderEnabled));
  };

  const saveStepEdit = (project: YearlyProject, stepId: string) => {
    const trimmed = editStepText.trim();
    if (!trimmed) return;
    const nextChecklist = project.checklist.map((c) => {
      if (c.id !== stepId) return c;
      const dueDateChanged = (c.dueDate || '') !== editStepDueDate;
      return {
        ...c,
        text: trimmed,
        dueDate: editStepDueDate || undefined,
        emailReminderEnabled: editStepDueDate ? editStepReminder : false,
        reminderSent: dueDateChanged ? false : c.reminderSent,
      };
    });
    onUpdateProject(project.id, { checklist: nextChecklist });
    setEditingStepKey(null);
  };

  const removeChecklistStep = (project: YearlyProject, itemId: string) => {
    onUpdateProject(project.id, {
      checklist: project.checklist.filter((c) => c.id !== itemId),
    });
    if (editingStepKey === `${project.id}:${itemId}`) {
      setEditingStepKey(null);
    }
  };

  const moveChecklistStep = (
    project: YearlyProject,
    stepId: string,
    direction: 'up' | 'down'
  ) => {
    const index = project.checklist.findIndex((c) => c.id === stepId);
    if (index === -1) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= project.checklist.length) return;
    const nextChecklist = project.checklist.slice();
    const [moved] = nextChecklist.splice(index, 1);
    nextChecklist.splice(targetIndex, 0, moved);
    onUpdateProject(project.id, { checklist: nextChecklist });
  };

  const handleSendStepReminder = async (project: YearlyProject, step: YearlyChecklistItem) => {
    const key = `${project.id}:${step.id}`;
    setSendingStepKey(key);
    const res = await onSendChecklistStepReminder(project, step);
    setSendingStepKey(null);
    showToast(res.note, res.ok);
  };

  const handlePromoteStep = (project: YearlyProject, step: YearlyChecklistItem) => {
    const due = step.dueDate || today;
    onPromoteToTask({
      departmentId: project.departmentId,
      title: step.text.slice(0, 110),
      description: `From Yearly Task: ${project.title} (AY ${project.academicYear})${
        step.text.length > 110 ? `\n${step.text}` : ''
      }`,
      dueDate: due,
      dueTime: '',
      intensity: 'medium',
      status: step.done ? 'done' : 'todo',
      assignee: step.owner || project.peopleInvolved || 'Me',
      emailReminderEnabled: Boolean(step.emailReminderEnabled || defaultReminderEmail),
      reminderEmail: defaultReminderEmail,
      reminderDaysBefore: 3,
      reminderDate: subtractDaysISO(due, 3),
      isTopPriority: false,
    });
    const nextChecklist = project.checklist.map((c) =>
      c.id === step.id ? { ...c, promotedToTask: true } : c
    );
    onUpdateProject(project.id, { checklist: nextChecklist });
    const scopeLabel = getDeptName(departments, project.departmentId);
    showToast(`Promoted to ${scopeLabel} Individual Tasks.`);
  };

  const handleRollover = (project: YearlyProject) => {
    const nextYear = getNextYear(project.academicYear);
    const alreadyExists = projects.some(
      (p) =>
        p.title.trim().toLowerCase() === project.title.trim().toLowerCase() &&
        p.departmentId === project.departmentId &&
        p.academicYear === nextYear
    );
    if (alreadyExists) {
      showToast(`A checklist for "${project.title}" (${nextYear}) already exists.`, false);
      return;
    }
    onRolloverProject(project.id, nextYear);
    showToast(`Created fresh checklist for "${project.title}" (${nextYear}).`);
  };

  return (
    <div className="space-y-5">
      {/* Filter & Sort Toolbar */}
      <div className="flex flex-col gap-2.5 sm:gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
          <div
            role="group"
            aria-label="Filter yearly tasks by department"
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
                className={`flex-1 sm:flex-none rounded-md px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium text-center transition-colors whitespace-nowrap ${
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

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
            <select
              aria-label="Filter by academic year"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full sm:w-auto rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 py-2 font-mono text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="all">All Years</option>
              {filterYears.map((yr) => (
                <option key={yr} value={yr}>
                  AY {yr}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort yearly tasks"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as YearlySortOption)}
              className="w-full sm:w-auto rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="year-desc">Sort: Year (Newest)</option>
              <option value="year-asc">Sort: Year (Oldest)</option>
              <option value="month-asc">Sort: Month (Jan–Dec)</option>
              <option value="title-asc">Sort: Title (A–Z)</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex min-h-[40px] w-full lg:w-auto items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Yearly Project / Event</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
            feedback.ok
              ? 'border-teal-200 bg-teal-50 text-teal-900 dark:border-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {filteredAndSorted.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No annual projects match this department or academic year filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {filteredAndSorted.map((project) => {
            const doneCount = project.checklist.filter((c) => c.done).length;
            const totalCount = project.checklist.length;
            const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
            const nextYear = getNextYear(project.academicYear);
            const draft = getDraft(project.id);

            return (
              <article
                key={project.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 pt-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                        {getDeptName(departments, project.departmentId)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                        AY {project.academicYear}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{project.targetMonth}</span>
                      {project.isNewlyInitiated && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-indigo-600 dark:text-indigo-400">
                            Newly initiated
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(project)}
                        title="Edit yearly task details"
                        aria-label={`Edit ${project.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRollover(project)}
                        title={`Create fresh checklist for AY ${nextYear}`}
                        aria-label={`Roll over ${project.title} to ${nextYear}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(project.id)}
                        title="Delete project"
                        aria-label={`Delete ${project.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Title (full card width) */}
                  <h3 className="mt-1.5 w-full break-words text-base font-semibold text-slate-900 dark:text-slate-100">
                    {project.title}
                  </h3>

                  {/* People Involved (full card width) */}
                  <div className="mt-2 flex w-full items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="min-w-0 flex-1 break-words">
                      <span className="text-slate-400 dark:text-slate-500">People:</span>{' '}
                      {project.peopleInvolved || 'HOD and DHOD'}
                    </span>
                  </div>

                  {/* Description (full card width) */}
                  {project.notes && (
                    <p className="mt-1.5 w-full break-words text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {project.notes}
                    </p>
                  )}

                  {/* Progress line + Auto-recreate status */}
                  <div className="mt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={project.autoRecreateNextYear !== false}
                          onChange={(e) =>
                            onUpdateProject(project.id, {
                              autoRecreateNextYear: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 text-teal-600"
                        />
                        <span>Auto-recreate for {nextYear}</span>
                      </label>
                      <span className="font-mono font-medium tabular-nums">
                        {doneCount}/{totalCount} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full bg-teal-600 transition-all duration-300 dark:bg-teal-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {/* Checklist Items */}
                  <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                    {project.checklist.map((step, stepIndex) => {
                      const stepKey = `${project.id}:${step.id}`;
                      const isEditingStep = editingStepKey === stepKey;
                      const isOverdue = Boolean(step.dueDate && !step.done && step.dueDate < today);
                      const isSending = sendingStepKey === stepKey;

                      if (isEditingStep) {
                        return (
                          <li key={step.id} className="py-2.5">
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                saveStepEdit(project, step.id);
                              }}
                              className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-950"
                            >
                              <input
                                type="text"
                                required
                                value={editStepText}
                                onChange={(e) => setEditStepText(e.target.value)}
                                aria-label="Edit checklist step description"
                                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                <div className="w-44">
                                  <DatePickerField
                                    value={editStepDueDate}
                                    onChange={(val) => {
                                      setEditStepDueDate(val);
                                      if (!val) setEditStepReminder(false);
                                    }}
                                    placeholder="Due date"
                                    ariaLabel="Optional mini due date for checklist step"
                                  />
                                </div>
                                {editStepDueDate && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditStepDueDate('');
                                      setEditStepReminder(false);
                                    }}
                                    className="text-xs text-slate-500 hover:text-rose-600 dark:text-slate-400"
                                  >
                                    Clear date
                                  </button>
                                )}
                              </div>
                              {editStepDueDate && (
                                <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                                  <input
                                    type="checkbox"
                                    checked={editStepReminder}
                                    onChange={(e) => setEditStepReminder(e.target.checked)}
                                    className="h-3.5 w-3.5 rounded border-slate-300 text-teal-600"
                                  />
                                  <span>7:00 AM email reminder (3 days before due date)</span>
                                </label>
                              )}
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={stepIndex === 0}
                                    onClick={() => moveChecklistStep(project, step.id, 'up')}
                                    title="Move step up"
                                    aria-label={`Move step up: ${step.text}`}
                                    className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                  >
                                    <ArrowUp className="h-3 w-3" />
                                    <span>Up</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={stepIndex === project.checklist.length - 1}
                                    onClick={() => moveChecklistStep(project, step.id, 'down')}
                                    title="Move step down"
                                    aria-label={`Move step down: ${step.text}`}
                                    className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                  >
                                    <ArrowDown className="h-3 w-3" />
                                    <span>Down</span>
                                  </button>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingStepKey(null)}
                                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                                  >
                                    Save Step
                                  </button>
                                </div>
                              </div>
                            </form>
                          </li>
                        );
                      }

                      return (
                        <li
                          key={step.id}
                          className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-2 sm:py-2"
                        >
                          <button
                            type="button"
                            onClick={() => toggleChecklistItem(project, step.id)}
                            className="flex min-h-[32px] w-full sm:flex-1 items-start gap-2.5 text-left"
                          >
                            <span
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                step.done
                                  ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-500'
                                  : 'border-slate-300 text-transparent dark:border-slate-600'
                              }`}
                            >
                              <Check className="h-3 w-3" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span
                                className={`block break-words text-sm ${
                                  step.done
                                    ? 'line-through text-slate-400 dark:text-slate-500'
                                    : 'text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {step.text}
                              </span>
                              {(step.dueDate || step.reminderSent || step.promotedToTask) && (
                                <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                  {step.dueDate && (
                                    <span
                                      className={`font-mono tabular-nums ${
                                        isOverdue
                                          ? 'font-semibold text-rose-600 dark:text-rose-400'
                                          : 'text-slate-500 dark:text-slate-400'
                                      }`}
                                    >
                                      Due {formatShortDate(step.dueDate)}
                                    </span>
                                  )}
                                  {step.dueDate && step.emailReminderEnabled && !step.reminderSent && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="inline-flex items-center gap-0.5 text-teal-700 dark:text-teal-400">
                                        <Bell className="h-2.5 w-2.5" />
                                        <span>
                                          Alert {formatDayMonth(subtractDaysISO(step.dueDate, 3))} · 7am
                                        </span>
                                      </span>
                                    </>
                                  )}
                                  {step.reminderSent && (
                                    <>
                                      {step.dueDate && <span aria-hidden="true">·</span>}
                                      <span className="text-teal-700 dark:text-teal-400">
                                        {step.done || !step.emailReminderEnabled
                                          ? 'Reminder sent'
                                          : 'Alert sent · repeats 7am'}
                                      </span>
                                    </>
                                  )}
                                  {step.promotedToTask && (
                                    <>
                                      {(step.dueDate || step.reminderSent) && (
                                        <span aria-hidden="true">·</span>
                                      )}
                                      <span className="font-medium text-indigo-600 dark:text-indigo-400">
                                        Promoted to task
                                      </span>
                                    </>
                                  )}
                                </span>
                              )}
                            </span>
                          </button>

                          <div className="flex items-center justify-between gap-2 pl-6.5 sm:pl-0 sm:justify-end sm:gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handlePromoteStep(project, step)}
                              title="Create an Individual Task from this checklist step"
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                            >
                              <ArrowUpRight className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                              <span>Make Task</span>
                            </button>
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => startStepEdit(project.id, step)}
                                title="Edit step or set optional due date"
                                aria-label={`Edit step: ${step.text}`}
                                className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isSending}
                                onClick={() => void handleSendStepReminder(project, step)}
                                title="Send push email reminder for this step"
                                aria-label={`Send email reminder for step: ${step.text}`}
                                className={`flex h-7 w-7 items-center justify-center rounded transition-colors ${
                                  step.reminderSent
                                    ? 'text-teal-600 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950/40'
                                    : 'text-slate-400 hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-300'
                                }`}
                              >
                                <Mail
                                  className={`h-3.5 w-3.5 ${isSending ? 'animate-pulse' : ''}`}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeChecklistStep(project, step.id)}
                                title="Remove step"
                                aria-label="Remove checklist step"
                                className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:text-rose-600"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Add Step Inline (with optional mini due date & 7am alert) */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addChecklistStep(project);
                  }}
                  className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={draft.text}
                      onChange={(e) => updateDraft(project.id, { text: e.target.value })}
                      placeholder="Add checklist step..."
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft(project.id, {
                          showDateOptions: !draft.showDateOptions,
                        })
                      }
                      title="Set optional mini due date & email reminder"
                      aria-label="Toggle optional mini due date"
                      aria-expanded={draft.showDateOptions}
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                        draft.dueDate || draft.showDateOptions
                          ? 'border-teal-500 bg-teal-50 text-teal-700 dark:border-teal-600 dark:bg-teal-950/60 dark:text-teal-300'
                          : 'border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="submit"
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add</span>
                    </button>
                  </div>

                  {draft.showDateOptions && (
                    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="w-44">
                        <DatePickerField
                          value={draft.dueDate}
                          onChange={(val) =>
                            updateDraft(project.id, {
                              dueDate: val,
                              emailReminderEnabled: val ? draft.emailReminderEnabled : false,
                            })
                          }
                          placeholder="Due date"
                          ariaLabel="Optional mini due date for new step"
                        />
                      </div>
                      {draft.dueDate && (
                        <>
                          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={draft.emailReminderEnabled}
                              onChange={(e) =>
                                updateDraft(project.id, {
                                  emailReminderEnabled: e.target.checked,
                                })
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 text-teal-600"
                            />
                            <span>7:00 AM alert (3d prior)</span>
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(project.id, {
                                dueDate: '',
                                emailReminderEnabled: false,
                              })
                            }
                            className="text-xs text-slate-400 hover:text-rose-600"
                          >
                            Clear
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </form>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Yearly Project Modal */}
      {showProjectModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveProject}
            className="my-auto w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingProjectId
                  ? 'Edit Yearly Task'
                  : 'Add Yearly Task'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowProjectModal(false);
                  setEditingProjectId(null);
                }}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Project / Event Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Annual Autism Awareness Week & Parent Open House"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Department / Scope
                  </label>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value as ScopeId)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="shared">General / Both</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Academic Year
                  </label>
                  <select
                    aria-label="Academic Year"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {dropdownYears.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Target Month / Term
                  </label>
                  <input
                    type="text"
                    value={targetMonth}
                    onChange={(e) => setTargetMonth(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  People Involved
                </label>
                <input
                  type="text"
                  value={peopleInvolved}
                  onChange={(e) => setPeopleInvolved(e.target.value)}
                  placeholder="HOD and DHOD, teachers, allied health..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Overview Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional details"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Checklist Steps (optional mini due date &amp; 7:00 AM alert)
                  </label>
                  <button
                    type="button"
                    onClick={addModalStepRow}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add Step</span>
                  </button>
                </div>

                <div className="mt-2 space-y-2">
                  {modalSteps.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 px-3 py-3 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      No checklist steps yet. Click Add Step to add one.
                    </p>
                  ) : (
                    modalSteps.map((step, index) => (
                      <div
                        key={step.id}
                        className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2 sm:flex-row sm:items-center dark:border-slate-700 dark:bg-slate-950/60"
                      >
                        <input
                          type="text"
                          value={step.text}
                          onChange={(e) =>
                            updateModalStep(step.id, { text: e.target.value })
                          }
                          placeholder={step.placeholder || `Step ${index + 1} description...`}
                          aria-label={`Checklist step ${index + 1} description`}
                          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />

                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="w-44">
                            <DatePickerField
                              value={step.dueDate}
                              onChange={(val) =>
                                updateModalStep(step.id, {
                                  dueDate: val,
                                  emailReminderEnabled: val ? step.emailReminderEnabled : false,
                                })
                              }
                              placeholder="Due date"
                              ariaLabel={`Optional due date for step ${index + 1}`}
                              align="right"
                            />
                          </div>

                          {step.dueDate && (
                            <button
                              type="button"
                              onClick={() =>
                                updateModalStep(step.id, {
                                  emailReminderEnabled: !step.emailReminderEnabled,
                                })
                              }
                              aria-pressed={step.emailReminderEnabled}
                              title={
                                step.emailReminderEnabled
                                  ? '7:00 AM email alert enabled (3 days before due date) — click to disable'
                                  : 'Enable 7:00 AM email alert (3 days before due date)'
                              }
                              className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                step.emailReminderEnabled
                                  ? 'border-teal-500 bg-teal-50 text-teal-700 dark:border-teal-600 dark:bg-teal-950/70 dark:text-teal-300'
                                  : 'border-slate-200 bg-white text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
                              }`}
                            >
                              <Bell className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {editingProjectId && (
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={index === 0}
                                onClick={() => moveModalStepRow(index, 'up')}
                                title="Move step up"
                                aria-label={`Move step ${index + 1} up`}
                                className="flex h-[34px] w-[30px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-35 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={index === modalSteps.length - 1}
                                onClick={() => moveModalStepRow(index, 'down')}
                                title="Move step down"
                                aria-label={`Move step ${index + 1} down`}
                                className="flex h-[34px] w-[30px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-35 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => removeModalStepRow(step.id)}
                            title="Remove step"
                            aria-label={`Remove step ${index + 1}`}
                            className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Leave due dates blank for steps without deadlines. When a date is set, tap the
                  bell icon to schedule a 7:00 AM email alert (3 days before).
                </p>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={autoRecreateNextYear}
                    onChange={(e) => setAutoRecreateNextYear(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-600"
                  />
                  <span>
                    Auto-recreate fresh checklist for the following year ({getNextYear(academicYear)})
                  </span>
                </label>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isNewlyInitiated}
                    onChange={(e) => setIsNewlyInitiated(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-600"
                  />
                  <span>Mark as newly initiated project/event (builds reusable yearly template)</span>
                </label>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowProjectModal(false);
                  setEditingProjectId(null);
                }}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                {editingProjectId ? 'Save Changes' : 'Save Yearly Task'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
