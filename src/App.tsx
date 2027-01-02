import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  Columns2,
  DatabaseBackup,
  LayoutDashboard,
  Lightbulb,
  Moon,
  RefreshCw,
  Settings,
  Sun,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { BackupView } from './components/BackupView';
import { BrainDumpView } from './components/BrainDumpView';
import { CalendarView } from './components/CalendarView';
import { DashboardView } from './components/DashboardView';
import { PomodoroWidget } from './components/PomodoroWidget';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SetupGuideView } from './components/SetupGuideView';
import { SplitTasksView } from './components/SplitTasksView';
import { StaffOverviewView } from './components/StaffOverviewView';
import { UpdateNotificationModal } from './components/UpdateNotificationModal';
import { YearlyProjectsView } from './components/YearlyProjectsView';
import { usePomodoroTimer } from './hooks/usePomodoroTimer';
import { useTheme } from './hooks/useTheme';
import { useWorkspaceStore } from './hooks/useWorkspaceStore';
import type { ActiveTab } from './types';
import {
  applyAppUpdate,
  dismissUpdateNotification,
  onUpdateAvailable,
  type PendingUpdateInfo,
} from './utils/pwaUpdate';

interface NavItem {
  id: ActiveTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', mobileLabel: 'Home', icon: LayoutDashboard },
  { id: 'tasks', label: 'Individual Tasks', mobileLabel: 'Tasks', icon: Columns2 },
  { id: 'yearly', label: 'Yearly Tasks', mobileLabel: 'Yearly', icon: CheckSquare },
  { id: 'calendar', label: 'Tasks Calendar', mobileLabel: 'Calendar', icon: CalendarDays },
  { id: 'braindump', label: 'Brain Dump', mobileLabel: 'Dump', icon: Lightbulb },
  { id: 'staff', label: 'Staff Overview', mobileLabel: 'Staff', icon: Users },
  { id: 'backup', label: 'Backup & Export', mobileLabel: 'Backup', icon: DatabaseBackup },
  { id: 'setup', label: 'Setup Guide', mobileLabel: 'Setup', icon: BookOpen },
];

