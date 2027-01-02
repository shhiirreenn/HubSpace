import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Link2,
  Mail,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import gasCodeRaw from '../../backend/Code.gs?raw';
import type { EmailLogEntry, WorkspaceSettings } from '../types';
import {
  checkForAppUpdate,
  forceRefreshAppCache,
  getAppBuildTime,
} from '../utils/pwaUpdate';
import { filterRecentEmailHistory, formatDateTimeDisplay } from '../utils/workspace';

interface SetupGuideViewProps {
  settings: WorkspaceSettings;
  emailHistory: EmailLogEntry[];
  resolvedGasUrl: string;
  resolvedSyncSecret: string;
  isOnline: boolean;
  networkOnline: boolean;
  offlineMode: boolean;
  pendingSyncCount: number;
  isSyncing: boolean;
  syncMessage: string;
  onToggleOfflineMode: () => void;
  onUpdateSettings: (patch: Partial<WorkspaceSettings>) => void;
  onToggleSetupStep: (stepId: string) => void;
  onSyncNow: () => Promise<boolean>;
  onPullNow: () => Promise<boolean>;
  onSendTestEmail: (
    recipientOverride?: string,
    gasUrlOverride?: string,
    syncSecretOverride?: string
  ) => Promise<{ ok: boolean; note: string }>;
  onClearEmailHistory: () => void;
}

interface SetupStep {
  id: string;
  number: string;
  title: string;
  description: React.ReactNode;
  hasCopyScript?: boolean;
}

const TYPE_LABELS: Record<EmailLogEntry['type'], string> = {
  test: 'Test Email',
  'task-reminder': 'Task Reminder',
  'scheduled-digest': 'Daily Digest',
};

