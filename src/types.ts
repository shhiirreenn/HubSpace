export type DepartmentId = 'dept-a' | 'dept-b';
export type ScopeId = DepartmentId | 'shared';

export interface DepartmentConfig {
  id: DepartmentId;
  name: string;
  code: string;
  leadFocus: string;
  updatedAt: string;
}

export type TaskIntensity = 'high' | 'medium' | 'low';
export type TaskStatus = 'todo' | 'in-progress' | 'done';

export interface TaskItem {
  id: string;
  departmentId: ScopeId;
  title: string;
  description: string;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:mm or ''
  intensity: TaskIntensity;
  status: TaskStatus;
  assignee: string;
  emailReminderEnabled: boolean;
  reminderEmail: string;
  reminderDaysBefore: number; // defaults to 3
  reminderDate: string; // YYYY-MM-DD or ''
  reminderSent: boolean;
  isTopPriority: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CalendarEventType = 'meeting' | 'iep' | 'deadline' | 'training';

export interface CalendarEvent {
  id: string;
  departmentId: ScopeId;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm or ''
  endTime: string; // HH:mm or ''
  eventType: CalendarEventType;
  location: string;
  notes: string;
  updatedAt: string;
}

export interface YearlyChecklistItem {
  id: string;
  text: string;
  done: boolean;
  owner?: string;
  dueDate?: string; // optional YYYY-MM-DD mini due date
  emailReminderEnabled?: boolean;
  reminderSent?: boolean;
  promotedToTask?: boolean;
}

export interface YearlyProject {
  id: string;
  departmentId: ScopeId;
  title: string;
  academicYear: string; // Single calendar year e.g. '2026'
  targetMonth: string;
  peopleInvolved: string;
  notes: string;
  isNewlyInitiated: boolean;
  autoRecreateNextYear: boolean;
  checklist: YearlyChecklistItem[];
  updatedAt: string;
}

export type BrainDumpCategory = 'idea' | 'agenda' | 'reflection';

export interface BrainDumpItem {
  id: string;
  departmentId: ScopeId;
  category: BrainDumpCategory;
  content: string;
  promotedToTask: boolean;
  createdAt: string;
  updatedAt: string;
}


export interface PomodoroSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsCompletedToday: number;
  lastSessionDate: string;
}

export interface WorkspaceSettings {
  defaultReminderEmail: string;
  defaultReminderEmailUpdatedAt?: string;
  gasWebAppUrlOverride: string;
  syncSecret?: string;
  setupChecklist: Record<string, boolean>;
  lastSyncedAt: string;
  offlineMode?: boolean;
  hasPendingSync?: boolean;
  pendingSyncCount?: number;
  lastEmailLogRefreshDate?: string;
}

export interface QueuedEmailReminder {
  id: string;
  taskId: string;
  to: string;
  subject: string;
  message: string;
  queuedAt: string;
}

export interface EmailLogEntry {
  id: string;
  type: 'test' | 'task-reminder' | 'scheduled-digest';
  to: string;
  subject: string;
  status: 'sent' | 'queued' | 'failed';
  note?: string;
  sentAt: string;
}

export type StaffAdopterType =
  | 'innovator'
  | 'early_adopt'
  | 'early_maj'
  | 'late_maj'
  | 'laggard';

export type VroomStyle = 'AI' | 'AII' | 'CI' | 'CII' | 'GII';

export type StaffWinCategory =
  | 'student-impact'
  | 'pedagogy'
  | 'team-support'
  | 'innovation'
  | 'leadership';

export interface StaffWinEntry {
  id: string;
  date: string; // YYYY-MM-DD
  text: string;
  category: StaffWinCategory;
  acknowledged: boolean;
}

export interface StaffMember {
  id: string;
  departmentId: DepartmentId;
  name: string;
  role: string;
  adopterType: StaffAdopterType;
  teachHrs: number;
  devHrs: number;
  committees: string[];
  customComms: string[];
  cluster: string;
  adhoc: string;
  strengths: string[];
  interests: string;
  emerging: string;
  wins: StaffWinEntry[];
  challenge: string;
  devRes: string;
  connector: 'yes' | 'no';
  externalTie: string;
  resilience: number; // 1..5
  autoPref: number; // 1..5
  netBreadth: number; // 1..5
  task: string;
  rationale: string;
  vroomChoice: VroomStyle;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceState {
  departments: [DepartmentConfig, DepartmentConfig];
  tasks: TaskItem[];
  calendarEvents: CalendarEvent[];
  yearlyProjects: YearlyProject[];
  brainDump: BrainDumpItem[];
  staffProfiles: StaffMember[];
  pomodoro: PomodoroSettings;
  settings: WorkspaceSettings;
  emailOutbox: QueuedEmailReminder[];
  emailHistory: EmailLogEntry[];
  deletedIds?: Record<string, string>;
}

export type ActiveTab =
  | 'dashboard'
  | 'tasks'
  | 'calendar'
  | 'yearly'
  | 'braindump'
  | 'staff'
  | 'backup'
  | 'setup';

export interface SuggestedPriority {
  task: TaskItem;
  score: number;
  reasons: string[];
}
