import { Download, Upload } from 'lucide-react';
import React, { useRef, useState } from 'react';
import type { BrainDumpItem, TaskItem, WorkspaceState, YearlyProject } from '../types';
import {
  brainDumpToCsv,
  csvToBrainDump,
  csvToTasks,
  csvToYearlyProjects,
  tasksToCsv,
  todayISO,
  triggerFileDownload,
  yearlyProjectsToCsv,
} from '../utils/workspace';

interface BackupViewProps {
  workspaceState: WorkspaceState;
  onMergeTasks: (incoming: TaskItem[]) => void;
  onMergeYearlyProjects: (incoming: YearlyProject[]) => void;
  onMergeBrainDump: (incoming: BrainDumpItem[]) => void;
  onRestoreWorkspace: (backup: WorkspaceState) => void;
}

export const BackupView: React.FC<BackupViewProps> = ({
  workspaceState,
  onMergeTasks,
  onMergeYearlyProjects,
  onMergeBrainDump,
  onRestoreWorkspace,
}) => {
  const [feedback, setFeedback] = useState('');
  const fullBackupInputRef = useRef<HTMLInputElement | null>(null);
  const tasksCsvInputRef = useRef<HTMLInputElement | null>(null);
  const yearlyCsvInputRef = useRef<HTMLInputElement | null>(null);
  const brainDumpCsvInputRef = useRef<HTMLInputElement | null>(null);

  const showNotice = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 4500);
  };

  const totalYearlySteps = workspaceState.yearlyProjects.reduce(
    (sum, p) => sum + (p.checklist?.length ?? 0),
    0
  );

  const handleExportFullWorkspaceJson = () => {
    const snapshot: WorkspaceState = {
      ...workspaceState,
      yearlyProjects: workspaceState.yearlyProjects ?? [],
      tasks: workspaceState.tasks ?? [],
      brainDump: workspaceState.brainDump ?? [],
    };
    triggerFileDownload(
      `hubspace-workspace-backup-${todayISO()}.json`,
      JSON.stringify(snapshot, null, 2),
      'application/json'
    );
    showNotice(
      `Exported full workspace backup (${snapshot.tasks.length} individual tasks, ${snapshot.yearlyProjects.length} yearly tasks, ${snapshot.brainDump.length} brain dump notes).`
    );
  };

  const handleRestoreFullWorkspaceJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as WorkspaceState;
        if (
          !Array.isArray(parsed.departments) ||
          !Array.isArray(parsed.tasks) ||
          !Array.isArray(parsed.yearlyProjects)
        ) {
          showNotice('Selected JSON file does not match HubSpace backup format.');
          return;
        }
        onRestoreWorkspace(parsed);
        showNotice(
          `Restored full workspace (${parsed.tasks.length} individual tasks, ${parsed.yearlyProjects.length} yearly tasks, ${parsed.brainDump?.length ?? 0} brain dump notes).`
        );
      } catch {
        showNotice('Invalid JSON file. Please choose a valid workspace JSON backup.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportTasksCsv = () => {
    triggerFileDownload(
      `hubspace-individual-tasks-${todayISO()}.csv`,
      tasksToCsv(workspaceState.tasks),
      'text/csv;charset=utf-8'
    );
    showNotice(`Exported ${workspaceState.tasks.length} individual task(s) to CSV.`);
  };

  const handleImportTasksCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = csvToTasks(String(reader.result || ''));
      if (parsed.length === 0) {
        showNotice('No valid individual task rows found in CSV.');
      } else {
        onMergeTasks(parsed);
        showNotice(`Imported ${parsed.length} individual task(s) from CSV.`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportYearlyCsv = () => {
    triggerFileDownload(
      `hubspace-yearly-tasks-${todayISO()}.csv`,
      yearlyProjectsToCsv(workspaceState.yearlyProjects),
      'text/csv;charset=utf-8'
    );
    showNotice(`Exported ${workspaceState.yearlyProjects.length} yearly task(s) to CSV.`);
  };

  const handleImportYearlyCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = csvToYearlyProjects(String(reader.result || ''));
      if (parsed.length === 0) {
        showNotice('No valid yearly task rows found in CSV.');
      } else {
        onMergeYearlyProjects(parsed);
        showNotice(`Imported ${parsed.length} yearly task(s) from CSV.`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportBrainDumpCsv = () => {
    triggerFileDownload(
      `hubspace-brain-dump-${todayISO()}.csv`,
      brainDumpToCsv(workspaceState.brainDump),
      'text/csv;charset=utf-8'
    );
    showNotice(`Exported ${workspaceState.brainDump.length} brain dump note(s) to CSV.`);
  };

  const handleImportBrainDumpCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = csvToBrainDump(String(reader.result || ''));
      if (parsed.length === 0) {
        showNotice('No valid brain dump note rows found in CSV.');
      } else {
        onMergeBrainDump(parsed);
        showNotice(`Imported ${parsed.length} brain dump note(s) from CSV.`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900 dark:border-teal-900 dark:bg-teal-950/60 dark:text-teal-200"
        >
          {feedback}
        </div>
      )}

      {/* Full Workspace JSON Backup & Restore */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Full Workspace Backup &amp; Restore (JSON)
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Keep a complete offline snapshot of departments, individual tasks, yearly tasks (including all checklist steps &amp; due dates), and brain dump notes.
        </p>

        <div className="mt-4 grid grid-cols-3 gap-4 border-y border-slate-100 py-3 dark:border-slate-800">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Individual Tasks</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {workspaceState.tasks.length}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Yearly Tasks</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {workspaceState.yearlyProjects.length}
              <span className="ml-1.5 text-xs font-normal text-slate-400 dark:text-slate-500">
                ({totalYearlySteps} steps)
              </span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Brain Dump Notes</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {workspaceState.brainDump.length}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExportFullWorkspaceJson}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Full Workspace JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fullBackupInputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Restore from JSON Backup</span>
          </button>
          <input
            ref={fullBackupInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleRestoreFullWorkspaceJson}
            className="hidden"
          />
        </div>
      </section>

      {/* CSV Export & Import */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Spreadsheet Export &amp; Import (CSV)
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Export or import your Individual Tasks, Yearly Tasks, and Brain Dump notes via Excel / Google Sheets CSV.
        </p>

        <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {/* Individual Tasks CSV */}
          <div className="flex flex-col gap-2 py-3 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Individual Tasks
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tasks across General / School and both departments
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportTasksCsv}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => tasksCsvInputRef.current?.click()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import CSV</span>
              </button>
            </div>
          </div>

          {/* Yearly Tasks CSV */}
          <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Yearly Tasks
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Annual projects, academic years, people involved, and checklist steps
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportYearlyCsv}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => yearlyCsvInputRef.current?.click()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import CSV</span>
              </button>
            </div>
          </div>

          {/* Brain Dump CSV */}
          <div className="flex flex-col gap-2 py-3 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Brain Dump
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Meeting agendas, ideas, and quick reflections
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportBrainDumpCsv}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => brainDumpCsvInputRef.current?.click()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import CSV</span>
              </button>
            </div>
          </div>
        </div>

        <input
          ref={tasksCsvInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleImportTasksCsv}
          className="hidden"
        />
        <input
          ref={yearlyCsvInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleImportYearlyCsv}
          className="hidden"
        />
        <input
          ref={brainDumpCsvInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleImportBrainDumpCsv}
          className="hidden"
        />
      </section>
    </div>
  );
};
