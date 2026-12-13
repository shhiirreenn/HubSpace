import { Download, Share, Smartphone, X } from 'lucide-react';
import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install HubSpace app"
        aria-label="Install HubSpace app"
        className="inline-flex h-9 w-9 xl:h-auto xl:min-h-[40px] xl:w-auto items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white xl:px-3 xl:py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4 xl:h-3.5 xl:w-3.5 text-teal-600 dark:text-teal-400" />
        <span className="hidden xl:inline">Install App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="install-guide-title"
                    className="text-base font-semibold text-slate-900 dark:text-slate-100"
                  >
                    Install HubSpace on Your Device
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Works offline as a standalone mobile or desktop app
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs font-semibold text-teal-600 dark:text-teal-400">
                    01.
                  </span>
                  <span>
                    Open this app in <strong>Safari</strong> and tap the{' '}
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Share className="h-3.5 w-3.5" /> Share
                    </span>{' '}
                    button in the browser bar.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs font-semibold text-teal-600 dark:text-teal-400">
                    02.
                  </span>
                  <span>
                    Scroll down and select <strong>Add to Home Screen</strong>, then tap{' '}
                    <strong>Add</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs font-semibold text-teal-600 dark:text-teal-400">
                    01.
                  </span>
                  <span>
                    Open the deployed app URL directly in <strong>Chrome</strong> or{' '}
                    <strong>Edge</strong> (outside an embedded preview frame).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs font-semibold text-teal-600 dark:text-teal-400">
                    02.
                  </span>
                  <span>
                    Tap the browser menu or address bar icon and choose{' '}
                    <strong>Install HubSpace</strong> / <strong>Add to Home screen</strong>.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
