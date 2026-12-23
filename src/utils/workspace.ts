import type {
  BrainDumpCategory,
  BrainDumpItem,
  CalendarEvent,
  DepartmentConfig,
  EmailLogEntry,
  ScopeId,
  SuggestedPriority,
  TaskIntensity,
  TaskItem,
  TaskStatus,
  YearlyChecklistItem,
  YearlyProject,
} from '../types';

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function subtractDaysISO(dateStr: string, days: number): string {
  if (!dateStr) return '';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return '';
  parsed.setDate(parsed.getDate() - Math.max(0, Math.floor(days)));
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function normalizeToTime24(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const h = String(raw.getHours()).padStart(2, '0');
    const m = String(raw.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }
  const str = String(raw).trim();
  if (!str) return '';

  // 12-hour format with optional minutes, e.g. "12pm", "12 pm", "9:30am", "9.30 p.m."
  const ampmMatch = /^(\d{1,2})(?:[:.](\d{1,2}))?\s*(a\.?m\.?|p\.?m\.?)$/i.exec(str);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    const m = ampmMatch[2] !== undefined ? Number(ampmMatch[2]) : 0;
    const period = ampmMatch[3].replace(/\./g, '').toLowerCase();
    if (h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      if (period === 'am' && h === 12) h = 0;
      if (period === 'pm' && h !== 12) h += 12;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }

  // Compact 3- or 4-digit 12-hour format, e.g. "930am", "1230pm"
  const compactAmpmMatch = /^(\d{1,2})(\d{2})\s*(a\.?m\.?|p\.?m\.?)$/i.exec(str);
  if (compactAmpmMatch) {
    let h = Number(compactAmpmMatch[1]);
    const m = Number(compactAmpmMatch[2]);
    const period = compactAmpmMatch[3].replace(/\./g, '').toLowerCase();
    if (h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      if (period === 'am' && h === 12) h = 0;
      if (period === 'pm' && h !== 12) h += 12;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }

  // Plain 24-hour HH:mm, HH.mm, or HH:mm:ss
  const plainMatch = /^(\d{1,2})[:.](\d{2})(?::\d{2})?$/.exec(str);
  if (plainMatch) {
    const h = Number(plainMatch[1]);
    const m = Number(plainMatch[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }

  // Single hour number like "9" or "14"
  const hourOnlyMatch = /^(\d{1,2})$/.exec(str);
  if (hourOnlyMatch) {
    const h = Number(hourOnlyMatch[1]);
    if (h >= 0 && h <= 23) {
      return `${String(h).padStart(2, '0')}:00`;
    }
  }

  // ISO timestamp returned by Google Sheets for time cells (e.g. 1899-12-30T06:00:00.000Z)
  if (str.includes('T')) {
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) {
      const h = String(parsed.getHours()).padStart(2, '0');
      const m = String(parsed.getMinutes()).padStart(2, '0');
      return `${h}:${m}`;
    }
  }

  return '';
}

export function formatTime12h(time24: string): string {
  const normalized = normalizeToTime24(time24);
  if (!normalized) return '';
  const parts = normalized.split(':');
  if (parts.length < 2) return '';
  const h24 = Number(parts[0]);
  const min = parts[1].padStart(2, '0');
  if (Number.isNaN(h24)) return '';
  const period = h24 >= 12 ? 'pm' : 'am';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${min}${period}`;
}

export function getIntensityTextClass(intensity: TaskIntensity): string {
  if (intensity === 'high') {
    return 'font-medium text-amber-700 dark:text-amber-400';
  }
  if (intensity === 'medium') {
    return 'font-medium text-sky-700 dark:text-sky-400';
  }
  return '';
}

export function formatIntensityLabel(intensity: TaskIntensity): string {
  if (intensity === 'high') return 'High';
  if (intensity === 'medium') return 'Med';
  return 'Low';
}

export function parseDateInputToISO(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Accept ISO YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    const check = new Date(y, m - 1, d);
    if (check.getFullYear() === y && check.getMonth() === m - 1 && check.getDate() === d) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return null;
  }

  // Accept DD MMM YYYY (e.g., 12 Dec 2026 or 5 Jan 2027)
  const dmyMatch = /^(\d{1,2})[\s/-]+([A-Za-z]{3,9})[\s,/-]+(\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const monPrefix = dmyMatch[2].slice(0, 3).toLowerCase();
    const mIdx = MONTH_SHORT.findIndex((m) => m.toLowerCase() === monPrefix);
    const y = Number(dmyMatch[3]);
    if (mIdx !== -1) {
      const check = new Date(y, mIdx, d);
      if (check.getFullYear() === y && check.getMonth() === mIdx && check.getDate() === d) {
        return `${String(y).padStart(4, '0')}-${String(mIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
  }

  return null;
}

export function normalizeToISODate(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(raw).trim();
  if (!str) return '';
  const direct = parseDateInputToISO(str);
  if (direct) return direct;
  // Handle ISO timestamps like 2026-12-15T00:00:00.000Z returned by Google Sheets
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

export function filterRecentEmailHistory(entries: EmailLogEntry[], maxDays = 3): EmailLogEntry[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - Math.max(0, maxDays - 1));
  const cutoffMs = cutoff.getTime();

  return entries.filter((entry) => {
    if (!entry || !entry.sentAt) return false;
    const ms = new Date(entry.sentAt).getTime();
    if (Number.isNaN(ms)) return false;
    return ms >= cutoffMs;
  });
}

export function formatDateTimeDisplay(isoStr: string): string {
  if (!isoStr) return '—';
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return isoStr;
  const day = String(parsed.getDate()).padStart(2, '0');
  const mon = MONTH_SHORT[parsed.getMonth()];
  const year = parsed.getFullYear();
  const h24 = parsed.getHours();
  const min = String(parsed.getMinutes()).padStart(2, '0');
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${day} ${mon} ${year}, ${h12}:${min} ${period}`;
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface TodayTopPriorityEntry {
  task: TaskItem;
  isAuto: boolean;
  tier: number;
  diffDays: number | null;
}

const INTENSITY_SORT_RANK: Record<TaskIntensity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function computeTodayTopPriorities(
  tasks: TaskItem[],
  dismissedIdsToday?: Set<string>
): TodayTopPriorityEntry[] {
  const today = todayISO();
  const todayMs = new Date(`${today}T00:00:00`).getTime();
  const entries: TodayTopPriorityEntry[] = [];

  for (const task of tasks) {
    if (task.status === 'done') continue;

    let diffDays: number | null = null;
    if (task.dueDate) {
      const iso = normalizeToISODate(task.dueDate);
      if (iso) {
        const dueMs = new Date(`${iso}T00:00:00`).getTime();
        if (!Number.isNaN(dueMs)) {
          diffDays = Math.round((dueMs - todayMs) / (1000 * 60 * 60 * 24));
        }
      }
    }

    const isOverdue = diffDays !== null && diffDays < 0;
    const isDueToday = diffDays === 0;
    const isMediumTomorrow = task.intensity === 'medium' && diffDays === 1;
    const isHighWithin3Days =
      task.intensity === 'high' && diffDays !== null && diffDays >= 1 && diffDays <= 3;
    const matchesAutoRule =
      isOverdue || isDueToday || isMediumTomorrow || isHighWithin3Days;

    const isDismissed = Boolean(dismissedIdsToday?.has(task.id));
    if (!task.isTopPriority && (!matchesAutoRule || isDismissed)) {
      continue;
    }

    let tier = 3;
    if (isOverdue) {
      tier = 0;
    } else if (isDueToday) {
      tier = 1;
    } else if (isMediumTomorrow || isHighWithin3Days) {
      tier = 2;
    }

    entries.push({
      task,
      isAuto: !task.isTopPriority && matchesAutoRule,
      tier,
      diffDays,
    });
  }

  entries.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;

    const timeA = a.task.dueTime || '99:99';
    const timeB = b.task.dueTime || '99:99';
    const intensityA = INTENSITY_SORT_RANK[a.task.intensity] ?? 1;
    const intensityB = INTENSITY_SORT_RANK[b.task.intensity] ?? 1;

    if (a.tier === 0) {
      // Overdue: earliest deadline first, then time, then intensity
      const diffCmp = (a.diffDays ?? 0) - (b.diffDays ?? 0);
      if (diffCmp !== 0) return diffCmp;
      const timeCmp = timeA.localeCompare(timeB);
      if (timeCmp !== 0) return timeCmp;
      return intensityA - intensityB;
    }

    if (a.tier === 1) {
      // Due today: earliest due time first, then High -> Medium -> Low
      const timeCmp = timeA.localeCompare(timeB);
      if (timeCmp !== 0) return timeCmp;
      return intensityA - intensityB;
    }

    if (a.tier === 2) {
      // Upcoming auto (tomorrow medium / <=3d high): earliest due date, then High before Medium, then time
      const diffCmp = (a.diffDays ?? 999) - (b.diffDays ?? 999);
      if (diffCmp !== 0) return diffCmp;
      if (intensityA !== intensityB) return intensityA - intensityB;
      return timeA.localeCompare(timeB);
    }

    // Other manually pinned: earliest due date, then due time, then intensity
    const dateCmp = (a.task.dueDate || '9999-12-31').localeCompare(
      b.task.dueDate || '9999-12-31'
    );
    if (dateCmp !== 0) return dateCmp;
    const timeCmp = timeA.localeCompare(timeB);
    if (timeCmp !== 0) return timeCmp;
    return intensityA - intensityB;
  });

  return entries;
}

export function computeSuggestedPriorities(
  tasks: TaskItem[],
  excludeIds?: Set<string>
): SuggestedPriority[] {
  const today = todayISO();
  const todayMs = new Date(`${today}T00:00:00`).getTime();

  const candidates = tasks.filter(
    (t) => t.status !== 'done' && !t.isTopPriority && !excludeIds?.has(t.id)
  );

  const scored: SuggestedPriority[] = candidates.map((task) => {
    let score = 0;
    const reasons: string[] = [];

    if (task.dueDate) {
      const dueMs = new Date(`${task.dueDate}T00:00:00`).getTime();
      const diffDays = Math.round((dueMs - todayMs) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) {
        score += 65;
        reasons.push(`Overdue by ${Math.abs(diffDays)}d`);
      } else if (diffDays === 0) {
        score += 52;
        reasons.push('Due today');
      } else if (diffDays <= 2) {
        score += 36;
        reasons.push(`Due in ${diffDays}d`);
      } else if (diffDays <= 5) {
        score += 18;
        reasons.push('Due this week');
      }
    }

    if (task.intensity === 'high') {
      score += 26;
      reasons.push('High');
    } else if (task.intensity === 'medium') {
      score += 12;
    } else {
      score += 4;
    }

    if (task.status === 'in-progress') {
      score += 10;
      reasons.push('In progress');
    }

    if (task.emailReminderEnabled) {
      score += 6;
      reasons.push('Email alert active');
    }

    if (reasons.length === 0) {
      reasons.push('Scheduled task');
    }

    return { task, score, reasons };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (a.task.dueDate || '9999-12-31').localeCompare(b.task.dueDate || '9999-12-31');
  });

  return scored.slice(0, 5);
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return 'No date';
  const iso = normalizeToISODate(dateStr);
  if (!iso) return dateStr;
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  const day = String(parsed.getDate()).padStart(2, '0');
  const mon = MONTH_SHORT[parsed.getMonth()];
  const year = parsed.getFullYear();
  return `${day} ${mon} ${year}`;
}

export function formatDayMonth(dateStr: string): string {
  if (!dateStr) return '';
  const iso = normalizeToISODate(dateStr);
  if (!iso) return dateStr;
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  const day = String(parsed.getDate()).padStart(2, '0');
  const mon = MONTH_SHORT[parsed.getMonth()];
  return `${day} ${mon}`;
}

export function getDeptName(
  departments: [DepartmentConfig, DepartmentConfig],
  scopeId: ScopeId
): string {
  if (scopeId === 'shared') return 'General / Both Depts';
  return departments.find((d) => d.id === scopeId)?.code || scopeId;
}

// ---------- RFC-4180 CSV Export & Import ----------

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export function calendarEventsToCsv(events: CalendarEvent[]): string {
  const headers = [
    'id',
    'departmentId',
    'title',
    'date',
    'startTime',
    'endTime',
    'eventType',
    'location',
    'notes',
  ];
  const lines = [headers.join(',')];
  for (const ev of events) {
    lines.push(headers.map((h) => escapeCsvCell(ev[h as keyof CalendarEvent])).join(','));
  }
  return lines.join('\r\n');
}

export function brainDumpToCsv(items: BrainDumpItem[]): string {
  const headers = ['id', 'departmentId', 'category', 'content', 'promotedToTask', 'createdAt'];
  const lines = [headers.join(',')];
  for (const item of items) {
    lines.push(headers.map((h) => escapeCsvCell(item[h as keyof BrainDumpItem])).join(','));
  }
  return lines.join('\r\n');
}

export function tasksToCsv(tasks: TaskItem[]): string {
  const headers = [
    'id',
    'departmentId',
    'title',
    'description',
    'dueDate',
    'dueTime',
    'intensity',
    'status',
    'assignee',
    'emailReminderEnabled',
    'reminderEmail',
    'reminderDaysBefore',
    'reminderDate',
    'isTopPriority',
  ];
  const lines = [headers.join(',')];
  for (const t of tasks) {
    lines.push(headers.map((h) => escapeCsvCell(t[h as keyof TaskItem])).join(','));
  }
  return lines.join('\r\n');
}

export function csvToTasks(csvText: string): TaskItem[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name.toLowerCase());
  const nowIso = new Date().toISOString();

  const tasks: TaskItem[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const get = (col: string, fallback = '') => {
      const pos = idx(col);
      return pos >= 0 && row[pos] !== undefined ? row[pos].trim() : fallback;
    };
    const title = get('title');
    if (!title) continue;

    const rawDept = get('departmentId', 'dept-a').toLowerCase();
    const departmentId: ScopeId =
      rawDept === 'shared' ||
      rawDept.includes('general') ||
      rawDept.includes('both') ||
      rawDept.includes('joint')
        ? 'shared'
        : rawDept === 'dept-b' || rawDept.includes('svp')
        ? 'dept-b'
        : 'dept-a';
    const rawIntensity = get('intensity', 'medium').toLowerCase();
    const intensity: TaskIntensity =
      rawIntensity === 'high' || rawIntensity === 'low' ? rawIntensity : 'medium';
    const rawStatus = get('status', 'todo').toLowerCase();
    const status: TaskStatus =
      rawStatus === 'done' || rawStatus === 'in-progress' ? rawStatus : 'todo';
    const dueDate = get('dueDate') || todayISO();
    const parsedDays = Number(get('reminderDaysBefore'));
    const reminderDaysBefore =
      !Number.isNaN(parsedDays) && get('reminderDaysBefore') !== ''
        ? Math.max(0, parsedDays)
        : 3;
    const reminderDate = get('reminderDate') || subtractDaysISO(dueDate, reminderDaysBefore);

    tasks.push({
      id: get('id') || generateId('task'),
      departmentId,
      title,
      description: get('description'),
      dueDate,
      dueTime: normalizeToTime24(get('dueTime')),
      intensity,
      status,
      assignee: get('assignee') || 'Me',
      emailReminderEnabled: get('emailReminderEnabled').toLowerCase() === 'true',
      reminderEmail: get('reminderEmail'),
      reminderDaysBefore,
      reminderDate,
      reminderSent: false,
      isTopPriority: get('isTopPriority').toLowerCase() === 'true',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }
  return tasks;
}

export function yearlyProjectsToCsv(projects: YearlyProject[]): string {
  const headers = [
    'id',
    'departmentId',
    'title',
    'academicYear',
    'targetMonth',
    'peopleInvolved',
    'notes',
    'isNewlyInitiated',
    'autoRecreateNextYear',
    'checklistJson',
  ];
  const lines = [headers.join(',')];
  for (const p of projects) {
    const rowValues: Record<string, unknown> = {
      id: p.id,
      departmentId: p.departmentId,
      title: p.title,
      academicYear: p.academicYear,
      targetMonth: p.targetMonth,
      peopleInvolved: p.peopleInvolved || 'HOD and DHOD',
      notes: p.notes || '',
      isNewlyInitiated: Boolean(p.isNewlyInitiated),
      autoRecreateNextYear: p.autoRecreateNextYear !== false,
      checklistJson: JSON.stringify(p.checklist || []),
    };
    lines.push(headers.map((h) => escapeCsvCell(rowValues[h])).join(','));
  }
  return lines.join('\r\n');
}

export function csvToYearlyProjects(csvText: string): YearlyProject[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name.toLowerCase());
  const nowIso = new Date().toISOString();
  const defaultYear = String(new Date().getFullYear());

  const projects: YearlyProject[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const get = (col: string, fallback = '') => {
      const pos = idx(col);
      return pos >= 0 && row[pos] !== undefined ? row[pos].trim() : fallback;
    };
    const title = get('title');
    if (!title) continue;

    const rawDept = get('departmentId', 'shared').toLowerCase();
    const departmentId: ScopeId =
      rawDept === 'dept-a' || rawDept.includes('eils')
        ? 'dept-a'
        : rawDept === 'dept-b' || rawDept.includes('svp')
        ? 'dept-b'
        : 'shared';

    const rawYear = get('academicYear', defaultYear);
    const yearMatch = /(\d{4})/.exec(rawYear);
    const academicYear = yearMatch ? yearMatch[1] : defaultYear;

    const rawChecklist = get('checklistJson') || get('checklist');
    let checklist: YearlyChecklistItem[] = [];
    if (rawChecklist) {
      try {
        const parsed = JSON.parse(rawChecklist);
        if (Array.isArray(parsed)) {
          checklist = parsed
            .filter((item) => item && typeof item.text === 'string' && item.text.trim())
            .map((item) => ({
              id: String(item.id || generateId('yc')),
              text: String(item.text).trim(),
              done: Boolean(item.done),
              owner: item.owner ? String(item.owner) : undefined,
              dueDate: normalizeToISODate(item.dueDate) || undefined,
              emailReminderEnabled: Boolean(item.emailReminderEnabled),
              reminderSent: Boolean(item.reminderSent),
              promotedToTask: Boolean(item.promotedToTask),
            }));
        }
      } catch {
        // Allow pipe- or semicolon-delimited plain text checklist steps
        checklist = rawChecklist
          .split(/[;|]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((text) => ({
            id: generateId('yc'),
            text,
            done: false,
          }));
      }
    }

    const autoRaw = get('autoRecreateNextYear', 'true').toLowerCase();

    projects.push({
      id: get('id') || generateId('yp'),
      departmentId,
      title,
      academicYear,
      targetMonth: get('targetMonth', 'Term 1') || 'Term 1',
      peopleInvolved: get('peopleInvolved', 'HOD and DHOD') || 'HOD and DHOD',
      notes: get('notes'),
      isNewlyInitiated: get('isNewlyInitiated').toLowerCase() === 'true',
      autoRecreateNextYear: autoRaw !== 'false' && autoRaw !== '0' && autoRaw !== 'no',
      checklist,
      updatedAt: nowIso,
    });
  }
  return projects;
}

export function csvToBrainDump(csvText: string): BrainDumpItem[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name.toLowerCase());
  const nowIso = new Date().toISOString();

  const items: BrainDumpItem[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const get = (col: string, fallback = '') => {
      const pos = idx(col);
      return pos >= 0 && row[pos] !== undefined ? row[pos].trim() : fallback;
    };
    const content = get('content') || get('note') || get('text');
    if (!content) continue;

    const rawDept = get('departmentId', 'shared').toLowerCase();
    const departmentId: ScopeId =
      rawDept === 'dept-a' || rawDept.includes('eils')
        ? 'dept-a'
        : rawDept === 'dept-b' || rawDept.includes('svp')
        ? 'dept-b'
        : 'shared';

    const rawCat = get('category', 'agenda').toLowerCase();
    const category: BrainDumpCategory =
      rawCat.includes('idea')
        ? 'idea'
        : rawCat.includes('reflect') || rawCat.includes('note')
        ? 'reflection'
        : 'agenda';

    items.push({
      id: get('id') || generateId('bd'),
      departmentId,
      category,
      content,
      promotedToTask: get('promotedToTask').toLowerCase() === 'true',
      createdAt: get('createdAt') || nowIso,
      updatedAt: nowIso,
    });
  }
  return items;
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
