import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createSeedWorkspace, SAMPLE_DATA_IDS } from '../data/seedData';
import type {
  BrainDumpItem,
  CalendarEvent,
  DepartmentConfig,
  DepartmentId,
  EmailLogEntry,
  StaffAdopterType,
  StaffMember,
  StaffWinCategory,
  StaffWinEntry,
  TaskItem,
  VroomStyle,
  WorkspaceState,
  YearlyChecklistItem,
  YearlyProject,
} from '../types';
import {
  filterRecentEmailHistory,
  formatDateTimeDisplay,
  formatShortDate,
  formatTime12h,
  generateId,
  normalizeToISODate,
  normalizeToTime24,
  subtractDaysISO,
  todayISO,
} from '../utils/workspace';
import { useOnlineStatus } from './useOnlineStatus';

const STORAGE_KEY = 'meridian_hod_workspace_v1';
const TOMBSTONE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

declare global {
  interface Window {
    __APP_CONFIG__?: {
      GAS_WEB_APP_URL?: string;
      SYNC_SECRET?: string;
    };
  }
}

function newerTimestampIso(existingIso?: string): string {
  const nowMs = Date.now();
  const prevMs = existingIso ? Date.parse(existingIso) : NaN;
  const targetMs = !Number.isNaN(prevMs) && prevMs >= nowMs ? prevMs + 1 : nowMs;
  return new Date(targetMs).toISOString();
}

function toBool(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true' || lower === '1' || lower === 'yes') return true;
    if (lower === 'false' || lower === '0' || lower === 'no') return false;
  }
  if (typeof val === 'number') return val !== 0;
  return fallback;
}

function normalizeTask(t: TaskItem): TaskItem {
  const rawDays = Number(t.reminderDaysBefore);
  const days = !Number.isNaN(rawDays) && t.reminderDaysBefore !== undefined && String(t.reminderDaysBefore) !== ''
    ? Math.max(0, rawDays)
    : 3;
  const dueDate = normalizeToISODate(t.dueDate);
  const explicitReminder = normalizeToISODate(t.reminderDate);
  return {
    ...t,
    dueDate,
    dueTime: normalizeToTime24(t.dueTime),
    emailReminderEnabled: toBool(t.emailReminderEnabled, false),
    reminderSent: toBool(t.reminderSent, false),
    isTopPriority: toBool(t.isTopPriority, false),
    reminderDaysBefore: days,
    reminderDate: explicitReminder || (dueDate ? subtractDaysISO(dueDate, days) : ''),
  };
}

function normalizeCalendarEvent(ev: CalendarEvent): CalendarEvent {
  return {
    ...ev,
    date: normalizeToISODate(ev.date),
    startTime: normalizeToTime24(ev.startTime),
    endTime: normalizeToTime24(ev.endTime),
  };
}

function normalizeBrainDumpItem(item: BrainDumpItem): BrainDumpItem {
  return {
    ...item,
    promotedToTask: toBool(item.promotedToTask, false),
  };
}

const VALID_ADOPTERS = new Set<StaffAdopterType>([
  'innovator',
  'early_adopt',
  'early_maj',
  'late_maj',
  'laggard',
]);

const VALID_VROOM = new Set<VroomStyle>(['AI', 'AII', 'CI', 'CII', 'GII']);

const VALID_WIN_CATS = new Set<StaffWinCategory>([
  'student-impact',
  'pedagogy',
  'team-support',
  'innovation',
  'leadership',
]);

function parseStringArrayField(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((x) => String(x || '').trim()).filter(Boolean);
      }
    } catch {
      return [];
    }
  }
  return [];
}

function parseWinsArrayField(raw: unknown): StaffWinEntry[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  return list
    .filter((w): w is Record<string, unknown> => Boolean(w && typeof w === 'object'))
    .map((w) => {
      const text = String(w.text || '').trim();
      const rawCat = String(w.category || 'student-impact') as StaffWinCategory;
      return {
        id: String(w.id || generateId('win')),
        date: normalizeToISODate(w.date) || todayISO(),
        text,
        category: VALID_WIN_CATS.has(rawCat) ? rawCat : 'student-impact',
        acknowledged: toBool(w.acknowledged, false),
      };
    })
    .filter((w) => w.text.length > 0);
}

type RawStaffPayload = Partial<StaffMember> & {
  committeesJson?: string;
  customCommsJson?: string;
  strengthsJson?: string;
  winsJson?: string;
};

