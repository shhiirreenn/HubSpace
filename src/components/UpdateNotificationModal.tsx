import { RefreshCw, Sparkles, X } from 'lucide-react';
import React, { useState } from 'react';
import type { PendingUpdateInfo } from '../utils/pwaUpdate';
import { formatDateTimeDisplay } from '../utils/workspace';

interface UpdateNotificationModalProps {
  updateInfo: PendingUpdateInfo;
  onUpdateNow: () => Promise<void>;
  onDismiss: () => void;
}

export const UpdateNotificationModal: React.FC<UpdateNotificationModalProps> = ({
  updateInfo,
  onUpdateNow,
  onDismiss,
}) => {
  const [updating, setUpdating] = useState(false);

  const handleUpdate = async () => {
    setUpdating(true);
    await onUpdateNow();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hubspace-update-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="hubspace-update-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                New HubSpace Update Available
              </h3>
              {updateInfo.remoteBuildTime && (
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  Build: {formatDateTimeDisplay(updateInfo.remoteBuildTime)}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={updating}
            onClick={onDismiss}
            aria-label="Dismiss update notification"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          A newer version of HubSpace is ready. Update now to get the latest fixes and improvements
          — all your saved tasks, yearly plans, and settings will stay safe.
        </p>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={updating}
            onClick={onDismiss}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Later
          </button>
          <button
            type="button"
            disabled={updating}
            onClick={() => void handleUpdate()}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${updating ? 'animate-spin' : ''}`} />
            <span>{updating ? 'Updating...' : 'Update Now'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
