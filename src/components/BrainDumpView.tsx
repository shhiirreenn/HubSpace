import { ArrowUpRight, Edit3, Plus, Trash2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type {
  BrainDumpCategory,
  BrainDumpItem,
  DepartmentConfig,
  ScopeId,
  TaskItem,
} from '../types';
import {
  formatShortDate,
  getDeptName,
  normalizeToISODate,
  subtractDaysISO,
  todayISO,
} from '../utils/workspace';

interface BrainDumpViewProps {
  departments: [DepartmentConfig, DepartmentConfig];
  items: BrainDumpItem[];
  defaultReminderEmail: string;
  onAddItem: (
    input: Omit<BrainDumpItem, 'id' | 'createdAt' | 'updatedAt' | 'promotedToTask'>
  ) => void;
  onUpdateItem: (id: string, patch: Partial<BrainDumpItem>) => void;
  onDeleteItem: (id: string) => void;
  onPromoteToTask: (
    input: Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt' | 'reminderSent'>
  ) => void;
}

const CATEGORY_LABELS: Record<BrainDumpCategory, string> = {
  agenda: 'Next Department Meeting Agenda',
  idea: 'Ideas & Initiatives',
  reflection: 'Quick Notes & Reflections',
};

export const BrainDumpView: React.FC<BrainDumpViewProps> = ({
  departments,
  items,
  defaultReminderEmail,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onPromoteToTask,
}) => {
  const currentYearStr = String(new Date().getFullYear());
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<BrainDumpCategory>('agenda');
  const [departmentId, setDepartmentId] = useState<ScopeId>('shared');
  const [filterCat, setFilterCat] = useState<'all' | BrainDumpCategory>('all');
  const [filterDept, setFilterDept] = useState<'all' | ScopeId>('all');
  const [yearFilter, setYearFilter] = useState<string>(currentYearStr);
  const [toast, setToast] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState<BrainDumpCategory>('agenda');
  const [editDepartmentId, setEditDepartmentId] = useState<ScopeId>('shared');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    onAddItem({
      departmentId,
      category,
      content: content.trim(),
    });
    setContent('');
  };

  const handlePromote = (item: BrainDumpItem) => {
    const due = todayISO();
    onPromoteToTask({
      departmentId: item.departmentId,
      title: item.content.slice(0, 110),
      description: item.content.length > 110 ? item.content : '',
      dueDate: due,
      dueTime: '',
      intensity: 'medium',
      status: 'todo',
      assignee: 'HoD',
      emailReminderEnabled: Boolean(defaultReminderEmail),
      reminderEmail: defaultReminderEmail,
      reminderDaysBefore: 3,
      reminderDate: subtractDaysISO(due, 3),
      isTopPriority: false,
    });
    onUpdateItem(item.id, { promotedToTask: true });
    const scopeLabel = getDeptName(departments, item.departmentId);
    setToast(`Promoted to ${scopeLabel} tasks.`);
    setTimeout(() => setToast(''), 3500);
  };

  const startEdit = (item: BrainDumpItem) => {
    setEditingId(item.id);
    setEditContent(item.content);
    setEditCategory(item.category);
    setEditDepartmentId(item.departmentId);
  };

  const saveEdit = (e: React.FormEvent, itemId: string) => {
    e.preventDefault();
    const trimmed = editContent.trim();
    if (!trimmed) return;
    onUpdateItem(itemId, {
      content: trimmed,
      category: editCategory,
      departmentId: editDepartmentId,
    });
    setEditingId(null);
    setToast('Note updated.');
    setTimeout(() => setToast(''), 3000);
  };

  const getItemYear = (item: BrainDumpItem): string => {
    const iso = normalizeToISODate(item.createdAt || item.updatedAt);
    return iso ? iso.slice(0, 4) : currentYearStr;
  };

  const filterYears = useMemo(() => {
    const set = new Set<string>([currentYearStr]);
    for (const item of items) {
      const yr = getItemYear(item);
      if (yr) set.add(yr);
    }
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [items, currentYearStr]);

  const visibleItems = items.filter((i) => {
    if (filterCat !== 'all' && i.category !== filterCat) return false;
    if (filterDept !== 'all' && i.departmentId !== filterDept) return false;
    if (yearFilter !== 'all' && getItemYear(i) !== yearFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Fast Capture Box */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Brain Dump & Meeting Agenda Scratchpad
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Capture ideas between classroom observations or queue items for your next department meeting
          </p>
        </div>

        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Jot down an idea, teacher concern, IEP observation, or next meeting agenda topic..."
          className="mt-4 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value as BrainDumpCategory)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="agenda">Next Meeting Agenda</option>
              <option value="idea">Idea / Initiative</option>
              <option value="reflection">Quick Note / Reflection</option>
            </select>

            <select
              aria-label="Department or Scope"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value as ScopeId)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="shared">General School / Both Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Capture Note</span>
          </button>
        </div>
      </form>

      {toast && (
        <div
          role="status"
          className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900 dark:border-teal-900 dark:bg-teal-950/60 dark:text-teal-200"
        >
          {toast}
        </div>
      )}

      {/* Filter Bars (category line + department line, equal width & aligned columns) + Year filter */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-start lg:justify-between">
        <div className="w-full space-y-2 lg:max-w-xl">
          <div className="grid w-full grid-cols-4 gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
            {(
              [
                ['all', 'All', 'All Notes'],
                ['agenda', 'Agenda', 'Meeting Agenda'],
                ['idea', 'Ideas', 'Ideas'],
                ['reflection', 'Reflections', 'Reflections'],
              ] as const
            ).map(([key, mobileLabel, desktopLabel]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterCat(key)}
                className={`rounded-md px-1.5 sm:px-3 py-1.5 text-center text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap truncate ${
                  filterCat === key
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <span className="sm:hidden">{mobileLabel}</span>
                <span className="hidden sm:inline">{desktopLabel}</span>
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Filter notes by department"
            className="grid w-full grid-cols-4 gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800"
          >
            {(
              [
                ['all', 'All', 'All', 'All departments'],
                ['dept-a', departments[0].code, departments[0].code, departments[0].name],
                ['dept-b', departments[1].code, departments[1].code, departments[1].name],
                ['shared', 'General/Both', 'General / Both', 'General School / Both Departments'],
              ] as const
            ).map(([key, mobileLabel, desktopLabel, titleText]) => (
              <button
                key={key}
                type="button"
                title={titleText}
                onClick={() => setFilterDept(key)}
                className={`rounded-md px-1.5 sm:px-3 py-1.5 text-center text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap truncate ${
                  filterDept === key
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <span className="sm:hidden">{mobileLabel}</span>
                <span className="hidden sm:inline">{desktopLabel}</span>
              </button>
            ))}
          </div>
        </div>

        <select
          aria-label="Filter brain dump notes by year"
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="w-full sm:w-auto shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <option value="all">All Years</option>
          {filterYears.map((yr) => (
            <option key={yr} value={yr}>
              {yr}
            </option>
          ))}
        </select>
      </div>

      {/* Captured Items List */}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {visibleItems.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No notes captured in this view yet.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleItems.map((item) => {
              const isEditing = editingId === item.id;
              if (isEditing) {
                return (
                  <li key={item.id} className="p-4">
                    <form onSubmit={(e) => saveEdit(e, item.id)} className="space-y-3">
                      <textarea
                        rows={3}
                        required
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        aria-label="Edit note content"
                        className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label="Edit note category"
                            value={editCategory}
                            onChange={(e) =>
                              setEditCategory(e.target.value as BrainDumpCategory)
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                          >
                            <option value="agenda">Next Meeting Agenda</option>
                            <option value="idea">Idea / Initiative</option>
                            <option value="reflection">Quick Note / Reflection</option>
                          </select>
                          <select
                            aria-label="Edit note department or scope"
                            value={editDepartmentId}
                            onChange={(e) =>
                              setEditDepartmentId(e.target.value as ScopeId)
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                          >
                            <option value="shared">General School / Both Departments</option>
                            {departments.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.code} — {d.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    </form>
                  </li>
                );
              }

              const capturedDate = normalizeToISODate(item.createdAt || item.updatedAt);

              return (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                        {getDeptName(departments, item.departmentId)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{CATEGORY_LABELS[item.category]}</span>
                      {capturedDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatShortDate(capturedDate)}
                          </span>
                        </>
                      )}
                      {item.promotedToTask && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-indigo-600 dark:text-indigo-400">
                            Promoted to task
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-900 dark:text-slate-100">
                      {item.content}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePromote(item)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                      <span>Make Task</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      title="Edit note"
                      aria-label="Edit brain dump note"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      title="Delete note"
                      aria-label="Delete brain dump note"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