const MOBILE_BOTTOM_NAV_IDS: ActiveTab[] = [
  'dashboard',
  'tasks',
  'yearly',
  'calendar',
  'braindump',
  'staff',
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [pendingUpdate, setPendingUpdate] = useState<PendingUpdateInfo | null>(null);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const mobileToolsRef = useRef<HTMLDivElement | null>(null);
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    return onUpdateAvailable(setPendingUpdate);
  }, []);

  useEffect(() => {
    if (!mobileToolsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (mobileToolsRef.current && !mobileToolsRef.current.contains(e.target as Node)) {
        setMobileToolsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [mobileToolsOpen]);
  const {
    state,
    isOnline,
    networkOnline,
    offlineMode,
    pendingSyncCount,
    hasPendingSync,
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
  } = useWorkspaceStore();

  const pomodoroTimer = usePomodoroTimer(state.pomodoro, incrementPomodoroSession);
  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-slate-200 lg:bg-white lg:p-4 dark:lg:border-slate-800 dark:lg:bg-slate-900">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="px-2 py-2">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50">
                  HubSpace
                </span>
              </div>
            </div>

            <nav aria-label="Workspace navigation" className="mt-6 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex min-h-[40px] w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-teal-600 dark:text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Offline & Google Sheets Sync Footer */}
          <div className="shrink-0 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="px-2 text-xs text-slate-500 dark:text-slate-400">
              {!isOnline
                ? pendingSyncCount > 0
                  ? `Offline · ${pendingSyncCount} update${pendingSyncCount === 1 ? '' : 's'} queued`
                  : 'Offline · Updates save locally'
                : isSyncing
                ? 'Syncing across devices...'
                : hasPendingSync && gasWebAppUrl
                ? `${pendingSyncCount} update${pendingSyncCount === 1 ? '' : 's'} ready to sync`
                : gasWebAppUrl
                ? 'Online · Multi-device sync on'
                : 'Online · Local storage ready'}
            </div>
            <div className="mt-2 space-y-1.5">
              <button
                type="button"
                onClick={toggleOfflineMode}
                disabled={!networkOnline && !offlineMode}
                className={`flex min-h-[36px] w-full items-center justify-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                  offlineMode
                    ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {offlineMode ? (
                  <>
                    <Wifi className="h-3.5 w-3.5" />
                    <span>Go Online &amp; Sync</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3.5 w-3.5" />
                    <span>Work Offline</span>
                  </>
                )}
              </button>
              {gasWebAppUrl && (
                <button
                  type="button"
                  onClick={() => void syncToGoogleSheets()}
                  disabled={isSyncing || !isOnline}
                  className="flex min-h-[36px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Syncing Sheet...' : 'Sync All Devices'}</span>
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* Main Viewport */}
        <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
          {/* Top Header Bar (single row, compact on mobile <= 52px) */}
          <header className="sticky top-0 z-30 flex h-13 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 backdrop-blur-md sm:h-15 sm:gap-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
            {/* Zone 1: Brand / Active View Title */}
            <div className="flex min-w-0 items-center gap-3">
              <span className="font-display text-sm font-bold tracking-tight text-slate-900 lg:hidden dark:text-slate-100 whitespace-nowrap shrink-0">
                HubSpace
              </span>
              <span className="hidden font-display text-base font-semibold text-slate-900 lg:inline dark:text-slate-100 whitespace-nowrap truncate">
                {currentNav.label}
              </span>
            </div>

            {/* Zone 2: Compact Pomodoro quick timer (always on sm+, shown on mobile when actively running) */}
            <div className={`${pomodoroTimer.running ? 'flex' : 'hidden sm:flex'} items-center`}>
              <PomodoroWidget
                compact
                pomodoro={state.pomodoro}
                timer={pomodoroTimer}
                tasks={state.tasks}
                departments={state.departments}
                onUpdateSettings={updatePomodoroSettings}
              />
            </div>

            {/* Zone 3: Mobile Offline & Sync icons + Install App + Mobile Backup/Setup Menu + Light/Dark toggle */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {/* Mobile-only Multi-Device Sync Status / Trigger (icon-only) */}
              <button
                type="button"
                onClick={() => {
                  if (gasWebAppUrl) {
                    void syncToGoogleSheets();
                  } else {
                    setActiveTab('setup');
                  }
                }}
                disabled={Boolean(gasWebAppUrl && (isSyncing || !isOnline))}
                title={
                  !gasWebAppUrl
                    ? 'Set up Google Sheets sync for all devices'
                    : isSyncing
                    ? 'Syncing across devices...'
                    : !isOnline
                    ? pendingSyncCount > 0
                      ? `Offline · ${pendingSyncCount} update(s) queued to sync`
                      : 'Offline · Will sync when online'
                    : hasPendingSync
                    ? `${pendingSyncCount} update(s) pending sync — tap to sync now`
                    : 'All devices synced — tap to refresh'
                }
                aria-label={
                  !gasWebAppUrl
                    ? 'Configure multi-device sync'
                    : isSyncing
                    ? 'Syncing across devices'
                    : !isOnline
                    ? 'Offline — sync paused'
                    : hasPendingSync
                    ? 'Sync pending updates'
                    : 'All devices synced'
                }
                className={`relative inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors lg:hidden disabled:opacity-60 ${
                  !gasWebAppUrl
                    ? 'border-slate-200 bg-white text-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500 dark:hover:bg-slate-800'
                    : !isOnline || hasPendingSync
                    ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'border-teal-200 bg-teal-50/70 text-teal-700 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300'
                }`}
              >
                <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
                {gasWebAppUrl && (
                  <span
                    aria-hidden="true"
                    className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${
                      !isOnline || hasPendingSync
                        ? 'bg-amber-500'
                        : 'bg-teal-500'
                    }`}
                  />
                )}
              </button>

              {/* Mobile-only Work Offline Toggle (icon-only) */}
              <button
                type="button"
                onClick={toggleOfflineMode}
                disabled={!networkOnline && !offlineMode}
                title={
                  !networkOnline
                    ? 'No internet connection — working offline'
                    : offlineMode
                    ? 'Offline mode active — tap to go online and sync'
                    : 'Work offline'
                }
                aria-label={
                  offlineMode ? 'Go online and sync' : 'Switch to offline mode'
                }
                className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors lg:hidden disabled:opacity-60 ${
                  !isOnline
                    ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {!isOnline ? (
                  <WifiOff className="h-4 w-4" />
                ) : (
                  <Wifi className="h-4 w-4" />
                )}
              </button>

              <PWAInstallButton />

              {/* Mobile-only Backup & Setup Menu */}
              <div ref={mobileToolsRef} className="relative lg:hidden">
                <button
                  type="button"
                  onClick={() => setMobileToolsOpen((o) => !o)}
                  aria-expanded={mobileToolsOpen}
                  aria-label="Backup and Setup menu"
                  title="Backup & Setup"
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                    activeTab === 'backup' || activeTab === 'setup'
                      ? 'border-teal-500 bg-teal-50 text-teal-700 dark:border-teal-600 dark:bg-teal-950/60 dark:text-teal-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Settings className="h-4 w-4" />
                </button>
                {mobileToolsOpen && (
                  <div className="absolute right-0 top-full z-50 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('backup');
                        setMobileToolsOpen(false);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                        activeTab === 'backup'
                          ? 'bg-slate-900 text-white dark:bg-teal-600'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <DatabaseBackup className="h-4 w-4 shrink-0" />
                      <span>Backup &amp; Export</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('setup');
                        setMobileToolsOpen(false);
                      }}
                      className={`mt-0.5 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                        activeTab === 'setup'
                          ? 'bg-slate-900 text-white dark:bg-teal-600'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <BookOpen className="h-4 w-4 shrink-0" />
                      <span>Setup Guide</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={
                  theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
                }
                title={
                  theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
                }
                className="inline-flex h-9 w-9 xl:h-auto xl:min-h-[40px] xl:w-auto items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white xl:px-3 xl:py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-4 w-4 xl:h-3.5 xl:w-3.5 text-amber-400" />
                    <span className="hidden xl:inline">Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4 xl:h-3.5 xl:w-3.5 text-slate-600" />
                    <span className="hidden xl:inline">Dark</span>
                  </>
                )}
              </button>
            </div>
          </header>

          {/* Main Content Container */}
          <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
            {activeTab === 'dashboard' && (
              <DashboardView
                departments={state.departments}
                tasks={state.tasks}
                yearlyProjects={state.yearlyProjects}
                pomodoro={state.pomodoro}
                pomodoroTimer={pomodoroTimer}
                defaultReminderEmail={state.settings.defaultReminderEmail}
                onUpdateDepartment={updateDepartment}
                onUpdateTask={updateTask}
                onAddTask={addTask}
                onSendReminderEmail={sendTaskEmailReminder}
                onUpdatePomodoro={updatePomodoroSettings}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'tasks' && (
              <SplitTasksView
                departments={state.departments}
                tasks={state.tasks}
                defaultReminderEmail={state.settings.defaultReminderEmail}
                onAddTask={addTask}
                onUpdateTask={updateTask}
                onDeleteTask={deleteTask}
                onMergeTasks={mergeTasks}
                onSendReminderEmail={sendTaskEmailReminder}
              />
            )}

            {activeTab === 'calendar' && (
              <CalendarView
                departments={state.departments}
                tasks={state.tasks}
                yearlyProjects={state.yearlyProjects}
                onUpdateTask={updateTask}
                onUpdateYearlyProject={updateYearlyProject}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'yearly' && (
              <YearlyProjectsView
                departments={state.departments}
                projects={state.yearlyProjects}
                defaultReminderEmail={state.settings.defaultReminderEmail}
                onAddProject={addYearlyProject}
                onUpdateProject={updateYearlyProject}
                onDeleteProject={deleteYearlyProject}
                onRolloverProject={rolloverYearlyProject}
                onSendChecklistStepReminder={sendChecklistStepReminder}
                onPromoteToTask={addTask}
              />
            )}

            {activeTab === 'braindump' && (
              <BrainDumpView
                departments={state.departments}
                items={state.brainDump}
                defaultReminderEmail={state.settings.defaultReminderEmail}
                onAddItem={addBrainDumpItem}
                onUpdateItem={updateBrainDumpItem}
                onDeleteItem={deleteBrainDumpItem}
                onPromoteToTask={addTask}
              />
            )}

            {activeTab === 'staff' && (
              <StaffOverviewView
                departments={state.departments}
                staffProfiles={state.staffProfiles ?? []}
                defaultReminderEmail={state.settings.defaultReminderEmail}
                onAddStaff={addStaffMember}
                onUpdateStaff={updateStaffMember}
                onDeleteStaff={deleteStaffMember}
                onPromoteToTask={addTask}
              />
            )}

            {activeTab === 'backup' && (
              <BackupView
                workspaceState={state}
                onMergeTasks={mergeTasks}
                onMergeYearlyProjects={mergeYearlyProjects}
                onMergeBrainDump={mergeBrainDumpItems}
                onMergeStaffProfiles={mergeStaffProfiles}
                onRestoreWorkspace={restoreFullBackup}
                onClearSampleData={clearSampleData}
              />
            )}

            {activeTab === 'setup' && (
              <SetupGuideView
                settings={state.settings}
                emailHistory={state.emailHistory}
                resolvedGasUrl={gasWebAppUrl}
                resolvedSyncSecret={syncSecret}
                isOnline={isOnline}
                networkOnline={networkOnline}
                offlineMode={offlineMode}
                pendingSyncCount={pendingSyncCount}
                isSyncing={isSyncing}
                syncMessage={syncMessage}
                onToggleOfflineMode={toggleOfflineMode}
                onUpdateSettings={updateSettings}
                onToggleSetupStep={toggleSetupStep}
                onSyncNow={() => syncToGoogleSheets()}
                onPullNow={() => pullFromGoogleSheets()}
                onSendTestEmail={sendTestEmail}
                onClearEmailHistory={clearEmailHistory}
              />
            )}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Tab Navigation (6 primary tabs; Backup & Setup live in top-bar menu) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-14 grid-cols-6 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-900/95"
      >
        {NAV_ITEMS.filter((item) => MOBILE_BOTTOM_NAV_IDS.includes(item.id)).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                active
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate max-w-[54px]">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Once-per-update notification pop-up */}
      {pendingUpdate && (
        <UpdateNotificationModal
          updateInfo={pendingUpdate}
          onUpdateNow={applyAppUpdate}
          onDismiss={dismissUpdateNotification}
        />
      )}

      {/* Non-intrusive Offline Mode Toast (positioned bottom-right on desktop so it never overlaps the sidebar) */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-16 left-4 right-4 z-50 flex items-center justify-between gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 shadow-md sm:right-auto lg:bottom-4 lg:left-auto lg:right-4 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>
            Offline mode —{' '}
            {pendingSyncCount > 0
              ? `${pendingSyncCount} update${pendingSyncCount === 1 ? '' : 's'} will sync when online`
              : 'changes saved locally'}
          </span>
          {offlineMode && networkOnline && (
            <button
              type="button"
              onClick={toggleOfflineMode}
              className="rounded border border-amber-400/70 bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-white dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-100"
            >
              Go Online
            </button>
          )}
        </div>
      )}
    </div>
  );
}