export const SetupGuideView: React.FC<SetupGuideViewProps> = ({
  settings,
  emailHistory,
  resolvedGasUrl,
  resolvedSyncSecret,
  isOnline,
  networkOnline,
  offlineMode,
  pendingSyncCount,
  isSyncing,
  syncMessage,
  onToggleOfflineMode,
  onUpdateSettings,
  onToggleSetupStep,
  onSyncNow,
  onPullNow,
  onSendTestEmail,
  onClearEmailHistory,
}) => {
  const [defaultEmail, setDefaultEmail] = useState(settings.defaultReminderEmail);
  const [urlOverride, setUrlOverride] = useState(settings.gasWebAppUrlOverride);
  const [syncSecretDraft, setSyncSecretDraft] = useState(settings.syncSecret || '');
  const [showSecret, setShowSecret] = useState(false);
  const [testEmailTarget, setTestEmailTarget] = useState(settings.defaultReminderEmail);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testNotice, setTestNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedDeviceLink, setCopiedDeviceLink] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateNotice, setUpdateNotice] = useState('');
  const buildTime = useMemo(() => getAppBuildTime(), []);

  // Keep form inputs in sync when remote pulls or device sync links update settings
  useEffect(() => {
    setDefaultEmail(settings.defaultReminderEmail);
    setTestEmailTarget((prev) => (prev ? prev : settings.defaultReminderEmail));
  }, [settings.defaultReminderEmail]);

  useEffect(() => {
    setUrlOverride(settings.gasWebAppUrlOverride);
  }, [settings.gasWebAppUrlOverride]);

  useEffect(() => {
    setSyncSecretDraft(settings.syncSecret || '');
  }, [settings.syncSecret]);

  const checklist = settings.setupChecklist ?? {};
  const recentEmailHistory = useMemo(
    () => filterRecentEmailHistory(emailHistory, 3),
    [emailHistory]
  );

  const steps: SetupStep[] = [
    {
      id: 'create-sheet',
      number: '01',
      title: 'Create your free Google Sheet & open Apps Script',
      description: (
        <>
          Open Google Sheets and create a blank spreadsheet named{' '}
          <strong>HubSpace Workspace</strong>. In the top menu, click{' '}
          <strong>Extensions &rarr; Apps Script</strong>.
        </>
      ),
    },
    {
      id: 'paste-script',
      number: '02',
      title: 'Paste the Google Apps Script code into Code.gs',
      description: (
        <>
          In the Apps Script editor, select everything inside{' '}
          <code className="font-mono text-xs">Code.gs</code> and delete it. Click{' '}
          <strong>Copy Code.gs</strong> below, paste the code into{' '}
          <code className="font-mono text-xs">Code.gs</code>, and click the{' '}
          <strong>Save</strong> icon.
        </>
      ),
      hasCopyScript: true,
    },
    {
      id: 'deploy-webapp',
      number: '03',
      title: 'Deploy as a Web App & paste the /exec URL',
      description: (
        <>
          Click <strong>Deploy &rarr; New deployment</strong>, pick type <strong>Web app</strong>,
          set <strong>Execute as: Me</strong> and <strong>Who has access: Anyone</strong>, then
          authorize permissions when Google asks. Copy the generated{' '}
          <code className="font-mono text-xs">/exec</code> URL and paste it into{' '}
          <strong>Google Apps Script Web App URL</strong> above (or in{' '}
          <code className="font-mono text-xs">config.js</code>).
        </>
      ),
    },
    {
      id: 'first-sync',
      number: '04',
      title: 'Save your reminder email & initialize your Google Sheet tabs',
      description: (
        <>
          Enter your work email in <strong>Default Email for Task Reminders</strong> above, click{' '}
          <strong>Save Preferences</strong>, and click <strong>Sync to Google Sheet</strong>. This
          automatically creates your <code className="font-mono text-xs">Departments</code>,{' '}
          <code className="font-mono text-xs">Tasks</code>,{' '}
          <code className="font-mono text-xs">CalendarEvents</code>,{' '}
          <code className="font-mono text-xs">YearlyProjects</code>,{' '}
          <code className="font-mono text-xs">BrainDump</code>,{' '}
          <code className="font-mono text-xs">StaffProfiles</code>,{' '}
          <code className="font-mono text-xs">Settings</code>, and{' '}
          <code className="font-mono text-xs">EmailLog</code> tabs.
        </>
      ),
    },
    {
      id: 'email-trigger',
      number: '05',
      title: 'Turn on daily 7:00 AM automatic email reminders',
      description: (
        <>
          In Apps Script, either run{' '}
          <code className="font-mono text-xs">setupDaily7amEmailTrigger</code> once from the top
          toolbar, or open <strong>Triggers</strong> (alarm clock icon on the left) &rarr;{' '}
          <strong>+ Add Trigger</strong>, choose{' '}
          <code className="font-mono text-xs">sendScheduledEmailReminders</code>, event source{' '}
          <strong>Time-driven</strong>, and <strong>Day timer (7am to 8am)</strong> so reminder
          emails for individual tasks and dated yearly task steps push at <strong>7:00 AM</strong>.
          You can also click <strong>Send Test Email</strong> above or the mail icon on any task or
          step at any time.
        </>
      ),
    },
    {
      id: 'install-app',
      number: '06',
      title: 'Install on your phone (and host on AI Studio, Vercel, or GitHub)',
      description: (
        <>
          Tap <strong>Install App</strong> beside the Light/Dark toggle in the top bar to save
          HubSpace to your phone home screen for offline use. You can run it directly in AI
          Studio or deploy the static build (<code className="font-mono text-xs">npm run build</code>
          ) for free on Vercel or GitHub.
        </>
      ),
    },
  ];

  const completedCount = steps.filter((s) => Boolean(checklist[s.id])).length;
  const visibleHistory = showAllHistory
    ? recentEmailHistory
    : recentEmailHistory.slice(0, 12);

  const deviceSyncLink = useMemo(() => {
    const activeUrl = (urlOverride || resolvedGasUrl).trim();
    if (!activeUrl || typeof window === 'undefined') return '';
    const activeSecret = (syncSecretDraft || resolvedSyncSecret).trim();
    const tokenPart = activeSecret ? `&token=${encodeURIComponent(activeSecret)}` : '';
    return `${window.location.origin}${window.location.pathname}#sync=${encodeURIComponent(activeUrl)}${tokenPart}`;
  }, [urlOverride, resolvedGasUrl, syncSecretDraft, resolvedSyncSecret]);

  const handleCopyDeviceLink = async () => {
    if (!deviceSyncLink) return;
    try {
      await navigator.clipboard.writeText(deviceSyncLink);
      setCopiedDeviceLink(true);
      setTimeout(() => setCopiedDeviceLink(false), 3000);
    } catch {
      setSavedNotice('Copy failed — copy your Apps Script Web App URL manually onto your other devices.');
      setTimeout(() => setSavedNotice(''), 4000);
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedEmail = defaultEmail.trim();
    onUpdateSettings({
      defaultReminderEmail: cleanedEmail,
      gasWebAppUrlOverride: urlOverride.trim(),
      syncSecret: syncSecretDraft.trim(),
    });
    if (!testEmailTarget.trim() && cleanedEmail) {
      setTestEmailTarget(cleanedEmail);
    }
    setSavedNotice('Workspace preferences saved offline.');
    setTimeout(() => setSavedNotice(''), 3500);
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = (testEmailTarget || defaultEmail || settings.defaultReminderEmail).trim();
    const targetUrl = (urlOverride || resolvedGasUrl).trim();
    const targetSecret = (syncSecretDraft || resolvedSyncSecret).trim();
    setIsSendingTest(true);
    setTestNotice(null);
    const res = await onSendTestEmail(targetEmail, targetUrl, targetSecret);
    setIsSendingTest(false);
    setTestNotice({ ok: res.ok, text: res.note });
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(gasCodeRaw);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 3000);
    } catch {
      setSavedNotice('Copy failed — open backend/Code.gs and copy its contents manually.');
      setTimeout(() => setSavedNotice(''), 4000);
    }
  };

  const handleResetChecklist = () => {
    onUpdateSettings({ setupChecklist: {} });
  };

  const handleCheckForUpdate = async () => {
    setIsCheckingUpdate(true);
    setUpdateNotice('');
    const result = await checkForAppUpdate();
    setIsCheckingUpdate(false);
    setUpdateNotice(result.message);
  };

  const handleForceRefresh = async () => {
    setIsCheckingUpdate(true);
    setUpdateNotice('Clearing cached app files and reloading latest version...');
    await forceRefreshAppCache();
  };

  return (
    <div className="space-y-6">
      {/* Workspace Preferences Form */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Workspace &amp; Google Sheets Connection Preferences
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void onPullNow()}
              disabled={isSyncing}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Load from Sheet</span>
            </button>
            <button
              type="button"
              onClick={() => void onSyncNow()}
              disabled={isSyncing}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Sync to Google Sheet</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Default Email for Task Reminders
            </label>
            <input
              type="email"
              value={defaultEmail}
              onChange={(e) => setDefaultEmail(e.target.value)}
              placeholder="hod@school.edu"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Google Apps Script Web App URL (/exec)
            </label>
            <input
              type="url"
              value={urlOverride}
              onChange={(e) => setUrlOverride(e.target.value)}
              placeholder={resolvedGasUrl || 'https://script.google.com/macros/s/.../exec'}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div className="md:col-span-2">
            <label
              htmlFor="sync-passphrase-input"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              <span>Optional Sync Passphrase (matches Apps Script SYNC_SECRET property)</span>
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                id="sync-passphrase-input"
                type={showSecret ? 'text' : 'password'}
                value={syncSecretDraft}
                onChange={(e) => setSyncSecretDraft(e.target.value)}
                placeholder="Leave blank unless SYNC_SECRET is set in Apps Script Project Settings"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setShowSecret((v) => !v)}
                aria-label={showSecret ? 'Hide sync passphrase' : 'Show sync passphrase'}
                className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {savedNotice ||
              syncMessage ||
              (!isOnline
                ? pendingSyncCount > 0
                  ? `Offline mode · ${pendingSyncCount} update(s) queued to sync when back online`
                  : 'Offline mode · Changes save locally and sync automatically when online'
                : settings.lastSyncedAt
                ? `Last synced across devices: ${formatDateTimeDisplay(settings.lastSyncedAt)}`
                : 'Offline-first storage active')}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleOfflineMode}
              disabled={!networkOnline && !offlineMode}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-colors ${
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
            <button
              type="submit"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Preferences</span>
            </button>
          </div>
        </div>

        {/* Phone, iPad & Laptop Quick Sync Helper */}
        {deviceSyncLink && (
          <div className="mt-4 flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-950/60">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                <Smartphone className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                <span>Sync Phone, iPad &amp; Laptop</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyDeviceLink()}
              className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {copiedDeviceLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Sync Link Copied!</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Copy Device Sync Link</span>
                </>
              )}
            </button>
          </div>
        )}
      </form>

      {/* Send Test Email & Simple Sent History Log */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Email Check &amp; Sent History Log
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {resolvedGasUrl && (
              <button
                type="button"
                onClick={() => void onPullNow()}
                disabled={isSyncing || !isOnline}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Check Sheet Log</span>
              </button>
            )}
            {recentEmailHistory.length > 0 && (
              <button
                type="button"
                onClick={onClearEmailHistory}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Trash2 className="h-3 w-3" />
                <span>Clear Local Log</span>
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSendTest} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="email"
            aria-label="Test email recipient"
            value={testEmailTarget}
            onChange={(e) => setTestEmailTarget(e.target.value)}
            placeholder={defaultEmail || 'Enter recipient email for test...'}
            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={isSendingTest}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <Mail className="h-3.5 w-3.5" />
            <span>{isSendingTest ? 'Sending Test...' : 'Send Test Email'}</span>
          </button>
        </form>

        {testNotice && (
          <div
            role="status"
            className={`mt-3 rounded-lg border px-3.5 py-2 text-xs font-medium ${
              testNotice.ok
                ? 'border-teal-200 bg-teal-50 text-teal-900 dark:border-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
                : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200'
            }`}
          >
            {testNotice.text}
          </div>
        )}

        <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="mb-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Recent Email History (Last 3 Days)</span>
            <span className="font-mono tabular-nums">{recentEmailHistory.length} recorded</span>
          </div>

          {recentEmailHistory.length === 0 ? (
            <p className="py-2 text-xs text-slate-500 dark:text-slate-400">
              No emails recorded in the last 3 days. Click Send Test Email above or use the mail
              icon on any task.
            </p>
          ) : (
            <>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleHistory.map((entry) => {
                  const statusColor =
                    entry.status === 'sent'
                      ? 'text-teal-700 dark:text-teal-400'
                      : entry.status === 'queued'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400';
                  const timeLabel = formatDateTimeDisplay(entry.sentAt);

                  return (
                    <li
                      key={entry.id}
                      className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {entry.subject}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span>{TYPE_LABELS[entry.type] || 'Email'}</span>
                          <span aria-hidden="true">·</span>
                          <span>To: {entry.to}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-medium capitalize ${statusColor}`}>
                            {entry.status}
                          </span>
                          {entry.note && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{entry.note}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                        {timeLabel}
                      </span>
                    </li>
                  );
                })}
              </ul>

              {recentEmailHistory.length > 12 && (
                <button
                  type="button"
                  onClick={() => setShowAllHistory((v) => !v)}
                  className="mt-2 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400"
                >
                  {showAllHistory ? 'Show fewer' : `Show all (${recentEmailHistory.length})`}
                </button>
              )}
            </>
          )}
        </div>
      </section>

      {/* Interactive One-Time Setup Checklist */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            One-Time Setup Checklist
          </h2>
          <div className="flex items-center gap-3 shrink-0">
            <span className="font-mono text-xs font-semibold tabular-nums text-teal-700 dark:text-teal-400">
              {completedCount} / {steps.length} completed
            </span>
            {completedCount > 0 && (
              <button
                type="button"
                onClick={handleResetChecklist}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Hairline Progress Bar */}
        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-teal-600 transition-all duration-300 dark:bg-teal-500"
            style={{ width: `${(completedCount / steps.length) * 100}%` }}
          />
        </div>

        <ul className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
          {steps.map((step) => {
            const done = Boolean(checklist[step.id]);
            return (
              <li key={step.id} className="py-4 first:pt-2 last:pb-1">
                <div className="flex items-start gap-3.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={done}
                    aria-label={`Mark step ${step.number} complete: ${step.title}`}
                    onClick={() => onToggleSetupStep(step.id)}
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                      done
                        ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-500'
                        : 'border-slate-300 bg-white text-transparent hover:border-teal-600 dark:border-slate-600 dark:bg-slate-950 dark:hover:border-teal-400'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onToggleSetupStep(step.id)}
                      className="text-left"
                    >
                      <span className="font-mono text-xs font-semibold text-slate-400 dark:text-slate-500">
                        {step.number}
                      </span>{' '}
                      <span
                        className={`text-sm font-semibold transition-colors ${
                          done
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {step.title}
                      </span>
                    </button>

                    <p
                      className={`mt-1 text-sm leading-relaxed ${
                        done
                          ? 'text-slate-400 dark:text-slate-500'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {step.description}
                    </p>

                    {step.hasCopyScript && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCopyScript}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                        >
                          {copiedScript ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                              <span>Copied Code.gs!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy Code.gs</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* App Version & PWA Device Update Helper (keeps iPad / iPhone / Laptop on latest build) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              App Version &amp; Device Updates
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {buildTime
                ? `Current build: ${formatDateTimeDisplay(buildTime)} · Your saved tasks and settings are preserved when refreshing.`
                : 'Your saved tasks and settings are preserved when refreshing.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isCheckingUpdate || !isOnline}
              onClick={() => void handleCheckForUpdate()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
              <span>{isCheckingUpdate ? 'Checking...' : 'Check for App Update'}</span>
            </button>
            <button
              type="button"
              disabled={isCheckingUpdate || !isOnline}
              onClick={() => void handleForceRefresh()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
            >
              <span>Force Refresh App</span>
            </button>
          </div>
        </div>
        {updateNotice && (
          <div
            role="status"
            className="mt-3 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-medium text-teal-900 dark:border-teal-900 dark:bg-teal-950/60 dark:text-teal-200"
          >
            {updateNotice}
          </div>
        )}
      </section>
    </div>
  );
};
