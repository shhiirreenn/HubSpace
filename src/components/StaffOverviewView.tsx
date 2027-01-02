import {
  ArrowUpRight,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type {
  DepartmentConfig,
  DepartmentId,
  StaffAdopterType,
  StaffMember,
  StaffWinCategory,
  StaffWinEntry,
  TaskItem,
  VroomStyle,
} from '../types';
import {
  ADOPTER_PROFILES,
  getAdopterMeta,
  getVroomMeta,
  STAFF_COMMITTEES,
  STAFF_REFLECT_PROMPTS,
  STAFF_STRENGTHS,
  VROOM_STYLES,
  WIN_CATEGORIES,
  type ReflectionPrompt,
} from '../utils/staffFramework';
import {
  formatShortDate,
  generateId,
  subtractDaysISO,
  todayISO,
} from '../utils/workspace';
import { DatePickerField } from './DatePickerField';
import { StaffDepartmentView } from './StaffDepartmentView';
import { StaffDiagnosisView } from './StaffDiagnosisView';

interface StaffOverviewViewProps {
  departments: [DepartmentConfig, DepartmentConfig];
  staffProfiles: StaffMember[];
  defaultReminderEmail: string;
  onAddStaff: (input: Omit<StaffMember, 'id' | 'createdAt' | 'updatedAt'>) => StaffMember;
  onUpdateStaff: (id: string, patch: Partial<StaffMember>) => void;
  onDeleteStaff: (id: string) => void;
  onPromoteToTask: (
    input: Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt' | 'reminderSent'>
  ) => void;
}

type StaffSubTab = 'profiles' | 'department' | 'diagnosis';
type DeptScope = DepartmentId | 'all';

interface WinDraft {
  date: string;
  text: string;
  category: StaffWinCategory;
  acknowledged: boolean;
}

const createEmptyWinDraft = (): WinDraft => ({
  date: todayISO(),
  text: '',
  category: 'student-impact',
  acknowledged: true,
});

/**
 * Streamlined inline "? Reflect" pill button + compact expandable coaching drawer.
 * Takes zero vertical space until tapped, keeping cards clean while preserving the
 * reflection questions as a quick memory aid.
 */
const ReflectToggle: React.FC<{
  prompt: ReflectionPrompt;
  isOpen: boolean;
  onToggle: () => void;
}> = ({ prompt, isOpen, onToggle }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-expanded={isOpen}
    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${
      isOpen
        ? 'border-teal-500 bg-teal-50 text-teal-700 dark:border-teal-600 dark:bg-teal-950/60 dark:text-teal-300'
        : 'border-slate-200 bg-white text-slate-500 hover:border-teal-400 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-teal-300'
    }`}
  >
    <HelpCircle className="h-3 w-3" />
    <span>Reflect</span>
  </button>
);

const ReflectBox: React.FC<{ prompt: ReflectionPrompt; onClose: () => void }> = ({
  prompt,
  onClose,
}) => (
  <div className="mt-2 rounded-lg border border-teal-200/80 bg-teal-50/50 p-3 text-xs leading-relaxed text-slate-700 dark:border-teal-900/70 dark:bg-teal-950/30 dark:text-slate-300">
    <div className="flex items-start justify-between gap-2">
      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
        {prompt.title}
      </span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close reflection guide"
        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
    <p className="mt-1 text-slate-600 dark:text-slate-300">{prompt.intro}</p>
    <ul className="mt-2 space-y-1.5">
      {prompt.questions.map(([q, detail], idx) => (
        <li key={idx}>
          <strong className="text-teal-800 dark:text-teal-300">{q}</strong> {detail}
        </li>
      ))}
    </ul>
    <div className="mt-2.5 rounded-md border border-teal-200/70 bg-white/80 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-teal-900/60 dark:bg-slate-900/70 dark:text-slate-300">
      <span className="font-semibold text-teal-700 dark:text-teal-400">Takeaway: </span>
      {prompt.takeaway}
    </div>
  </div>
);

/**
 * Compact tag selector: displays chosen pills + a clean collapsible preset picker
 * instead of dumping 20+ buttons onto every card.
 */
const CompactTagPicker: React.FC<{
  label: string;
  selected: string[];
  presets: readonly string[];
  customItems?: string[];
  allowCustom?: boolean;
  onChangeSelected: (next: string[]) => void;
  onChangeCustom?: (next: string[]) => void;
}> = ({
  label,
  selected,
  presets,
  customItems = [],
  allowCustom = false,
  onChangeSelected,
  onChangeCustom,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState('');

  const togglePreset = (item: string) => {
    if (selected.includes(item)) {
      onChangeSelected(selected.filter((x) => x !== item));
    } else {
      onChangeSelected([...selected, item]);
    }
  };

  const handleAddCustom = () => {
    const clean = customDraft.trim();
    if (!clean || !onChangeCustom) return;
    if (!customItems.includes(clean)) {
      onChangeCustom([...customItems, clean]);
    }
    setCustomDraft('');
  };

  const totalCount = selected.length + customItems.length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
          {label}{' '}
          <span className="font-mono text-[11px] text-slate-400">({totalCount})</span>
        </span>
        <button
          type="button"
          onClick={() => setPickerOpen((o) => !o)}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <span>{pickerOpen ? 'Done' : '+ Pick'}</span>
          {pickerOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>

      {/* Selected pills */}
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {totalCount === 0 && !pickerOpen && (
          <span className="text-xs text-slate-400 dark:text-slate-500">None selected</span>
        )}
        {selected.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-medium text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
          >
            <span>{item}</span>
            <button
              type="button"
              onClick={() => togglePreset(item)}
              aria-label={`Remove ${item}`}
              className="text-teal-600/70 hover:text-teal-900 dark:text-teal-400 dark:hover:text-teal-200"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {customItems.map((item) => (
          <span
            key={`custom-${item}`}
            className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
          >
            <span>{item}</span>
            {onChangeCustom && (
              <button
                type="button"
                onClick={() => onChangeCustom(customItems.filter((c) => c !== item))}
                aria-label={`Remove ${item}`}
                className="text-indigo-600/70 hover:text-indigo-900 dark:text-indigo-400"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </span>
        ))}
      </div>

      {/* Collapsible preset selector */}
      {pickerOpen && (
        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-700 dark:bg-slate-950/60">
          <div className="flex flex-wrap gap-1.5">
            {presets.map((preset) => {
              const active = selected.includes(preset);
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => togglePreset(preset)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                    active
                      ? 'border-teal-600 bg-teal-600 font-medium text-white dark:border-teal-500 dark:bg-teal-600'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>

          {allowCustom && onChangeCustom && (
            <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-200 pt-2.5 dark:border-slate-800">
              <input
                type="text"
                value={customDraft}
                onChange={(e) => setCustomDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustom();
                  }
                }}
                placeholder="Add custom committee or role..."
                className="flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleAddCustom}
                className="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                Add
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const StaffOverviewView: React.FC<StaffOverviewViewProps> = ({
  departments,
  staffProfiles,
  defaultReminderEmail,
  onAddStaff,
  onUpdateStaff,
  onDeleteStaff,
  onPromoteToTask,
}) => {
  const [deptScope, setDeptScope] = useState<DeptScope>('dept-a');
  const [subTab, setSubTab] = useState<StaffSubTab>('profiles');
  const [search, setSearch] = useState('');
  const [winYearFilter, setWinYearFilter] = useState<string>('all');
  const [showRogersGuide, setShowRogersGuide] = useState(false);

  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});
  const [quickWinOpenIds, setQuickWinOpenIds] = useState<Record<string, boolean>>({});
  const [winDrafts, setWinDrafts] = useState<Record<string, WinDraft>>({});
  const [openReflectKeys, setOpenReflectKeys] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  // Quick Add Staff Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newDept, setNewDept] = useState<DepartmentId>('dept-a');
  const [newAdopter, setNewAdopter] = useState<StaffAdopterType>('early_maj');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const toggleReflect = (key: string) => {
    setOpenReflectKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const deptScopedStaff = useMemo(() => {
    if (deptScope === 'all') return staffProfiles;
    return staffProfiles.filter((s) => s.departmentId === deptScope);
  }, [staffProfiles, deptScope]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return deptScopedStaff;
    return deptScopedStaff.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q) ||
        s.task.toLowerCase().includes(q) ||
        s.wins.some((w) => w.text.toLowerCase().includes(q)) ||
        s.strengths.some((st) => st.toLowerCase().includes(q))
    );
  }, [deptScopedStaff, search]);

  const availableWinYears = useMemo(() => {
    const set = new Set<string>([String(new Date().getFullYear())]);
    for (const s of staffProfiles) {
      for (const w of s.wins) {
        if (w.date && /^\d{4}/.test(w.date)) set.add(w.date.slice(0, 4));
      }
    }
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [staffProfiles]);

  const scopeLabel = useMemo(() => {
    if (deptScope === 'all') return 'Both Departments';
    const d = departments.find((x) => x.id === deptScope);
    return d ? `${d.code} — ${d.name}` : deptScope;
  }, [deptScope, departments]);

  const deptCounts = useMemo(
    () => ({
      'dept-a': staffProfiles.filter((s) => s.departmentId === 'dept-a').length,
      'dept-b': staffProfiles.filter((s) => s.departmentId === 'dept-b').length,
      all: staffProfiles.length,
    }),
    [staffProfiles]
  );

  const openAddStaffModal = () => {
    setNewName('');
    setNewRole('');
    setNewDept(deptScope === 'dept-b' ? 'dept-b' : 'dept-a');
    setNewAdopter('early_maj');
    setShowAddModal(true);
  };

  const handleCreateStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created = onAddStaff({
      departmentId: newDept,
      name: newName.trim(),
      role: newRole.trim(),
      adopterType: newAdopter,
      teachHrs: 20,
      devHrs: 1,
      committees: [],
      customComms: [],
      cluster: '',
      adhoc: '',
      strengths: [],
      interests: '',
      emerging: '',
      wins: [],
      challenge: '',
      devRes: '',
      connector: 'no',
      externalTie: '',
      resilience: 3,
      autoPref: 3,
      netBreadth: 3,
      task: '',
      rationale: '',
      vroomChoice: 'CII',
    });
    setShowAddModal(false);
    setDeptScope((prev) => (prev === 'all' ? 'all' : newDept));
    setSubTab('profiles');
    setExpandedCardIds((prev) => ({ ...prev, [created.id]: true }));
    showToast(`Added ${created.name} to ${departments.find((d) => d.id === newDept)?.code}.`);
  };

  const getWinDraft = (staffId: string): WinDraft =>
    winDrafts[staffId] ?? createEmptyWinDraft();

  const updateWinDraft = (staffId: string, patch: Partial<WinDraft>) => {
    setWinDrafts((prev) => ({
      ...prev,
      [staffId]: { ...(prev[staffId] ?? createEmptyWinDraft()), ...patch },
    }));
  };

  const handleAddWin = (member: StaffMember) => {
    const draft = getWinDraft(member.id);
    const text = draft.text.trim();
    if (!text) return;
    const entry: StaffWinEntry = {
      id: generateId('win'),
      date: draft.date || todayISO(),
      text,
      category: draft.category,
      acknowledged: draft.acknowledged,
    };
    onUpdateStaff(member.id, { wins: [entry, ...member.wins] });
    setWinDrafts((prev) => ({ ...prev, [member.id]: createEmptyWinDraft() }));
    setQuickWinOpenIds((prev) => ({ ...prev, [member.id]: false }));
    showToast(`Logged win for ${member.name || 'staff member'}.`);
  };

  const handleToggleWinAcknowledged = (member: StaffMember, winId: string) => {
    onUpdateStaff(member.id, {
      wins: member.wins.map((w) =>
        w.id === winId ? { ...w, acknowledged: !w.acknowledged } : w
      ),
    });
  };

  const handleDeleteWin = (member: StaffMember, winId: string) => {
    onUpdateStaff(member.id, {
      wins: member.wins.filter((w) => w.id !== winId),
    });
  };

  const handlePromoteDelegation = (member: StaffMember) => {
    const taskTitle = member.task.trim();
    if (!taskTitle) return;
    const due = todayISO();
    onPromoteToTask({
      departmentId: member.departmentId,
      title: taskTitle.slice(0, 110),
      description: [
        `Delegated to: ${member.name || 'Staff Member'} (${member.vroomChoice})`,
        member.rationale.trim() ? `Rationale: ${member.rationale.trim()}` : '',
        taskTitle.length > 110 ? taskTitle : '',
      ]
        .filter(Boolean)
        .join('\n'),
      dueDate: due,
      dueTime: '',
      intensity: 'medium',
      status: 'todo',
      assignee: member.name || 'Staff',
      emailReminderEnabled: Boolean(defaultReminderEmail),
      reminderEmail: defaultReminderEmail,
      reminderDaysBefore: 3,
      reminderDate: subtractDaysISO(due, 3),
      isTopPriority: false,
    });
    showToast(`Added delegated task for ${member.name} to Individual Tasks.`);
  };

  const jumpToStaffProfile = (staffId: string) => {
    setSubTab('profiles');
    setExpandedCardIds((prev) => ({ ...prev, [staffId]: true }));
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar: Department Switcher + Sub-View Tabs + Actions */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Department Switcher (1 per department + All) */}
          <div
            role="group"
            aria-label="Filter staff by department"
            className="flex w-full sm:w-fit flex-nowrap items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          >
            {(
              [
                ['dept-a', departments[0].code, `${departments[0].code} (${deptCounts['dept-a']})`, departments[0].name],
                ['dept-b', departments[1].code, `${departments[1].code} (${deptCounts['dept-b']})`, departments[1].name],
                ['all', 'All', `All Staff (${deptCounts.all})`, 'Both departments combined'],
              ] as const
            ).map(([key, mobileLabel, desktopLabel, titleText]) => (
              <button
                key={key}
                type="button"
                title={titleText}
                onClick={() => setDeptScope(key)}
                className={`flex-1 sm:flex-none rounded-md px-3 py-1.5 text-center text-xs font-medium transition-colors whitespace-nowrap ${
                  deptScope === key
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <span className="sm:hidden">
                  {mobileLabel} ({deptCounts[key]})
                </span>
                <span className="hidden sm:inline">{desktopLabel}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRogersGuide((v) => !v)}
              aria-expanded={showRogersGuide}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                showRogersGuide
                  ? 'border-teal-500 bg-teal-50 text-teal-700 dark:border-teal-600 dark:bg-teal-950/60 dark:text-teal-300'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Framework Guide</span>
            </button>
            <button
              type="button"
              onClick={openAddStaffModal}
              className="inline-flex min-h-[38px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Staff</span>
            </button>
          </div>
        </div>

        {/* Sub-view switcher + Search/Year Filter */}
        <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div
            role="tablist"
            aria-label="Staff overview sections"
            className="grid w-full grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 sm:w-fit dark:bg-slate-800"
          >
            {(
              [
                ['profiles', 'Profiles', 'Profiles & Wins'],
                ['department', 'Dept View', 'Department View'],
                ['diagnosis', 'Diagnosis', 'Diagnosis'],
              ] as const
            ).map(([key, mobileLabel, desktopLabel]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={subTab === key}
                onClick={() => setSubTab(key)}
                className={`rounded-md px-2 sm:px-3 py-1.5 text-center text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap truncate ${
                  subTab === key
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <span className="sm:hidden">{mobileLabel}</span>
                <span className="hidden sm:inline">{desktopLabel}</span>
              </button>
            ))}
          </div>

          {subTab === 'profiles' && (
            <div className="flex flex-1 flex-col gap-2 sm:max-w-md sm:flex-row sm:items-center sm:justify-end">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search staff, wins, strengths..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <select
                aria-label="Filter wins by year"
                value={winYearFilter}
                onChange={(e) => setWinYearFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="all">All Win Years</option>
                {availableWinYears.map((yr) => (
                  <option key={yr} value={yr}>
                    Wins: {yr}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Collapsible Combined Framework Guide: Rogers Profiles + Diagnosis Scores & Vroom-Yetton */}
        {showRogersGuide && (
          <div className="space-y-4 border-t border-slate-100 pt-3.5 dark:border-slate-800">
            {/* Part 1: Rogers' Adoption Profiles */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Rogers&apos; Adoption Profiles
                </h3>
                <button
                  type="button"
                  onClick={() => setShowRogersGuide(false)}
                  aria-label="Close framework guide"
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {ADOPTER_PROFILES.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${a.badgeClass}`}
                    >
                      {a.label}
                    </span>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                      {a.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Part 2: Plain-English Diagnosis Scores & Vroom-Yetton Guide */}
            <div className="space-y-3 border-t border-slate-100 pt-3.5 dark:border-slate-800">
              <div>
                <h3 className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  How to Read the Diagnosis Tab
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  The Diagnosis tab checks how well your delegation plan fits each teacher — and
                  flags where someone may be overloaded, under-supported, or given the wrong level of
                  autonomy. Every score runs from <strong>0 to 100</strong>:
                </p>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1 text-teal-800 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300">
                    <strong className="font-mono">70–100</strong> · Strong readiness / good fit
                  </span>
                  <span className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                    <strong className="font-mono">45–69</strong> · Moderate (1–2 gaps to watch)
                  </span>
                  <span className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                    <strong className="font-mono">0–44</strong> · Low (adjust support, load, or style first)
                  </span>
                </div>
              </div>

              {/* Rec. vs Chosen (Vroom-Yetton Styles) */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Rec. vs Chosen — Vroom-Yetton Delegation Style
                </div>
                <ul className="mt-1.5 space-y-1">
                  <li>
                    <strong className="font-mono text-slate-800 dark:text-slate-100">AI / AII (Directive):</strong>{' '}
                    You decide with clear structure and direction.
                  </li>
                  <li>
                    <strong className="font-mono text-slate-800 dark:text-slate-100">CI / CII (Consultative):</strong>{' '}
                    You consult them (1-on-1 or as a group), then decide.
                  </li>
                  <li>
                    <strong className="font-mono text-slate-800 dark:text-slate-100">GII (Delegative):</strong>{' '}
                    You hand over ownership and back their decision.
                  </li>
                </ul>
                <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <strong>Rec.</strong> is the style suggested by the teacher&apos;s readiness (
                  <span className="font-mono">≥75 → GII</span>,{' '}
                  <span className="font-mono">58–74 → CII</span>,{' '}
                  <span className="font-mono">40–57 → CI</span>,{' '}
                  <span className="font-mono">&lt;40 → AII</span>). If{' '}
                  <strong className="text-amber-700 dark:text-amber-400">Chosen is amber</strong>,
                  your selected style does not match their recommended readiness level yet.
                </p>
              </div>

              {/* 4 Scores in Plain Language */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="font-semibold text-teal-700 dark:text-teal-400">
                    Vroom — Autonomy Readiness &amp; Style Fit
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                    How ready this teacher is for independence — combining their{' '}
                    <strong>Autonomy slider</strong>, <strong>Rogers profile</strong>,{' '}
                    <strong>teaching load (&lt;22h/wk)</strong>, and <strong>≥3 strengths</strong>,
                    plus a bonus (<span className="font-mono">+14</span>) when your chosen style
                    matches their readiness (or <span className="font-mono">−6</span> if 3+ steps
                    off).
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="font-semibold text-teal-700 dark:text-teal-400">
                    Fit — Task-to-Strength Match
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                    Checks whether the <strong>Task to Delegate</strong> actually builds on what
                    they are already good at, rather than random admin work. Scores points for
                    matching their <strong>Strengths</strong> (
                    <span className="font-mono">+22</span> per match), naming an{' '}
                    <strong>Emerging Competency</strong> (<span className="font-mono">+14</span>),
                    and writing a <strong>Rationale</strong> (<span className="font-mono">+12</span>
                    ).
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="font-semibold text-teal-700 dark:text-teal-400">
                    Prog — Motivation &amp; Momentum (Progress Principle)
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                    Checks if conditions are in place for meaningful progress: at least{' '}
                    <strong>1 Win logged</strong> (<span className="font-mono">+28</span>),{' '}
                    <strong>≥2 Strengths</strong> (<span className="font-mono">+22</span>),{' '}
                    <strong>Dev Time ≥1h/wk</strong> (<span className="font-mono">+14</span>),{' '}
                    <strong>Teaching ≤20h/wk</strong> (<span className="font-mono">+14</span>), and
                    noting their <strong>Current Challenge</strong> (
                    <span className="font-mono">+10</span>).
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="font-semibold text-teal-700 dark:text-teal-400">
                    Res — Resilience &amp; Capacity Buffer
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                    Estimates how much extra stretch they can absorb without burning out: their{' '}
                    <strong>Resilience slider</strong> (up to <span className="font-mono">+70</span>
                    ), a <strong>Win logged</strong> (<span className="font-mono">+16</span>),{' '}
                    <strong>Committees in a healthy range (1–3 roles)</strong> (
                    <span className="font-mono">+12</span>), and{' '}
                    <strong>Teaching ≤22h/wk</strong> (<span className="font-mono">+12</span>).
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-teal-200/70 bg-teal-50/40 px-3 py-2 text-xs leading-relaxed text-slate-700 dark:border-teal-900/60 dark:bg-teal-950/30 dark:text-slate-300">
                <p>
                  <strong>Overall &amp; Avg Readiness:</strong> <strong>Overall</strong> is the
                  average of the 4 scores (
                  <span className="font-mono">(Vroom + Fit + Prog + Res) ÷ 4</span>), and{' '}
                  <strong>Avg Readiness</strong> is the department average.
                </p>
                <p className="mt-1 text-teal-700 dark:text-teal-400">
                  Tip: Click any staff member in Diagnosis → <strong>View Score Audit</strong> to
                  see the exact ✓ / ✗ checklist.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {toast && (
        <div
          role="status"
          className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900 dark:border-teal-900 dark:bg-teal-950/60 dark:text-teal-200"
        >
          {toast}
        </div>
      )}

      {/* Sub-tab 1: Streamlined Staff Profiles & Wins Log */}
      {subTab === 'profiles' && (
        <>
          {filteredStaff.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
              <Users className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
                {search.trim()
                  ? 'No staff match your search.'
                  : `No staff added to ${scopeLabel} yet.`}
              </p>
              {!search.trim() && (
                <button
                  type="button"
                  onClick={openAddStaffModal}
                  className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add First Staff Member</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredStaff.map((member) => {
                const adopter = getAdopterMeta(member.adopterType);
                const dept = departments.find((d) => d.id === member.departmentId);
                const isExpanded = Boolean(expandedCardIds[member.id]);
                const isQuickWinOpen = Boolean(quickWinOpenIds[member.id]);
                const winDraft = getWinDraft(member.id);

                const visibleWins = member.wins
                  .filter(
                    (w) =>
                      winYearFilter === 'all' ||
                      (w.date && w.date.startsWith(winYearFilter))
                  )
                  .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
                const latestWin = visibleWins[0];

                return (
                  <article
                    key={member.id}
                    className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                  >
                    {/* Compact Card Header (always scannable) */}
                    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCardIds((prev) => ({
                            ...prev,
                            [member.id]: !prev[member.id],
                          }))
                        }
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                            {member.name || 'Unnamed Staff Member'}
                          </h3>
                          {member.role && (
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              · {member.role}
                            </span>
                          )}
                          {deptScope === 'all' && dept && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {dept.code}
                            </span>
                          )}
                          <span
                            className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${adopter.badgeClass}`}
                          >
                            {adopter.shortLabel}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400">
                            <Award className="h-3.5 w-3.5" />
                            <span>
                              {visibleWins.length}{' '}
                              {visibleWins.length === 1 ? 'win' : 'wins'}
                            </span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {member.teachHrs}h teach / {member.devHrs}h dev
                          </span>
                          {latestWin && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="max-w-[280px] truncate text-slate-600 dark:text-slate-300">
                                Latest: “{latestWin.text}”
                              </span>
                            </>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setQuickWinOpenIds((prev) => ({
                              ...prev,
                              [member.id]: !prev[member.id],
                            }))
                          }
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-950 whitespace-nowrap"
                        >
                          <Award className="h-3.5 w-3.5" />
                          <span>+ Log Win</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCardIds((prev) => ({
                              ...prev,
                              [member.id]: !prev[member.id],
                            }))
                          }
                          aria-expanded={isExpanded}
                          aria-label={isExpanded ? 'Collapse profile' : 'Expand profile'}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <span>{isExpanded ? 'Hide' : 'Profile'}</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* 1-Tap Quick Win / Impact Logger */}
                    {isQuickWinOpen && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleAddWin(member);
                        }}
                        className="border-t border-slate-100 bg-teal-50/35 px-4 py-3.5 dark:border-slate-800 dark:bg-teal-950/20"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                            Record Win / Impact for {member.name || 'Staff Member'}
                          </span>
                          <ReflectToggle
                            prompt={STAFF_REFLECT_PROMPTS.wins}
                            isOpen={Boolean(openReflectKeys[`quickwin-${member.id}`])}
                            onToggle={() => toggleReflect(`quickwin-${member.id}`)}
                          />
                        </div>
                        {openReflectKeys[`quickwin-${member.id}`] && (
                          <ReflectBox
                            prompt={STAFF_REFLECT_PROMPTS.wins}
                            onClose={() => toggleReflect(`quickwin-${member.id}`)}
                          />
                        )}
                        <textarea
                          rows={2}
                          required
                          value={winDraft.text}
                          onChange={(e) => updateWinDraft(member.id, { text: e.target.value })}
                          placeholder="What specifically did they do, and what was the impact on students or the team?"
                          className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="w-36">
                              <DatePickerField
                                value={winDraft.date}
                                onChange={(val) =>
                                  updateWinDraft(member.id, { date: val || todayISO() })
                                }
                                placeholder="Date"
                                ariaLabel="Win date"
                              />
                            </div>
                            <select
                              aria-label="Win category"
                              value={winDraft.category}
                              onChange={(e) =>
                                updateWinDraft(member.id, {
                                  category: e.target.value as StaffWinCategory,
                                })
                              }
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                            >
                              {WIN_CATEGORIES.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={winDraft.acknowledged}
                                onChange={(e) =>
                                  updateWinDraft(member.id, {
                                    acknowledged: e.target.checked,
                                  })
                                }
                                className="h-3.5 w-3.5 rounded border-slate-300 text-teal-600"
                              />
                              <span>Acknowledged with staff</span>
                            </label>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setQuickWinOpenIds((prev) => ({
                                  ...prev,
                                  [member.id]: false,
                                }))
                              }
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                            >
                              Save Win
                            </button>
                          </div>
                        </div>
                      </form>
                    )}

                    {/* Expanded Streamlined Profile */}
                    {isExpanded && (
                      <div className="space-y-5 border-t border-slate-100 p-4 sm:p-5 dark:border-slate-800">
                        {/* Section A: Staff Wins & Impact Log */}
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <h4 className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                                Wins &amp; Impact Log ({visibleWins.length})
                              </h4>
                              <ReflectToggle
                                prompt={STAFF_REFLECT_PROMPTS.wins}
                                isOpen={Boolean(openReflectKeys[`wins-${member.id}`])}
                                onToggle={() => toggleReflect(`wins-${member.id}`)}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setQuickWinOpenIds((prev) => ({
                                  ...prev,
                                  [member.id]: true,
                                }))
                              }
                              className="text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400"
                            >
                              + Add Win
                            </button>
                          </div>

                          {openReflectKeys[`wins-${member.id}`] && (
                            <ReflectBox
                              prompt={STAFF_REFLECT_PROMPTS.wins}
                              onClose={() => toggleReflect(`wins-${member.id}`)}
                            />
                          )}

                          {visibleWins.length === 0 ? (
                            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                              No wins logged{winYearFilter !== 'all' ? ` in ${winYearFilter}` : ''}{' '}
                              yet. Tap <strong>+ Log Win</strong> above to record specific impact.
                            </p>
                          ) : (
                            <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-100 bg-slate-50/60 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/40">
                              {visibleWins.map((win) => {
                                const catLabel =
                                  WIN_CATEGORIES.find((c) => c.id === win.category)?.label ||
                                  win.category;
                                return (
                                  <li
                                    key={win.id}
                                    className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-start sm:justify-between"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs leading-relaxed text-slate-900 dark:text-slate-100">
                                        {win.text}
                                      </p>
                                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                        <span className="font-mono tabular-nums">
                                          {formatShortDate(win.date)}
                                        </span>
                                        <span aria-hidden="true">·</span>
                                        <span>{catLabel}</span>
                                        <span aria-hidden="true">·</span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleToggleWinAcknowledged(member, win.id)
                                          }
                                          className={`inline-flex items-center gap-1 font-medium ${
                                            win.acknowledged
                                              ? 'text-teal-700 dark:text-teal-400'
                                              : 'text-amber-700 dark:text-amber-400'
                                          }`}
                                        >
                                          <Check className="h-3 w-3" />
                                          <span>
                                            {win.acknowledged
                                              ? 'Acknowledged'
                                              : 'Not yet shared — mark acknowledged'}
                                          </span>
                                        </button>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteWin(member, win.id)}
                                      aria-label="Delete win entry"
                                      className="self-end sm:self-start rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>

                        {/* Section B: Profile, Rogers & Readiness Sliders */}
                        <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Profile &amp; Readiness
                            </h4>
                            <ReflectToggle
                              prompt={STAFF_REFLECT_PROMPTS.sliders}
                              isOpen={Boolean(openReflectKeys[`sliders-${member.id}`])}
                              onToggle={() => toggleReflect(`sliders-${member.id}`)}
                            />
                          </div>
                          {openReflectKeys[`sliders-${member.id}`] && (
                            <ReflectBox
                              prompt={STAFF_REFLECT_PROMPTS.sliders}
                              onClose={() => toggleReflect(`sliders-${member.id}`)}
                            />
                          )}

                          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                                Name
                              </label>
                              <input
                                type="text"
                                value={member.name}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, { name: e.target.value })
                                }
                                placeholder="e.g. Mr. Chen Wei Liang"
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                                Role / Designation
                              </label>
                              <input
                                type="text"
                                value={member.role}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, { role: e.target.value })
                                }
                                placeholder="e.g. Senior Teacher, Teacher"
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                                Department
                              </label>
                              <select
                                value={member.departmentId}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, {
                                    departmentId: e.target.value as DepartmentId,
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              >
                                {departments.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.code} — {d.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                                Rogers&apos; Adopter Profile
                              </label>
                              <select
                                value={member.adopterType}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, {
                                    adopterType: e.target.value as StaffAdopterType,
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              >
                                {ADOPTER_PROFILES.map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {/* 2 Compact Readiness Sliders */}
                          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {(
                              [
                                [
                                  'autoPref',
                                  'Autonomy Preference',
                                  'Needs direction',
                                  'Fully autonomous',
                                  member.autoPref,
                                ],
                                [
                                  'resilience',
                                  'Resilience Level',
                                  'Fragile',
                                  'Highly adaptive',
                                  member.resilience,
                                ],
                              ] as const
                            ).map(([field, label, low, high, value]) => (
                              <div
                                key={field}
                                className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/50"
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-medium text-slate-700 dark:text-slate-300">
                                    {label}
                                  </span>
                                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                                    {value}/5
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={1}
                                  max={5}
                                  value={value}
                                  onChange={(e) =>
                                    onUpdateStaff(member.id, {
                                      [field]: Number(e.target.value),
                                    })
                                  }
                                  className="mt-1 w-full accent-teal-600"
                                />
                                <div className="flex justify-between font-mono text-[10px] text-slate-400">
                                  <span>{low}</span>
                                  <span>{high}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Section C: Workload, Committees & Strengths */}
                        <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Workload, Strengths &amp; Growth
                          </h4>

                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                                Teaching (hrs/wk)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={40}
                                value={member.teachHrs}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, {
                                    teachHrs: Math.max(0, Math.min(40, Number(e.target.value) || 0)),
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                                Dev Time (hrs/wk)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={20}
                                value={member.devHrs}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, {
                                    devHrs: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </div>
                            <div className="col-span-2 sm:col-span-1">
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                                Cluster Projects
                              </label>
                              <input
                                type="text"
                                value={member.cluster}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, { cluster: e.target.value })
                                }
                                placeholder="Optional"
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </div>
                            <div className="col-span-2 sm:col-span-1">
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                                Ad Hoc Duties
                              </label>
                              <input
                                type="text"
                                value={member.adhoc}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, { adhoc: e.target.value })
                                }
                                placeholder="Optional"
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </div>
                          </div>

                          <CompactTagPicker
                            label="Committees & School Roles"
                            selected={member.committees}
                            customItems={member.customComms}
                            presets={STAFF_COMMITTEES}
                            allowCustom
                            onChangeSelected={(next) =>
                              onUpdateStaff(member.id, { committees: next })
                            }
                            onChangeCustom={(next) =>
                              onUpdateStaff(member.id, { customComms: next })
                            }
                          />

                          <CompactTagPicker
                            label="Identifiable Strengths"
                            selected={member.strengths}
                            presets={STAFF_STRENGTHS}
                            onChangeSelected={(next) =>
                              onUpdateStaff(member.id, { strengths: next })
                            }
                          />

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                                Current Interests
                              </label>
                              <input
                                type="text"
                                value={member.interests}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, { interests: e.target.value })
                                }
                                placeholder="e.g. Inquiry-based learning, visual supports..."
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                                Emerging Competencies
                              </label>
                              <input
                                type="text"
                                value={member.emerging}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, { emerging: e.target.value })
                                }
                                placeholder="e.g. Lesson study facilitation, curriculum design..."
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                                Current Challenge &amp; Support Needed
                              </span>
                              <ReflectToggle
                                prompt={STAFF_REFLECT_PROMPTS.challenge}
                                isOpen={Boolean(openReflectKeys[`chal-${member.id}`])}
                                onToggle={() => toggleReflect(`chal-${member.id}`)}
                              />
                            </div>
                            {openReflectKeys[`chal-${member.id}`] && (
                              <ReflectBox
                                prompt={STAFF_REFLECT_PROMPTS.challenge}
                                onClose={() => toggleReflect(`chal-${member.id}`)}
                              />
                            )}
                            <div className="mt-1.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <textarea
                                rows={2}
                                value={member.challenge}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, { challenge: e.target.value })
                                }
                                placeholder="Current challenge (e.g. heavy marking load, classroom management...)"
                                className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                              <textarea
                                rows={2}
                                value={member.devRes}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, { devRes: e.target.value })
                                }
                                placeholder="Support needed (e.g. peer coaching, mentoring, PLC, workshop, check-ins...)"
                                className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Section D: Delegation Plan */}
                        <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Delegation Plan
                              </h4>
                              <ReflectToggle
                                prompt={STAFF_REFLECT_PROMPTS.delegation}
                                isOpen={Boolean(openReflectKeys[`del-${member.id}`])}
                                onToggle={() => toggleReflect(`del-${member.id}`)}
                              />
                            </div>
                            {member.task.trim() && (
                              <button
                                type="button"
                                onClick={() => handlePromoteDelegation(member)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <ArrowUpRight className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                                <span>Make Task</span>
                              </button>
                            )}
                          </div>

                          {openReflectKeys[`del-${member.id}`] && (
                            <ReflectBox
                              prompt={STAFF_REFLECT_PROMPTS.delegation}
                              onClose={() => toggleReflect(`del-${member.id}`)}
                            />
                          )}

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                                Task / Responsibility to Delegate
                              </label>
                              <textarea
                                rows={2}
                                value={member.task}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, { task: e.target.value })
                                }
                                placeholder="e.g. Lead Term 2 curriculum mapping and present at department meeting..."
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                                Rationale for This Delegation
                              </label>
                              <textarea
                                rows={2}
                                value={member.rationale}
                                onChange={(e) =>
                                  onUpdateStaff(member.id, { rationale: e.target.value })
                                }
                                placeholder="Why this teacher for this task based on their strengths & profile?"
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                              Vroom-Yetton Style for This Delegation
                            </label>
                            <select
                              value={member.vroomChoice}
                              onChange={(e) =>
                                onUpdateStaff(member.id, {
                                  vroomChoice: e.target.value as VroomStyle,
                                })
                              }
                              className="mt-1 w-full sm:max-w-md rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              {VROOM_STYLES.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.label}
                                </option>
                              ))}
                            </select>
                            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                              {getVroomMeta(member.vroomChoice).desc}
                            </p>
                          </div>
                        </div>

                        {/* Card Footer: Remove Staff */}
                        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                          {confirmDeleteId === member.id ? (
                            <>
                              <span className="text-xs text-rose-600 dark:text-rose-400">
                                Remove {member.name || 'this staff member'}?
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteStaff(member.id);
                                  setConfirmDeleteId(null);
                                  showToast('Staff profile removed.');
                                }}
                                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                              >
                                Confirm Remove
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(member.id)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Remove Staff</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Sub-tab 2: Department View (3 Lenses per Department) */}
      {subTab === 'department' && (
        <StaffDepartmentView
          departments={departments}
          staff={deptScopedStaff}
          scopeLabel={scopeLabel}
          onSelectStaffToEdit={jumpToStaffProfile}
        />
      )}

      {/* Sub-tab 3: Delegation Diagnosis & Matrix */}
      {subTab === 'diagnosis' && (
        <StaffDiagnosisView
          staff={deptScopedStaff}
          scopeLabel={scopeLabel}
          onSelectStaffToEdit={jumpToStaffProfile}
        />
      )}

      {/* Add Staff Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-staff-title"
        >
          <form
            onSubmit={handleCreateStaff}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3
                id="add-staff-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Add Staff Member
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Staff Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Mr. Chen Wei Liang"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Role / Designation
                </label>
                <input
                  type="text"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  placeholder="e.g. Senior Teacher, Teacher, Allied Educator"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Department
                  </label>
                  <select
                    value={newDept}
                    onChange={(e) => setNewDept(e.target.value as DepartmentId)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Rogers&apos; Adopter Profile
                  </label>
                  <select
                    value={newAdopter}
                    onChange={(e) => setNewAdopter(e.target.value as StaffAdopterType)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {ADOPTER_PROFILES.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                Add Staff
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