function normalizeStaffMember(raw: RawStaffPayload): StaffMember {
  const nowIso = new Date().toISOString();
  const clamp = (val: unknown, fallback: number, min: number, max: number) => {
    const n = Number(val);
    if (val === '' || val === undefined || val === null || Number.isNaN(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };
  const adopterRaw = String(raw.adopterType || 'early_maj') as StaffAdopterType;
  const vroomRaw = String(raw.vroomChoice || 'CII').toUpperCase() as VroomStyle;
  return {
    id: String(raw.id || generateId('staff')),
    departmentId: raw.departmentId === 'dept-b' ? 'dept-b' : 'dept-a',
    name: String(raw.name || ''),
    role: String(raw.role || ''),
    adopterType: VALID_ADOPTERS.has(adopterRaw) ? adopterRaw : 'early_maj',
    teachHrs: clamp(raw.teachHrs, 20, 0, 40),
    devHrs: clamp(raw.devHrs, 1, 0, 20),
    committees: parseStringArrayField(
      raw.committeesJson !== undefined ? raw.committeesJson : raw.committees
    ),
    customComms: parseStringArrayField(
      raw.customCommsJson !== undefined ? raw.customCommsJson : raw.customComms
    ),
    cluster: String(raw.cluster || ''),
    adhoc: String(raw.adhoc || ''),
    strengths: parseStringArrayField(
      raw.strengthsJson !== undefined ? raw.strengthsJson : raw.strengths
    ),
    interests: String(raw.interests || ''),
    emerging: String(raw.emerging || ''),
    wins: parseWinsArrayField(raw.winsJson !== undefined ? raw.winsJson : raw.wins),
    challenge: String(raw.challenge || ''),
    devRes: String(raw.devRes || ''),
    connector: String(raw.connector || '').toLowerCase() === 'yes' ? 'yes' : 'no',
    externalTie: String(raw.externalTie || ''),
    resilience: clamp(raw.resilience, 3, 1, 5),
    autoPref: clamp(raw.autoPref, 3, 1, 5),
    netBreadth: clamp(raw.netBreadth, 3, 1, 5),
    task: String(raw.task || ''),
    rationale: String(raw.rationale || ''),
    vroomChoice: VALID_VROOM.has(vroomRaw) ? vroomRaw : 'CII',
    createdAt: String(raw.createdAt || nowIso),
    updatedAt: String(raw.updatedAt || nowIso),
  };
}

function normalizeAcademicYear(raw: string | undefined): string {
  const fallback = String(new Date().getFullYear());
  if (!raw) return fallback;
  const match = /(\d{4})/.exec(String(raw));
  return match ? match[1] : fallback;
}

function normalizeChecklistItem(item: YearlyChecklistItem): YearlyChecklistItem {
  const normalizedDue = normalizeToISODate(item.dueDate);
  return {
    ...item,
    done: toBool(item.done, false),
    dueDate: normalizedDue || undefined,
    emailReminderEnabled: normalizedDue ? toBool(item.emailReminderEnabled, false) : false,
    reminderSent: toBool(item.reminderSent, false),
    promotedToTask: toBool(item.promotedToTask, false),
  };
}

function normalizeYearlyProject(p: YearlyProject): YearlyProject {
  const checklistArr = Array.isArray(p.checklist) ? p.checklist.map(normalizeChecklistItem) : [];
  return {
    ...p,
    academicYear: normalizeAcademicYear(p.academicYear),
    peopleInvolved:
      typeof p.peopleInvolved === 'string' && p.peopleInvolved.trim()
        ? p.peopleInvolved.trim()
        : 'HOD and DHOD',
    isNewlyInitiated: toBool(p.isNewlyInitiated, false),
    autoRecreateNextYear: toBool(p.autoRecreateNextYear, true),
    checklist: checklistArr,
  };
}

function projectKey(title: string, departmentId: string, academicYear: string): string {
  return `${title.trim().toLowerCase()}|${departmentId}|${academicYear}`;
}

function shiftIsoDateYear(isoDate: string | undefined, targetYear: string): string | undefined {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const yearNum = Number(targetYear);
  if (Number.isNaN(yearNum)) return isoDate;
  const parts = isoDate.split('-');
  const month = Number(parts[1]);
  let day = Number(parts[2]);
  const maxDay = new Date(yearNum, month, 0).getDate();
  if (day > maxDay) day = maxDay;
  return `${String(yearNum).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function cloneProjectForYear(source: YearlyProject, targetYear: string): YearlyProject {
  return {
    ...source,
    id: generateId('yp'),
    academicYear: targetYear,
    isNewlyInitiated: false,
    autoRecreateNextYear: source.autoRecreateNextYear !== false,
    peopleInvolved: source.peopleInvolved || 'HOD and DHOD',
    checklist: source.checklist.map((c) => ({
      ...c,
      id: generateId('yc'),
      done: false,
      dueDate: shiftIsoDateYear(c.dueDate, targetYear),
      reminderSent: false,
      promotedToTask: false,
    })),
    updatedAt: new Date().toISOString(),
  };
}

function ensureAutoRecreatedYearlyProjects(projects: YearlyProject[]): YearlyProject[] {
  const currentYearNum = new Date().getFullYear();
  const currentYearStr = String(currentYearNum);
  const existingKeys = new Set(
    projects.map((p) => projectKey(p.title, p.departmentId, p.academicYear))
  );

  const latestBySeries = new Map<string, YearlyProject>();
  for (const p of projects) {
    const seriesKey = `${p.title.trim().toLowerCase()}|${p.departmentId}`;
    const existing = latestBySeries.get(seriesKey);
    if (!existing || Number(p.academicYear) > Number(existing.academicYear)) {
      latestBySeries.set(seriesKey, p);
    }
  }

  const additions: YearlyProject[] = [];
  for (const latest of latestBySeries.values()) {
    if (latest.autoRecreateNextYear === false) continue;
    const latestYearNum = Number(latest.academicYear);
    if (Number.isNaN(latestYearNum)) continue;

    if (latestYearNum < currentYearNum) {
      const key = projectKey(latest.title, latest.departmentId, currentYearStr);
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        additions.push(cloneProjectForYear(latest, currentYearStr));
      }
    }
  }

  return additions.length > 0 ? [...additions, ...projects] : projects;
}

function pruneDeletedIds(deletedIds: Record<string, string> | undefined): Record<string, string> {
  if (!deletedIds || typeof deletedIds !== 'object') return {};
  const cutoff = Date.now() - TOMBSTONE_MAX_AGE_MS;
  const cleaned: Record<string, string> = {};
  for (const [id, deletedAt] of Object.entries(deletedIds)) {
    const ms = Date.parse(deletedAt);
    if (!Number.isNaN(ms) && ms >= cutoff) {
      cleaned[id] = deletedAt;
    }
  }
  return cleaned;
}

function mergeDeletedIds(
  local: Record<string, string> | undefined,
  remote: Record<string, string> | undefined
): Record<string, string> {
  const combined: Record<string, string> = { ...pruneDeletedIds(remote) };
  for (const [id, ts] of Object.entries(pruneDeletedIds(local))) {
    if (!combined[id] || ts > combined[id]) {
      combined[id] = ts;
    }
  }
  return combined;
}

function isDeletedByTombstone(
  item: { id: string; updatedAt?: string },
  deletedIds: Record<string, string>
): boolean {
  const delAt = deletedIds[item.id];
  if (!delAt) return false;
  return delAt >= String(item.updatedAt || '');
}

function mergeRecordsById<T extends { id: string; updatedAt?: string }>(
  localItems: T[],
  remoteItems: T[],
  deletedIds: Record<string, string>
): T[] {
  const map = new Map<string, T>();
  for (const item of remoteItems) {
    if (!item || !item.id) continue;
    if (isDeletedByTombstone(item, deletedIds)) continue;
    map.set(item.id, item);
  }
  for (const item of localItems) {
    if (!item || !item.id) continue;
    if (isDeletedByTombstone(item, deletedIds)) continue;
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else {
      const localTs = String(item.updatedAt || '');
      const remoteTs = String(existing.updatedAt || '');
      if (localTs > remoteTs) {
        map.set(item.id, item);
      } else if (localTs === remoteTs) {
        // On equal timestamps, preserve remote reminderSent=true if the daily trigger marked it
        const localObj = item as unknown as Record<string, unknown>;
        const remoteObj = existing as unknown as Record<string, unknown>;
        if (remoteObj.reminderSent === true && localObj.reminderSent === false) {
          map.set(item.id, { ...item, reminderSent: true });
        } else {
          map.set(item.id, item);
        }
      }
    }
  }
  return Array.from(map.values());
}

function extractSyncParamsFromHash(): { url: string; token: string } {
  if (typeof window === 'undefined') return { url: '', token: '' };
  const hash = window.location.hash || '';
  if (!hash.startsWith('#sync=')) return { url: '', token: '' };
  try {
    const params = new URLSearchParams(hash.slice(1));
    const url = (params.get('sync') || '').trim();
    const token = (params.get('token') || '').trim();
    if (/^https?:\/\//i.test(url)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      return { url, token };
    }
  } catch {
    // Ignore malformed hash
  }
  return { url: '', token: '' };
}

function hasPassed705AmToday(now: Date): boolean {
  return now.getHours() > 7 || (now.getHours() === 7 && now.getMinutes() >= 5);
}

function msUntilNext705Am(now: Date): number {
  const target = new Date(now);
  target.setHours(7, 5, 0, 0);
  if (now.getTime() >= target.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return Math.max(1000, target.getTime() - now.getTime());
}

interface RemoteSheetPayload {
  departments?: DepartmentConfig[];
  tasks?: TaskItem[];
  calendarEvents?: CalendarEvent[];
  yearlyProjects?: Array<YearlyProject & { checklistJson?: string }>;
  brainDump?: BrainDumpItem[];
  staffProfiles?: RawStaffPayload[];
  settings?: Array<{ key: string; value: string; updatedAt?: string }>;
  emailHistory?: EmailLogEntry[];
}

function loadInitialWorkspace(): WorkspaceState {
  const { url: hashSyncUrl, token: hashSyncToken } = extractSyncParamsFromHash();
  if (typeof window === 'undefined') return createSeedWorkspace();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedWorkspace();
      if (hashSyncUrl) {
        return {
          ...seed,
          settings: {
            ...seed.settings,
            gasWebAppUrlOverride: hashSyncUrl,
            ...(hashSyncToken ? { syncSecret: hashSyncToken } : {}),
            offlineMode: false,
            hasPendingSync: false,
            pendingSyncCount: 0,
          },
          deletedIds: {},
        };
      }
      return { ...seed, deletedIds: {} };
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    const seed = createSeedWorkspace();
    const loadedYearly = Array.isArray(parsed.yearlyProjects)
      ? ensureAutoRecreatedYearlyProjects(parsed.yearlyProjects.map(normalizeYearlyProject))
      : seed.yearlyProjects;
    const baseSettings = parsed.settings
      ? {
          ...seed.settings,
          ...parsed.settings,
          setupChecklist: parsed.settings.setupChecklist ?? {},
        }
      : seed.settings;

    return {
      departments:
        Array.isArray(parsed.departments) && parsed.departments.length === 2
          ? (parsed.departments as [DepartmentConfig, DepartmentConfig])
          : seed.departments,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks.map(normalizeTask) : seed.tasks,
      calendarEvents: Array.isArray(parsed.calendarEvents)
        ? parsed.calendarEvents.map(normalizeCalendarEvent)
        : seed.calendarEvents,
      yearlyProjects: loadedYearly,
      brainDump: Array.isArray(parsed.brainDump)
        ? parsed.brainDump.map(normalizeBrainDumpItem)
        : seed.brainDump,
      staffProfiles: Array.isArray(parsed.staffProfiles)
        ? parsed.staffProfiles.map(normalizeStaffMember)
        : seed.staffProfiles,
      pomodoro: parsed.pomodoro ? { ...seed.pomodoro, ...parsed.pomodoro } : seed.pomodoro,
      settings: hashSyncUrl
        ? {
            ...baseSettings,
            gasWebAppUrlOverride: hashSyncUrl,
            ...(hashSyncToken ? { syncSecret: hashSyncToken } : {}),
            offlineMode: false,
          }
        : baseSettings,
      emailOutbox: Array.isArray(parsed.emailOutbox) ? parsed.emailOutbox : [],
      emailHistory: filterRecentEmailHistory(
        Array.isArray(parsed.emailHistory) ? parsed.emailHistory : [],
        3
      ),
      deletedIds: pruneDeletedIds(parsed.deletedIds),
    };
  } catch {
    const seed = createSeedWorkspace();
    return hashSyncUrl
      ? {
          ...seed,
          settings: {
            ...seed.settings,
            gasWebAppUrlOverride: hashSyncUrl,
            ...(hashSyncToken ? { syncSecret: hashSyncToken } : {}),
          },
          deletedIds: {},
        }
      : { ...seed, deletedIds: {} };
  }
}

function mergeRemoteDataIntoState(
  prev: WorkspaceState,
  d: RemoteSheetPayload,
  options?: { markEmailLogRefreshed?: boolean }
): WorkspaceState {
  const remoteTasks = Array.isArray(d.tasks) ? d.tasks.map(normalizeTask) : [];
  const remoteCalendar = Array.isArray(d.calendarEvents)
    ? d.calendarEvents.map(normalizeCalendarEvent)
    : [];
  const remoteYearly = Array.isArray(d.yearlyProjects)
    ? d.yearlyProjects.map((p) => {
        let parsedChecklist: YearlyChecklistItem[] = [];
        try {
          parsedChecklist =
            typeof p.checklistJson === 'string'
              ? (JSON.parse(p.checklistJson || '[]') as YearlyChecklistItem[])
              : p.checklist || [];
        } catch {
          parsedChecklist = [];
        }
        return normalizeYearlyProject({ ...p, checklist: parsedChecklist });
      })
    : [];
  const remoteBrainDump = Array.isArray(d.brainDump)
    ? d.brainDump.map(normalizeBrainDumpItem)
    : [];
  const remoteStaff = Array.isArray(d.staffProfiles)
    ? d.staffProfiles.map(normalizeStaffMember)
    : [];

  // Extract settings from Sheet Settings tab (defaultReminderEmail & deletedIds)
  let remoteEmail = '';
  let remoteEmailUpdatedAt = '';
  let hasRemoteEmailRow = false;
  let remoteDeletedIds: Record<string, string> = {};
  if (Array.isArray(d.settings)) {
    for (const row of d.settings) {
      if (!row || !row.key) continue;
      if (row.key === 'defaultReminderEmail') {
        hasRemoteEmailRow = true;
        remoteEmail = String(row.value || '').trim();
        remoteEmailUpdatedAt = String(row.updatedAt || '');
      } else if (row.key === 'deletedIds' && row.value) {
        try {
          const parsedDel = JSON.parse(String(row.value)) as Record<string, string>;
          if (parsedDel && typeof parsedDel === 'object') {
            remoteDeletedIds = parsedDel;
          }
        } catch {
          // Ignore malformed tombstones
        }
      }
    }
  }

  const combinedDeleted = mergeDeletedIds(prev.deletedIds, remoteDeletedIds);

  // Merge email history and keep strictly the 3 most recent days
  const mergedHistoryMap = new Map<string, EmailLogEntry>();
  for (const item of prev.emailHistory ?? []) {
    if (item && item.id) mergedHistoryMap.set(item.id, item);
  }
  if (Array.isArray(d.emailHistory)) {
    for (const item of d.emailHistory) {
      if (item && item.id) {
        mergedHistoryMap.set(item.id, {
          ...item,
          sentAt: String(item.sentAt || ''),
        });
      }
    }
  }
  const mergedHistory = filterRecentEmailHistory(
    Array.from(mergedHistoryMap.values()).sort((a, b) =>
      String(b.sentAt).localeCompare(String(a.sentAt))
    ),
    3
  );

  // Detect fresh un-synced device linking to an already-populated Sheet:
  // replace seed data cleanly with remote data so seed tasks don't pollute real records.
  const remoteHasData =
    remoteTasks.length > 0 ||
    remoteYearly.length > 0 ||
    remoteBrainDump.length > 0 ||
    remoteStaff.length > 0 ||
    (Array.isArray(d.departments) && d.departments.length === 2);
  const isFreshDevice = !prev.settings.lastSyncedAt && !prev.settings.hasPendingSync;

  let mergedDepartments: [DepartmentConfig, DepartmentConfig] = prev.departments;
  if (Array.isArray(d.departments) && d.departments.length === 2) {
    if (isFreshDevice) {
      mergedDepartments = d.departments as [DepartmentConfig, DepartmentConfig];
    } else {
      mergedDepartments = prev.departments.map((localDept) => {
        const remoteDept = d.departments?.find((rd) => rd.id === localDept.id);
        if (!remoteDept) return localDept;
        return String(remoteDept.updatedAt || '') > String(localDept.updatedAt || '')
          ? remoteDept
          : localDept;
      }) as [DepartmentConfig, DepartmentConfig];
    }
  }

  const nextTasks =
    isFreshDevice && remoteHasData
      ? remoteTasks.filter((t) => !isDeletedByTombstone(t, combinedDeleted))
      : mergeRecordsById(prev.tasks, remoteTasks, combinedDeleted);

  const nextCalendar =
    isFreshDevice && remoteHasData
      ? remoteCalendar.filter((ev) => !isDeletedByTombstone(ev, combinedDeleted))
      : mergeRecordsById(prev.calendarEvents, remoteCalendar, combinedDeleted);

  const nextYearly = ensureAutoRecreatedYearlyProjects(
    isFreshDevice && remoteHasData
      ? remoteYearly.filter((p) => !isDeletedByTombstone(p, combinedDeleted))
      : mergeRecordsById(prev.yearlyProjects, remoteYearly, combinedDeleted)
  );

  const nextBrainDump =
    isFreshDevice && remoteHasData
      ? remoteBrainDump.filter((b) => !isDeletedByTombstone(b, combinedDeleted))
      : mergeRecordsById(prev.brainDump, remoteBrainDump, combinedDeleted);

  const nextStaff =
    isFreshDevice && remoteHasData
      ? remoteStaff.filter((s) => !isDeletedByTombstone(s, combinedDeleted))
      : mergeRecordsById(prev.staffProfiles ?? [], remoteStaff, combinedDeleted);

  const localEmailUpdatedAt = String(prev.settings.defaultReminderEmailUpdatedAt || '');
  const shouldUseRemoteEmail =
    hasRemoteEmailRow &&
    (isFreshDevice ||
      (!prev.settings.defaultReminderEmail && Boolean(remoteEmail)) ||
      (Boolean(remoteEmailUpdatedAt) && remoteEmailUpdatedAt > localEmailUpdatedAt));

  const resolvedEmail = shouldUseRemoteEmail ? remoteEmail : prev.settings.defaultReminderEmail;
  const resolvedEmailUpdatedAt = shouldUseRemoteEmail
    ? remoteEmailUpdatedAt || localEmailUpdatedAt
    : localEmailUpdatedAt;

  const nowIso = new Date().toISOString();

  return {
    ...prev,
    departments: mergedDepartments,
    tasks: nextTasks,
    calendarEvents: nextCalendar,
    yearlyProjects: nextYearly,
    brainDump: nextBrainDump,
    staffProfiles: nextStaff,
    emailHistory: mergedHistory,
    deletedIds: combinedDeleted,
    settings: {
      ...prev.settings,
      defaultReminderEmail: resolvedEmail,
      defaultReminderEmailUpdatedAt: resolvedEmailUpdatedAt,
      lastSyncedAt: nowIso,
      lastEmailLogRefreshDate: options?.markEmailLogRefreshed
        ? todayISO()
        : prev.settings.lastEmailLogRefreshDate,
    },
  };
}

export function useWorkspaceStore() {
  const [state, setState] = useState<WorkspaceState>(loadInitialWorkspace);
  const [syncMessage, setSyncMessage] = useState<string>('');
  const [isSyncing, setIsSyncing] = useState(false);
  const networkOnline = useOnlineStatus();

  const offlineMode = Boolean(state.settings.offlineMode);
  const isOnline = networkOnline && !offlineMode;

  const stateRef = useRef<WorkspaceState>(state);
  stateRef.current = state;

  const syncInFlightRef = useRef(false);
  const urgentSyncRef = useRef(false);
  const forceReplaceRemoteRef = useRef(false);
  const lastRemoteCheckRef = useRef<number>(0);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevOnlineRef = useRef<boolean>(isOnline);
  const prevGasUrlRef = useRef<string>('');

  const gasWebAppUrl = useMemo(() => {
    const override = state.settings.gasWebAppUrlOverride?.trim();
    const configUrl =
      typeof window !== 'undefined' ? window.__APP_CONFIG__?.GAS_WEB_APP_URL?.trim() : '';
    return override || configUrl || '';
  }, [state.settings.gasWebAppUrlOverride]);

  const syncSecret = useMemo(() => {
    const override = state.settings.syncSecret?.trim();
    const configSecret =
      typeof window !== 'undefined' ? window.__APP_CONFIG__?.SYNC_SECRET?.trim() : '';
    return override || configSecret || '';
  }, [state.settings.syncSecret]);

  const buildGasGetUrl = useCallback(
    (action: string, targetUrl = gasWebAppUrl, token = syncSecret) => {
      const sep = targetUrl.includes('?') ? '&' : '?';
      const tokenParam = token ? `&token=${encodeURIComponent(token)}` : '';
      return `${targetUrl}${sep}action=${encodeURIComponent(action)}${tokenParam}`;
    },
    [gasWebAppUrl, syncSecret]
  );

  // Persist to localStorage immediately on every change (offline-first)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  // Helper to push a concrete snapshot to Google Sheets
  const pushSnapshotToSheets = useCallback(
    async (snapshot: WorkspaceState, targetUrl: string, token = syncSecret) => {
      const nowIso = new Date().toISOString();
      const departmentNameMap: Record<string, string> = {};
      for (const dept of snapshot.departments) {
        departmentNameMap[dept.id] = dept.name.trim() || dept.code.trim() || dept.id;
      }
      const resolveDeptName = (scopeId: string) =>
        scopeId === 'shared'
          ? 'General / Both Depts'
          : departmentNameMap[scopeId] || scopeId;

      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'syncAll',
          ...(token ? { token } : {}),
          data: {
            departments: snapshot.departments,
            tasks: snapshot.tasks.map((t) => ({
              ...t,
              departmentName: resolveDeptName(t.departmentId),
            })),
            calendarEvents: snapshot.calendarEvents,
            yearlyProjects: snapshot.yearlyProjects.map((p) => ({
              ...p,
              departmentName: resolveDeptName(p.departmentId),
            })),
            brainDump: snapshot.brainDump,
            staffProfiles: (snapshot.staffProfiles ?? []).map((s) => ({
              ...s,
              departmentName: resolveDeptName(s.departmentId),
            })),
            settings: [
              {
                key: 'defaultReminderEmail',
                value: snapshot.settings.defaultReminderEmail,
                updatedAt: snapshot.settings.defaultReminderEmailUpdatedAt || nowIso,
              },
              {
                key: 'deletedIds',
                value: JSON.stringify(pruneDeletedIds(snapshot.deletedIds)),
                updatedAt: nowIso,
              },
              {
                key: 'departmentNames',
                value: JSON.stringify(departmentNameMap),
                updatedAt: nowIso,
              },
            ],
          },
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!json.ok) {
        throw new Error(json.error || 'Sheet sync returned an error.');
      }
      return true;
    },
    [syncSecret]
  );

  // Pull latest data from Google Sheets and merge cleanly
  const pullFromGoogleSheets = useCallback(
    async (options?: { silent?: boolean; markEmailLogRefreshed?: boolean }) => {
      const silent = Boolean(options?.silent);
      if (!gasWebAppUrl) {
        if (!silent) {
          setSyncMessage('Configure your Google Apps Script URL in Setup Guide to sync across devices.');
        }
        return false;
      }
      if (!isOnline) {
        if (!silent) {
          setSyncMessage('Offline mode active — updates will sync automatically when back online.');
        }
        return false;
      }
      if (syncInFlightRef.current) return false;

      syncInFlightRef.current = true;
      setIsSyncing(true);
      try {
        const res = await fetch(buildGasGetUrl('loadAll'));
        const json = (await res.json()) as {
          ok?: boolean;
          error?: string;
          data?: RemoteSheetPayload;
        };
        if (!json.ok || !json.data) {
          throw new Error(json.error || 'Could not read workspace data from Sheet.');
        }

        const remoteData = json.data;
        lastRemoteCheckRef.current = Date.now();
        setState((prev) => {
          const merged = mergeRemoteDataIntoState(prev, remoteData, {
            markEmailLogRefreshed: options?.markEmailLogRefreshed,
          });

          // If the remote Sheet is missing departmentNames in Settings or Departments rows,
          // mark pending sync once so exact department names are pushed to Google Sheets automatically.
          const expectedDeptNamesJson = JSON.stringify(
            Object.fromEntries(
              merged.departments.map((d) => [d.id, d.name.trim() || d.code.trim() || d.id])
            )
          );
          const remoteDeptNamesRow = Array.isArray(remoteData.settings)
            ? remoteData.settings.find((r) => r && r.key === 'departmentNames')
            : undefined;
          const remoteHasBothDepts =
            Array.isArray(remoteData.departments) &&
            remoteData.departments.some(
              (d) => d && d.id === 'dept-a' && String(d.name || '').trim()
            ) &&
            remoteData.departments.some(
              (d) => d && d.id === 'dept-b' && String(d.name || '').trim()
            );
          const needsDeptBackfill =
            !remoteHasBothDepts ||
            !remoteDeptNamesRow ||
            String(remoteDeptNamesRow.value || '') !== expectedDeptNamesJson;

          return needsDeptBackfill
            ? {
                ...merged,
                settings: {
                  ...merged.settings,
                  hasPendingSync: true,
                  pendingSyncCount: (merged.settings.pendingSyncCount ?? 0) + 1,
                },
              }
            : merged;
        });
        if (!silent) {
          setSyncMessage('Loaded latest records from Google Sheets.');
        }
        return true;
      } catch (err) {
        if (!silent) {
          setSyncMessage(err instanceof Error ? err.message : 'Pull from Google Sheets failed.');
        }
        return false;
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);
      }
    },
    [gasWebAppUrl, isOnline, buildGasGetUrl]
  );

  // Bidirectional sync: pulls remote changes, merges by updatedAt + tombstones, then pushes merged state
  const syncToGoogleSheets = useCallback(
    async (explicitState?: WorkspaceState, silent = false) => {
      if (!gasWebAppUrl) {
        if (!silent) {
          setSyncMessage(
            'Saved locally. Configure your Google Apps Script URL in Setup Guide to sync across devices.'
          );
        }
        return false;
      }
      if (!isOnline) {
        if (!silent) {
          setSyncMessage('Offline mode — updates saved locally and queued to sync when back online.');
        }
        return false;
      }
      if (syncInFlightRef.current) return false;

      syncInFlightRef.current = true;
      urgentSyncRef.current = false;
      const shouldReplaceRemote = forceReplaceRemoteRef.current;
      forceReplaceRemoteRef.current = false;
      setIsSyncing(true);
      let needsFollowUpSync = false;
      try {
        const startingPendingCount = stateRef.current.settings.pendingSyncCount ?? 0;
        let mergedSnapshot = explicitState ?? stateRef.current;
        let pulledRemoteData: RemoteSheetPayload | null = null;

        // Pull first so edits made on your other devices (phone, iPad, laptop) are never overwritten
        // (Skipped when explicitly restoring a full backup so older snapshots aren't repopulated)
        if (!shouldReplaceRemote) {
          try {
            const pullRes = await fetch(buildGasGetUrl('loadAll'));
            const pullJson = (await pullRes.json()) as {
              ok?: boolean;
              error?: string;
              data?: RemoteSheetPayload;
            };
            if (!pullJson.ok && pullJson.error) {
              throw new Error(pullJson.error);
            }
            if (pullJson.ok && pullJson.data) {
              pulledRemoteData = pullJson.data;
              // Re-read latest local state so deletions made during the pull are preserved
              const latestLocal = explicitState ?? stateRef.current;
              mergedSnapshot = mergeRemoteDataIntoState(latestLocal, pullJson.data);
            }
          } catch (pullErr) {
            // Surface authorization errors immediately rather than attempting an unauthorized push
            if (pullErr instanceof Error && /unauthorized/i.test(pullErr.message)) {
              throw pullErr;
            }
            // If pull fails transiently, proceed with pushing local snapshot
          }
        }

        await pushSnapshotToSheets(mergedSnapshot, gasWebAppUrl);
        lastRemoteCheckRef.current = Date.now();

        const syncedAt = new Date().toISOString();
        setState((latest) => {
          const hadEditsDuringSync =
            !explicitState && (latest.settings.pendingSyncCount ?? 0) > startingPendingCount;
          if (hadEditsDuringSync) {
            needsFollowUpSync = true;
            // Re-merge any pulled remote changes into latest local edits so neither side is lost
            const remerged = pulledRemoteData
              ? mergeRemoteDataIntoState(latest, pulledRemoteData)
              : latest;
            return {
              ...remerged,
              settings: {
                ...remerged.settings,
                lastSyncedAt: syncedAt,
                hasPendingSync: true,
                pendingSyncCount: (remerged.settings.pendingSyncCount ?? 0) + 1,
              },
            };
          }
          return {
            ...mergedSnapshot,
            settings: {
              ...mergedSnapshot.settings,
              lastSyncedAt: syncedAt,
              hasPendingSync: false,
              pendingSyncCount: 0,
            },
          };
        });

        if (!silent) setSyncMessage('All devices synced with Google Sheets.');
        return true;
      } catch (err) {
        if (shouldReplaceRemote) {
          forceReplaceRemoteRef.current = true;
        }
        if (!silent) {
          setSyncMessage(
            err instanceof Error
              ? `Local save ok · Sheet sync error: ${err.message}`
              : 'Local save ok · Sheet sync pending.'
          );
        }
        return false;
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);
        if (needsFollowUpSync) {
          urgentSyncRef.current = true;
        }
      }
    },
    [gasWebAppUrl, isOnline, pushSnapshotToSheets, buildGasGetUrl]
  );

  // 1. Initial sync on mount or when a new Web App URL is linked
  useEffect(() => {
    if (!gasWebAppUrl || !isOnline) {
      prevGasUrlRef.current = gasWebAppUrl;
      return;
    }
    const urlChanged = prevGasUrlRef.current !== gasWebAppUrl;
    prevGasUrlRef.current = gasWebAppUrl;
    if (!urlChanged) return;

    const current = stateRef.current;
    if (current.settings.hasPendingSync) {
      void syncToGoogleSheets(undefined, true);
    } else {
      void pullFromGoogleSheets({ silent: true });
    }
  }, [gasWebAppUrl, isOnline, pullFromGoogleSheets, syncToGoogleSheets]);

  // 2. Auto-sync immediately whenever transitioning from Offline -> Online
  useEffect(() => {
    const wasOnline = prevOnlineRef.current;
    prevOnlineRef.current = isOnline;

    if (!wasOnline && isOnline && gasWebAppUrl) {
      const current = stateRef.current;
      if (current.settings.hasPendingSync) {
        void syncToGoogleSheets(undefined, false).then((ok) => {
          if (ok) {
            setSyncMessage('Back online — synced your offline updates to Google Sheets.');
          }
        });
      } else {
        void pullFromGoogleSheets({ silent: true });
      }
    }
  }, [isOnline, gasWebAppUrl, pullFromGoogleSheets, syncToGoogleSheets]);

  // 3. Debounced auto-push when local edits are pending and online (1.2s for deletions, 6s for routine edits)
  useEffect(() => {
    if (!gasWebAppUrl || !isOnline || !state.settings.hasPendingSync) return;
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    const delayMs = urgentSyncRef.current ? 1200 : 6000;
    syncTimerRef.current = setTimeout(() => {
      void syncToGoogleSheets(undefined, true);
    }, delayMs);
    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [
    state.settings.hasPendingSync,
    state.settings.pendingSyncCount,
    gasWebAppUrl,
    isOnline,
    syncToGoogleSheets,
  ]);

  // 4. Low-bandwidth cross-device sync on tab return (throttled to at most once every 5 minutes; zero idle polling)
  useEffect(() => {
    if (!gasWebAppUrl || !isOnline) return;

    const MIN_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

    const maybeSyncOnReturn = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastRemoteCheckRef.current < MIN_REFRESH_INTERVAL_MS) return;
      const current = stateRef.current;
      if (current.settings.hasPendingSync) {
        void syncToGoogleSheets(undefined, true);
      } else {
        void pullFromGoogleSheets({ silent: true });
      }
    };

    document.addEventListener('visibilitychange', maybeSyncOnReturn);

    return () => {
      document.removeEventListener('visibilitychange', maybeSyncOnReturn);
    };
  }, [gasWebAppUrl, isOnline, pullFromGoogleSheets, syncToGoogleSheets]);

  // 5. Daily 7:05 AM automatic Sent History Log refresh (with catch-up if app opens after 7:05 AM)
  useEffect(() => {
    if (!gasWebAppUrl || !isOnline) return;

    let timerId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const runEmailLogCatchup = () => {
      const now = new Date();
      const today = todayISO();
      if (
        hasPassed705AmToday(now) &&
        stateRef.current.settings.lastEmailLogRefreshDate !== today
      ) {
        void pullFromGoogleSheets({ silent: true, markEmailLogRefreshed: true });
      }
    };

    const scheduleNext705Am = () => {
      const delay = msUntilNext705Am(new Date());
      timerId = setTimeout(() => {
        if (cancelled) return;
        void pullFromGoogleSheets({ silent: true, markEmailLogRefreshed: true });
        scheduleNext705Am();
      }, delay);
    };

    runEmailLogCatchup();
    scheduleNext705Am();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        runEmailLogCatchup();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [gasWebAppUrl, isOnline, pullFromGoogleSheets]);

  // Helper to mark local edits as dirty for offline queue & auto-sync
  const markDirty = (prev: WorkspaceState) => ({
    ...prev.settings,
    hasPendingSync: true,
    pendingSyncCount: (prev.settings.pendingSyncCount ?? 0) + 1,
  });

  const toggleOfflineMode = useCallback(() => {
    setState((prev) => {
      const nextOffline = !prev.settings.offlineMode;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          offlineMode: nextOffline,
        },
      };
    });
  }, []);

  const sendTaskEmailReminder = useCallback(
    async (task: TaskItem, recipientOverride?: string): Promise<{ ok: boolean; note: string }> => {
      const to = (
        recipientOverride ||
        task.reminderEmail ||
        stateRef.current.settings.defaultReminderEmail
      ).trim();
      if (!to || !to.includes('@')) {
        return {
          ok: false,
          note: 'Enter a reminder email address on the task or in Setup first.',
        };
      }

      const matchedDept = stateRef.current.departments.find((d) => d.id === task.departmentId);
      const deptName =
        task.departmentId === 'shared'
          ? 'General School / Both Departments'
          : matchedDept?.name.trim() || matchedDept?.code.trim() || task.departmentId;
      const subject = `[HubSpace] Reminder: ${task.title}`;
      const message = [
        `Department: ${deptName}`,
        `Task: ${task.title}`,
        `Due: ${task.dueDate ? formatShortDate(task.dueDate) : 'Unscheduled'}${task.dueTime ? ` at ${formatTime12h(task.dueTime)}` : ''}`,
        `Intensity: ${task.intensity.toUpperCase()}`,
        task.description ? `Notes: ${task.description}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      if (!gasWebAppUrl || !isOnline) {
        const queuedAt = new Date().toISOString();
        const note = !isOnline
          ? 'Queued offline — waiting for connection'
          : 'Queued in outbox — Apps Script URL not set';
        const queuedEntry: EmailLogEntry = {
          id: generateId('log'),
          type: 'task-reminder',
          to,
          subject,
          status: 'queued',
          note,
          sentAt: queuedAt,
        };
        setState((prev) => ({
          ...prev,
          emailOutbox: [
            ...prev.emailOutbox,
            {
              id: generateId('mail'),
              taskId: task.id,
              to,
              subject,
              message,
              queuedAt,
            },
          ],
          emailHistory: filterRecentEmailHistory([queuedEntry, ...(prev.emailHistory ?? [])], 3),
        }));
        return {
          ok: true,
          note: !isOnline
            ? `Queued offline — will send to ${to} once back online.`
            : 'Queued in outbox (configure Google Apps Script URL to send directly).',
        };
      }

      try {
        const res = await fetch(gasWebAppUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'sendReminderEmail',
            ...(syncSecret ? { token: syncSecret } : {}),
            type: 'task-reminder',
            to,
            subject,
            message,
          }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          error?: string;
          logEntry?: EmailLogEntry;
        };
        if (!json.ok) throw new Error(json.error || 'Email delivery failed');

        const sentEntry: EmailLogEntry = json.logEntry ?? {
          id: generateId('log'),
          type: 'task-reminder',
          to,
          subject,
          status: 'sent',
          note: 'Manual push reminder',
          sentAt: new Date().toISOString(),
        };

        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === task.id
              ? { ...t, reminderSent: true, updatedAt: new Date().toISOString() }
              : t
          ),
          settings: markDirty(prev),
          emailHistory: filterRecentEmailHistory([sentEntry, ...(prev.emailHistory ?? [])], 3),
        }));
        return { ok: true, note: `Reminder email sent to ${to}.` };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Could not send email reminder.';
        const failedEntry: EmailLogEntry = {
          id: generateId('log'),
          type: 'task-reminder',
          to,
          subject,
          status: 'failed',
          note: errMsg,
          sentAt: new Date().toISOString(),
        };
        setState((prev) => ({
          ...prev,
          emailHistory: filterRecentEmailHistory([failedEntry, ...(prev.emailHistory ?? [])], 3),
        }));
        return {
          ok: false,
          note: errMsg,
        };
      }
    },
    [gasWebAppUrl, isOnline, syncSecret]
  );

  const sendChecklistStepReminder = useCallback(
    async (
      project: YearlyProject,
      step: YearlyChecklistItem,
      recipientOverride?: string
    ): Promise<{ ok: boolean; note: string }> => {
      const to = (recipientOverride || stateRef.current.settings.defaultReminderEmail).trim();
      if (!to || !to.includes('@')) {
        return {
          ok: false,
          note: 'Enter a Default Email for Task Reminders in Setup Guide first.',
        };
      }

      const matchedDept = stateRef.current.departments.find((d) => d.id === project.departmentId);
      const deptName =
        project.departmentId === 'shared'
          ? 'General School / Both Departments'
          : matchedDept?.name.trim() || matchedDept?.code.trim() || project.departmentId;
      const subject = `[HubSpace] Yearly Task Reminder: ${step.text}`;
      const message = [
        `Yearly Task: ${project.title} (AY ${project.academicYear})`,
        `Department / Scope: ${deptName}`,
        `Checklist Step: ${step.text}`,
        step.dueDate ? `Step Due Date: ${formatShortDate(step.dueDate)}` : '',
        project.peopleInvolved ? `People Involved: ${project.peopleInvolved}` : '',
        project.notes ? `Notes: ${project.notes}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const outboxKey = `step::${project.id}::${step.id}`;

      if (!gasWebAppUrl || !isOnline) {
        const queuedAt = new Date().toISOString();
        const note = !isOnline
          ? 'Queued offline — waiting for connection'
          : 'Queued in outbox — Apps Script URL not set';
        const queuedEntry: EmailLogEntry = {
          id: generateId('log'),
          type: 'task-reminder',
          to,
          subject,
          status: 'queued',
          note,
          sentAt: queuedAt,
        };
        setState((prev) => ({
          ...prev,
          emailOutbox: [
            ...prev.emailOutbox,
            {
              id: generateId('mail'),
              taskId: outboxKey,
              to,
              subject,
              message,
              queuedAt,
            },
          ],
          emailHistory: filterRecentEmailHistory([queuedEntry, ...(prev.emailHistory ?? [])], 3),
        }));
        return {
          ok: true,
          note: !isOnline
            ? `Queued offline — will send to ${to} once back online.`
            : 'Queued in outbox (configure Google Apps Script URL to send directly).',
        };
      }

      try {
        const res = await fetch(gasWebAppUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'sendReminderEmail',
            ...(syncSecret ? { token: syncSecret } : {}),
            type: 'task-reminder',
            to,
            subject,
            message,
          }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          error?: string;
          logEntry?: EmailLogEntry;
        };
        if (!json.ok) throw new Error(json.error || 'Email delivery failed');

        const sentEntry: EmailLogEntry = json.logEntry ?? {
          id: generateId('log'),
          type: 'task-reminder',
          to,
          subject,
          status: 'sent',
          note: 'Yearly checklist step reminder',
          sentAt: new Date().toISOString(),
        };

        setState((prev) => ({
          ...prev,
          yearlyProjects: prev.yearlyProjects.map((p) =>
            p.id === project.id
              ? {
                  ...p,
                  checklist: p.checklist.map((c) =>
                    c.id === step.id ? { ...c, reminderSent: true } : c
                  ),
                  updatedAt: new Date().toISOString(),
                }
              : p
          ),
          settings: markDirty(prev),
          emailHistory: filterRecentEmailHistory([sentEntry, ...(prev.emailHistory ?? [])], 3),
        }));
        return { ok: true, note: `Checklist reminder sent to ${to}.` };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Could not send email reminder.';
        const failedEntry: EmailLogEntry = {
          id: generateId('log'),
          type: 'task-reminder',
          to,
          subject,
          status: 'failed',
          note: errMsg,
          sentAt: new Date().toISOString(),
        };
        setState((prev) => ({
          ...prev,
          emailHistory: filterRecentEmailHistory([failedEntry, ...(prev.emailHistory ?? [])], 3),
        }));
        return {
          ok: false,
          note: errMsg,
        };
      }
    },
    [gasWebAppUrl, isOnline, syncSecret]
  );

  const sendTestEmail = useCallback(
    async (
      recipientOverride?: string,
      gasUrlOverride?: string,
      syncSecretOverride?: string
    ): Promise<{ ok: boolean; note: string }> => {
      const to = (recipientOverride || stateRef.current.settings.defaultReminderEmail).trim();
      const targetUrl = (gasUrlOverride || gasWebAppUrl).trim();
      const targetToken = (
        syncSecretOverride !== undefined ? syncSecretOverride : syncSecret
      ).trim();

      if (!to || !to.includes('@')) {
        return {
          ok: false,
          note: 'Enter a valid email address to send a test email.',
        };
      }
      if (!targetUrl) {
        return {
          ok: false,
          note: 'Paste your Google Apps Script Web App URL (/exec) first.',
        };
      }
      if (!isOnline) {
        return {
          ok: false,
          note: 'Offline mode active. Go back online to send a live test email.',
        };
      }

      const subject = '[HubSpace] Test Email';
      const message = [
        'This is a test email from HubSpace.',
        `Timestamp: ${formatDateTimeDisplay(new Date().toISOString())}`,
        '',
        'Your Google Apps Script email reminder connection is working.',
      ].join('\n');

      try {
        const res = await fetch(targetUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'sendTestEmail',
            ...(targetToken ? { token: targetToken } : {}),
            type: 'test',
            to,
            subject,
            message,
          }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          error?: string;
          logEntry?: EmailLogEntry;
        };
        if (!json.ok) {
          throw new Error(json.error || 'Test email delivery failed.');
        }

        const entry: EmailLogEntry = json.logEntry ?? {
          id: generateId('log'),
          type: 'test',
          to,
          subject,
          status: 'sent',
          note: 'Test email delivered',
          sentAt: new Date().toISOString(),
        };
        setState((prev) => ({
          ...prev,
          emailHistory: filterRecentEmailHistory([entry, ...(prev.emailHistory ?? [])], 3),
        }));
        return { ok: true, note: `Test email sent to ${to}.` };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Test email failed.';
        const failedEntry: EmailLogEntry = {
          id: generateId('log'),
          type: 'test',
          to,
          subject,
          status: 'failed',
          note: errMsg,
          sentAt: new Date().toISOString(),
        };
        setState((prev) => ({
          ...prev,
          emailHistory: filterRecentEmailHistory([failedEntry, ...(prev.emailHistory ?? [])], 3),
        }));
        return { ok: false, note: errMsg };
      }
    },
    [gasWebAppUrl, isOnline, syncSecret]
  );

  // Flush queued offline email reminders automatically when online & URL configured
  useEffect(() => {
    if (!isOnline || !gasWebAppUrl || state.emailOutbox.length === 0) return;
    const flush = async () => {
      const outboxCopy = [...stateRef.current.emailOutbox];
      const remaining = [...outboxCopy];
      const sentTaskIds: string[] = [];
      const flushedLogs: EmailLogEntry[] = [];
      for (const item of outboxCopy) {
        try {
          const res = await fetch(gasWebAppUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'sendReminderEmail',
              ...(syncSecret ? { token: syncSecret } : {}),
              type: 'task-reminder',
              to: item.to,
              subject: item.subject,
              message: item.message,
            }),
          });
          const json = (await res.json()) as { ok?: boolean; logEntry?: EmailLogEntry };
          if (json.ok) {
            const idx = remaining.findIndex((r) => r.id === item.id);
            if (idx !== -1) remaining.splice(idx, 1);
            sentTaskIds.push(item.taskId);
            flushedLogs.push(
              json.logEntry ?? {
                id: generateId('log'),
                type: 'task-reminder',
                to: item.to,
                subject: item.subject,
                status: 'sent',
                note: 'Sent from offline outbox',
                sentAt: new Date().toISOString(),
              }
            );
          }
        } catch {
          // Keep in outbox to retry later
        }
      }
      if (remaining.length !== outboxCopy.length) {
        const nowIso = new Date().toISOString();
        setState((prev) => ({
          ...prev,
          emailOutbox: remaining,
          tasks: prev.tasks.map((t) =>
            sentTaskIds.includes(t.id) ? { ...t, reminderSent: true, updatedAt: nowIso } : t
          ),
          yearlyProjects: prev.yearlyProjects.map((p) => {
            const matchedStepIds = sentTaskIds
              .filter((key) => key.startsWith(`step::${p.id}::`))
              .map((key) => key.slice(`step::${p.id}::`.length));
            if (matchedStepIds.length === 0) return p;
            return {
              ...p,
              checklist: p.checklist.map((c) =>
                matchedStepIds.includes(c.id) ? { ...c, reminderSent: true } : c
              ),
              updatedAt: nowIso,
            };
          }),
          settings: markDirty(prev),
          emailHistory: filterRecentEmailHistory(
            [...flushedLogs, ...(prev.emailHistory ?? [])],
            3
          ),
        }));
      }
    };
    void flush();
  }, [isOnline, gasWebAppUrl, syncSecret, state.emailOutbox.length]);

  // Mutations (every mutation updates updatedAt and marks pending sync for offline-first + multi-device sync)
  const updateDepartment = (id: DepartmentId, patch: Partial<DepartmentConfig>) => {
    setState((prev) => ({
      ...prev,
      departments: prev.departments.map((d) =>
        d.id === id ? { ...d, ...patch, updatedAt: new Date().toISOString() } : d
      ) as [DepartmentConfig, DepartmentConfig],
      settings: markDirty(prev),
    }));
  };

  const addTask = (input: Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt' | 'reminderSent'>) => {
    const now = new Date().toISOString();
    const task: TaskItem = normalizeTask({
      ...input,
      id: generateId('task'),
      reminderSent: false,
      createdAt: now,
      updatedAt: now,
    });
    setState((prev) => ({
      ...prev,
      tasks: [task, ...prev.tasks],
      settings: markDirty(prev),
    }));
    return task;
  };

  const updateTask = (id: string, patch: Partial<TaskItem>) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id ? normalizeTask({ ...t, ...patch, updatedAt: new Date().toISOString() }) : t
      ),
      settings: markDirty(prev),
    }));
  };

  const deleteTask = (id: string) => {
    urgentSyncRef.current = true;
    setState((prev) => {
      const target = prev.tasks.find((t) => t.id === id);
      const delTs = newerTimestampIso(target?.updatedAt);
      return {
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== id),
        deletedIds: { ...(prev.deletedIds ?? {}), [id]: delTs },
        settings: markDirty(prev),
      };
    });
  };

  const mergeTasks = (incoming: TaskItem[]) => {
    setState((prev) => {
      const existingIds = new Set(prev.tasks.map((t) => t.id));
      const nextDeleted = { ...(prev.deletedIds ?? {}) };
      const fresh = incoming
        .filter((t) => !existingIds.has(t.id))
        .map((t) => {
          const prevDel = nextDeleted[t.id];
          delete nextDeleted[t.id];
          return normalizeTask({ ...t, updatedAt: newerTimestampIso(prevDel || t.updatedAt) });
        });
      return {
        ...prev,
        tasks: [...fresh, ...prev.tasks],
        deletedIds: nextDeleted,
        settings: markDirty(prev),
      };
    });
  };

  const addCalendarEvent = (input: Omit<CalendarEvent, 'id' | 'updatedAt'>) => {
    const ev: CalendarEvent = normalizeCalendarEvent({
      ...input,
      id: generateId('ev'),
      updatedAt: new Date().toISOString(),
    });
    setState((prev) => ({
      ...prev,
      calendarEvents: [...prev.calendarEvents, ev],
      settings: markDirty(prev),
    }));
    return ev;
  };

  const updateCalendarEvent = (id: string, patch: Partial<CalendarEvent>) => {
    setState((prev) => ({
      ...prev,
      calendarEvents: prev.calendarEvents.map((e) =>
        e.id === id
          ? normalizeCalendarEvent({ ...e, ...patch, updatedAt: new Date().toISOString() })
          : e
      ),
      settings: markDirty(prev),
    }));
  };

  const deleteCalendarEvent = (id: string) => {
    urgentSyncRef.current = true;
    setState((prev) => {
      const target = prev.calendarEvents.find((e) => e.id === id);
      const delTs = newerTimestampIso(target?.updatedAt);
      return {
        ...prev,
        calendarEvents: prev.calendarEvents.filter((e) => e.id !== id),
        deletedIds: { ...(prev.deletedIds ?? {}), [id]: delTs },
        settings: markDirty(prev),
      };
    });
  };

  const addYearlyProject = (input: Omit<YearlyProject, 'id' | 'updatedAt'>) => {
    const proj: YearlyProject = normalizeYearlyProject({
      ...input,
      id: generateId('yp'),
      updatedAt: new Date().toISOString(),
    });
    setState((prev) => ({
      ...prev,
      yearlyProjects: [proj, ...prev.yearlyProjects],
      settings: markDirty(prev),
    }));
    return proj;
  };

  const updateYearlyProject = (id: string, patch: Partial<YearlyProject>) => {
    setState((prev) => {
      const target = prev.yearlyProjects.find((p) => p.id === id);
      if (!target) return prev;

      const updated: YearlyProject = normalizeYearlyProject({
        ...target,
        ...patch,
        updatedAt: new Date().toISOString(),
      });

      const nextList = prev.yearlyProjects.map((p) => (p.id === id ? updated : p));

      const wasComplete =
        target.checklist.length > 0 && target.checklist.every((c) => c.done);
      const isNowComplete =
        updated.checklist.length > 0 && updated.checklist.every((c) => c.done);

      if (!wasComplete && isNowComplete && updated.autoRecreateNextYear !== false) {
        const yearNum = Number(updated.academicYear);
        if (!Number.isNaN(yearNum)) {
          const nextYear = String(yearNum + 1);
          const alreadyExists = nextList.some(
            (p) =>
              projectKey(p.title, p.departmentId, p.academicYear) ===
              projectKey(updated.title, updated.departmentId, nextYear)
          );
          if (!alreadyExists) {
            return {
              ...prev,
              yearlyProjects: [cloneProjectForYear(updated, nextYear), ...nextList],
              settings: markDirty(prev),
            };
          }
        }
      }

      return {
        ...prev,
        yearlyProjects: nextList,
        settings: markDirty(prev),
      };
    });
  };

  const deleteYearlyProject = (id: string) => {
    urgentSyncRef.current = true;
    setState((prev) => {
      const target = prev.yearlyProjects.find((p) => p.id === id);
      const delTs = newerTimestampIso(target?.updatedAt);
      return {
        ...prev,
        yearlyProjects: prev.yearlyProjects.filter((p) => p.id !== id),
        deletedIds: { ...(prev.deletedIds ?? {}), [id]: delTs },
        settings: markDirty(prev),
      };
    });
  };

  const rolloverYearlyProject = (id: string, nextAcademicYear: string) => {
    setState((prev) => {
      const source = prev.yearlyProjects.find((p) => p.id === id);
      if (!source) return prev;
      const normalizedYear = normalizeAcademicYear(nextAcademicYear);
      const alreadyExists = prev.yearlyProjects.some(
        (p) =>
          projectKey(p.title, p.departmentId, p.academicYear) ===
          projectKey(source.title, source.departmentId, normalizedYear)
      );
      if (alreadyExists) return prev;
      const cloned = cloneProjectForYear(source, normalizedYear);
      return {
        ...prev,
        yearlyProjects: [cloned, ...prev.yearlyProjects],
        settings: markDirty(prev),
      };
    });
  };

  const mergeYearlyProjects = (incoming: YearlyProject[]) => {
    setState((prev) => {
      const existingIds = new Set(prev.yearlyProjects.map((p) => p.id));
      const nextDeleted = { ...(prev.deletedIds ?? {}) };
      const fresh = incoming
        .filter((p) => !existingIds.has(p.id))
        .map((p) => {
          const prevDel = nextDeleted[p.id];
          delete nextDeleted[p.id];
          return normalizeYearlyProject({ ...p, updatedAt: newerTimestampIso(prevDel || p.updatedAt) });
        });
      if (fresh.length === 0) return prev;
      return {
        ...prev,
        yearlyProjects: ensureAutoRecreatedYearlyProjects([...fresh, ...prev.yearlyProjects]),
        deletedIds: nextDeleted,
        settings: markDirty(prev),
      };
    });
  };

  const addBrainDumpItem = (
    input: Omit<BrainDumpItem, 'id' | 'createdAt' | 'updatedAt' | 'promotedToTask'>
  ) => {
    const now = new Date().toISOString();
    const item: BrainDumpItem = {
      ...input,
      id: generateId('bd'),
      promotedToTask: false,
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      brainDump: [item, ...prev.brainDump],
      settings: markDirty(prev),
    }));
    return item;
  };

  const updateBrainDumpItem = (id: string, patch: Partial<BrainDumpItem>) => {
    setState((prev) => ({
      ...prev,
      brainDump: prev.brainDump.map((b) =>
        b.id === id ? { ...b, ...patch, updatedAt: new Date().toISOString() } : b
      ),
      settings: markDirty(prev),
    }));
  };

  const deleteBrainDumpItem = (id: string) => {
    urgentSyncRef.current = true;
    setState((prev) => {
      const target = prev.brainDump.find((b) => b.id === id);
      const delTs = newerTimestampIso(target?.updatedAt);
      return {
        ...prev,
        brainDump: prev.brainDump.filter((b) => b.id !== id),
        deletedIds: { ...(prev.deletedIds ?? {}), [id]: delTs },
        settings: markDirty(prev),
      };
    });
  };

  const mergeBrainDumpItems = (incoming: BrainDumpItem[]) => {
    setState((prev) => {
      const existingIds = new Set(prev.brainDump.map((b) => b.id));
      const nextDeleted = { ...(prev.deletedIds ?? {}) };
      const fresh = incoming
        .filter((b) => !existingIds.has(b.id))
        .map((b) => {
          const prevDel = nextDeleted[b.id];
          delete nextDeleted[b.id];
          return normalizeBrainDumpItem({ ...b, updatedAt: newerTimestampIso(prevDel || b.updatedAt) });
        });
      if (fresh.length === 0) return prev;
      return {
        ...prev,
        brainDump: [...fresh, ...prev.brainDump],
        deletedIds: nextDeleted,
        settings: markDirty(prev),
      };
    });
  };

  const addStaffMember = (
    input: Omit<StaffMember, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    const now = new Date().toISOString();
    const member = normalizeStaffMember({
      ...input,
      id: generateId('staff'),
      createdAt: now,
      updatedAt: now,
    });
    setState((prev) => ({
      ...prev,
      staffProfiles: [...(prev.staffProfiles ?? []), member],
      settings: markDirty(prev),
    }));
    return member;
  };

  const updateStaffMember = (id: string, patch: Partial<StaffMember>) => {
    setState((prev) => ({
      ...prev,
      staffProfiles: (prev.staffProfiles ?? []).map((s) =>
        s.id === id
          ? normalizeStaffMember({ ...s, ...patch, updatedAt: new Date().toISOString() })
          : s
      ),
      settings: markDirty(prev),
    }));
  };

  const deleteStaffMember = (id: string) => {
    urgentSyncRef.current = true;
    setState((prev) => {
      const target = (prev.staffProfiles ?? []).find((s) => s.id === id);
      const delTs = newerTimestampIso(target?.updatedAt);
      return {
        ...prev,
        staffProfiles: (prev.staffProfiles ?? []).filter((s) => s.id !== id),
        deletedIds: { ...(prev.deletedIds ?? {}), [id]: delTs },
        settings: markDirty(prev),
      };
    });
  };

  const mergeStaffProfiles = (incoming: StaffMember[]) => {
    setState((prev) => {
      const current = prev.staffProfiles ?? [];
      const existingIds = new Set(current.map((s) => s.id));
      const nextDeleted = { ...(prev.deletedIds ?? {}) };
      const fresh = incoming
        .filter((s) => !existingIds.has(s.id))
        .map((s) => {
          const prevDel = nextDeleted[s.id];
          delete nextDeleted[s.id];
          return normalizeStaffMember({ ...s, updatedAt: newerTimestampIso(prevDel || s.updatedAt) });
        });
      if (fresh.length === 0) return prev;
      return {
        ...prev,
        staffProfiles: [...current, ...fresh],
        deletedIds: nextDeleted,
        settings: markDirty(prev),
      };
    });
  };

  const updatePomodoroSettings = (patch: Partial<WorkspaceState['pomodoro']>) => {
    const today = todayISO();
    setState((prev) => {
      const sameDay = prev.pomodoro.lastSessionDate === today;
      return {
        ...prev,
        pomodoro: {
          ...prev.pomodoro,
          sessionsCompletedToday: sameDay ? prev.pomodoro.sessionsCompletedToday : 0,
          lastSessionDate: today,
          ...patch,
        },
      };
    });
  };

  const incrementPomodoroSession = () => {
    const today = todayISO();
    setState((prev) => {
      const sameDay = prev.pomodoro.lastSessionDate === today;
      return {
        ...prev,
        pomodoro: {
          ...prev.pomodoro,
          sessionsCompletedToday: (sameDay ? prev.pomodoro.sessionsCompletedToday : 0) + 1,
          lastSessionDate: today,
        },
      };
    });
  };

  const updateSettings = (patch: Partial<WorkspaceState['settings']>) => {
    setState((prev) => {
      const emailChanged =
        patch.defaultReminderEmail !== undefined &&
        patch.defaultReminderEmail !== prev.settings.defaultReminderEmail;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          ...patch,
          ...(emailChanged
            ? {
                defaultReminderEmailUpdatedAt: newerTimestampIso(
                  prev.settings.defaultReminderEmailUpdatedAt
                ),
                hasPendingSync: true,
                pendingSyncCount: (prev.settings.pendingSyncCount ?? 0) + 1,
              }
            : {}),
        },
      };
    });
  };

  const toggleSetupStep = (stepId: string) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        setupChecklist: {
          ...(prev.settings.setupChecklist ?? {}),
          [stepId]: !prev.settings.setupChecklist?.[stepId],
        },
      },
    }));
  };

  const clearEmailHistory = () => {
    setState((prev) => ({ ...prev, emailHistory: [] }));
    if (gasWebAppUrl && isOnline) {
      void fetch(gasWebAppUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'clearEmailLog',
          ...(syncSecret ? { token: syncSecret } : {}),
        }),
      }).catch(() => {
        // Ignore network errors when clearing remote email log
      });
    }
  };

  const restoreFullBackup = (backup: WorkspaceState) => {
    urgentSyncRef.current = true;
    forceReplaceRemoteRef.current = true;
    setState((prev) => {
      const nextDeleted: Record<string, string> = {
        ...pruneDeletedIds(prev.deletedIds),
        ...pruneDeletedIds(backup.deletedIds),
      };
      const restoredTasks = (Array.isArray(backup.tasks) ? backup.tasks : []).map((t) => {
        const prevDel = nextDeleted[t.id];
        delete nextDeleted[t.id];
        return normalizeTask({ ...t, updatedAt: newerTimestampIso(prevDel || t.updatedAt) });
      });
      const restoredYearly = (Array.isArray(backup.yearlyProjects)
        ? backup.yearlyProjects
        : []
      ).map((p) => {
        const prevDel = nextDeleted[p.id];
        delete nextDeleted[p.id];
        return normalizeYearlyProject({
          ...p,
          updatedAt: newerTimestampIso(prevDel || p.updatedAt),
        });
      });
      const restoredEvents = (Array.isArray(backup.calendarEvents)
        ? backup.calendarEvents
        : []
      ).map((e) => {
        const prevDel = nextDeleted[e.id];
        delete nextDeleted[e.id];
        return normalizeCalendarEvent({
          ...e,
          updatedAt: newerTimestampIso(prevDel || e.updatedAt),
        });
      });
      const restoredDump = (Array.isArray(backup.brainDump) ? backup.brainDump : []).map((b) => {
        const prevDel = nextDeleted[b.id];
        delete nextDeleted[b.id];
        return normalizeBrainDumpItem({
          ...b,
          updatedAt: newerTimestampIso(prevDel || b.updatedAt),
        });
      });
      const restoredStaff = (Array.isArray(backup.staffProfiles)
        ? backup.staffProfiles
        : []
      ).map((s) => {
        const prevDel = nextDeleted[s.id];
        delete nextDeleted[s.id];
        return normalizeStaffMember({
          ...s,
          updatedAt: newerTimestampIso(prevDel || s.updatedAt),
        });
      });

      // Tombstone items that existed locally right before restore but aren't in the backup
      const restoredIdSet = new Set([
        ...restoredTasks.map((i) => i.id),
        ...restoredYearly.map((i) => i.id),
        ...restoredEvents.map((i) => i.id),
        ...restoredDump.map((i) => i.id),
        ...restoredStaff.map((i) => i.id),
      ]);
      for (const existing of [
        ...prev.tasks,
        ...prev.yearlyProjects,
        ...prev.calendarEvents,
        ...prev.brainDump,
        ...(prev.staffProfiles ?? []),
      ]) {
        if (!restoredIdSet.has(existing.id)) {
          nextDeleted[existing.id] = newerTimestampIso(existing.updatedAt);
        }
      }

      return {
        ...backup,
        tasks: restoredTasks,
        yearlyProjects: restoredYearly,
        calendarEvents: restoredEvents,
        brainDump: restoredDump,
        staffProfiles: restoredStaff,
        emailHistory: filterRecentEmailHistory(
          Array.isArray(backup.emailHistory) ? backup.emailHistory : [],
          3
        ),
        deletedIds: nextDeleted,
        settings: {
          ...prev.settings,
          ...backup.settings,
          gasWebAppUrlOverride:
            backup.settings?.gasWebAppUrlOverride || prev.settings.gasWebAppUrlOverride,
          syncSecret: backup.settings?.syncSecret ?? prev.settings.syncSecret,
          hasPendingSync: true,
          pendingSyncCount: (prev.settings.pendingSyncCount ?? 0) + 1,
        },
      };
    });
  };

  const clearSampleData = () => {
    const taskSampleSet = new Set<string>(SAMPLE_DATA_IDS.tasks);
    const eventSampleSet = new Set<string>(SAMPLE_DATA_IDS.calendarEvents);
    const yearlySampleSet = new Set<string>(SAMPLE_DATA_IDS.yearlyProjects);
    const dumpSampleSet = new Set<string>(SAMPLE_DATA_IDS.brainDump);

    const current = stateRef.current;
    const removedTasks = current.tasks.filter((t) => taskSampleSet.has(t.id));
    const removedEvents = current.calendarEvents.filter((e) => eventSampleSet.has(e.id));
    const removedYearly = current.yearlyProjects.filter((p) => yearlySampleSet.has(p.id));
    const removedDump = current.brainDump.filter((b) => dumpSampleSet.has(b.id));

    const total =
      removedTasks.length +
      removedEvents.length +
      removedYearly.length +
      removedDump.length;

    if (total === 0) {
      return { tasks: 0, yearlyProjects: 0, brainDump: 0, total: 0 };
    }

    const tombstones: Record<string, string> = {};
    const existingUpdatedById = new Map<string, string>();
    for (const item of [
      ...current.tasks,
      ...current.calendarEvents,
      ...current.yearlyProjects,
      ...current.brainDump,
    ]) {
      existingUpdatedById.set(item.id, item.updatedAt);
    }
    for (const id of [
      ...SAMPLE_DATA_IDS.tasks,
      ...SAMPLE_DATA_IDS.calendarEvents,
      ...SAMPLE_DATA_IDS.yearlyProjects,
      ...SAMPLE_DATA_IDS.brainDump,
    ]) {
      tombstones[id] = newerTimestampIso(existingUpdatedById.get(id));
    }

    urgentSyncRef.current = true;
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => !taskSampleSet.has(t.id)),
      calendarEvents: prev.calendarEvents.filter((e) => !eventSampleSet.has(e.id)),
      yearlyProjects: prev.yearlyProjects.filter((p) => !yearlySampleSet.has(p.id)),
      brainDump: prev.brainDump.filter((b) => !dumpSampleSet.has(b.id)),
      deletedIds: { ...(prev.deletedIds ?? {}), ...tombstones },
      settings: markDirty(prev),
    }));

    return {
      tasks: removedTasks.length,
      yearlyProjects: removedYearly.length,
      brainDump: removedDump.length,
      total,
    };
  };

  return {
    state,
    isOnline,
    networkOnline,
    offlineMode,
    pendingSyncCount: state.settings.pendingSyncCount ?? 0,
    hasPendingSync: Boolean(state.settings.hasPendingSync),
    isSyncing,
    syncMessage,
    gasWebAppUrl,
    syncSecret,
    toggleOfflineMode,
    syncToGoogleSheets,
    pullFromGoogleSheets,
    sendTaskEmailReminder,
    sendChecklistStepReminder,
    sendTestEmail,
    clearEmailHistory,
    clearSampleData,
    updateDepartment,
    addTask,
    updateTask,
    deleteTask,
    mergeTasks,
    addCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    addYearlyProject,
    updateYearlyProject,
    deleteYearlyProject,
    rolloverYearlyProject,
    mergeYearlyProjects,
    addBrainDumpItem,
    updateBrainDumpItem,
    deleteBrainDumpItem,
    mergeBrainDumpItems,
    addStaffMember,
    updateStaffMember,
    deleteStaffMember,
    mergeStaffProfiles,
    updatePomodoroSettings,
    incrementPomodoroSession,
    updateSettings,
    toggleSetupStep,
    restoreFullBackup,
  };
}
