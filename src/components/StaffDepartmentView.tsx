import { AlertTriangle, Award, Download, Users } from 'lucide-react';
import React from 'react';
import type { DepartmentConfig, StaffMember } from '../types';
import {
  ADOPTER_PROFILES,
  hasRogersSliderMismatch,
  staffWinsToCsv,
} from '../utils/staffFramework';
import { formatShortDate, todayISO, triggerFileDownload } from '../utils/workspace';

interface StaffDepartmentViewProps {
  departments: [DepartmentConfig, DepartmentConfig];
  staff: StaffMember[];
  scopeLabel: string;
  onSelectStaffToEdit: (staffId: string) => void;
}

function clipText(str: string, max: number): string {
  const clean = str.trim();
  if (!clean) return '';
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

export const StaffDepartmentView: React.FC<StaffDepartmentViewProps> = ({
  departments,
  staff,
  scopeLabel,
  onSelectStaffToEdit,
}) => {
  if (staff.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
        <Users className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
        <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
          No staff profiled in {scopeLabel} yet
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Add staff members in Profiles &amp; Wins to unlock the Rogers adoption curve, Six Degrees
          bridge map, and roster-wide wins audit.
        </p>
      </div>
    );
  }

  // Lens 1: Rogers' Adoption Curve
  const rogersFlagged = staff.filter(hasRogersSliderMismatch);

  // Lens 2: Six Degrees Bridge Map
  const bridges = staff.filter((s) => s.connector === 'yes' && s.externalTie.trim().length > 0);
  const missingTieConnectors = staff.filter(
    (s) => s.connector === 'yes' && s.externalTie.trim().length === 0
  );

  // Lens 3: Roster-Wide Wins, Progress & Workload Audit
  const totalStaff = staff.length;
  const totalWins = staff.reduce((sum, s) => sum + s.wins.length, 0);
  const noWinCount = staff.filter((s) => s.wins.length === 0).length;
  const unacknowledgedWins = staff.reduce(
    (sum, s) => sum + s.wins.filter((w) => !w.acknowledged).length,
    0
  );
  const challengeNoResCount = staff.filter(
    (s) => s.challenge.trim().length > 0 && s.devRes.trim().length === 0
  ).length;
  const avgTeachHrs = Math.round(
    (staff.reduce((sum, s) => sum + s.teachHrs, 0) / totalStaff) * 10
  ) / 10;

  const handleExportWins = () => {
    const slug = scopeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    triggerFileDownload(
      `hubspace-staff-wins-${slug || 'all'}-${todayISO()}.csv`,
      staffWinsToCsv(staff, departments),
      'text/csv;charset=utf-8'
    );
  };

  return (
    <div className="space-y-6">
      {/* Lens 1: Rogers' Adoption Curve */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Rogers
              </span>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Where does {scopeLabel} sit on the adoption curve?
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Every staff member grouped by adopter category, checked against their autonomy and
              network sliders.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {totalStaff} {totalStaff === 1 ? 'member' : 'members'}
          </span>
        </div>

        {/* Adoption Bell Curve SVG */}
        <svg
          viewBox="0 0 1000 120"
          className="mt-4 h-auto w-full"
          role="img"
          aria-label="Rogers adoption curve"
        >
          <line
            x1="20"
            y1="102"
            x2="980"
            y2="102"
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth="1.5"
          />
          <path
            d="M20 102 C160 102,200 22,320 18 C380 16,420 16,500 18 C580 16,620 16,680 18 C800 22,840 102,980 102"
            className="fill-teal-500/10 stroke-teal-600 dark:fill-teal-400/10 dark:stroke-teal-400"
            strokeWidth="2"
          />
        </svg>

        {/* 5 Adopter Columns */}
        <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {ADOPTER_PROFILES.map((adopter) => {
            const members = staff.filter((s) => s.adopterType === adopter.id);
            return (
              <div
                key={adopter.id}
                className="min-h-[82px] rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div className="text-center font-mono text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {adopter.shortLabel} ({members.length})
                </div>
                {members.length === 0 ? (
                  <div className="mt-3 text-center text-xs text-slate-300 dark:text-slate-600">
                    —
                  </div>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {members.map((s) => {
                      const flagged = hasRogersSliderMismatch(s);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => onSelectStaffToEdit(s.id)}
                          className={`w-full truncate rounded-full border px-2.5 py-1 text-center text-[11px] font-medium transition-colors ${
                            flagged
                              ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                          }`}
                          title={
                            flagged
                              ? `${s.name || 'Unnamed'} — mismatch between adopter label and sliders`
                              : s.name || 'Unnamed staff'
                          }
                        >
                          {s.name || 'Unnamed'}
                          {flagged ? ' ⚠' : ''}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {rogersFlagged.length > 0 && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="leading-relaxed">
              <strong>Flagged:</strong>{' '}
              {rogersFlagged.map((s) => s.name || 'Unnamed staff').join(', ')} — labelled Innovator
              or Early Adopter, but Autonomy Preference or Network Breadth reads low (≤ 2/5). Check
              whether the label or the sliders is the more accurate read right now.
            </p>
          </div>
        )}
      </section>

      {/* Lens 2: Six Degrees Bridge Map */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Six Degrees
          </span>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Which external bridges are already in the room?
          </h3>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Every logged external network tie mapped at once so you can draw on them without relying
          on memory.
        </p>

        {bridges.length === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-7 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            No external ties logged yet. Mark a staff member as a <strong>Connector</strong> and
            describe their external tie in Profiles &amp; Wins to map it here.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <svg
              viewBox="0 0 960 320"
              className="mx-auto h-auto w-full min-w-[560px] max-w-3xl"
              role="img"
              aria-label="Six Degrees external bridge map"
            >
              {(() => {
                const cx = 480;
                const cy = 160;
                const radius = bridges.length <= 2 ? 90 : 118;
                return (
                  <>
                    {bridges.map((s, i) => {
                      const angle = ((2 * Math.PI) / bridges.length) * i - Math.PI / 2;
                      const nx = cx + radius * Math.cos(angle);
                      const ny = cy + radius * Math.sin(angle);
                      const lx = cx + (radius + 64) * Math.cos(angle);
                      const ly = cy + (radius + 54) * Math.sin(angle);
                      const shortName = clipText(s.name || 'Unnamed', 14);
                      const tieLabel = clipText(s.externalTie, 28);
                      return (
                        <g
                          key={s.id}
                          onClick={() => onSelectStaffToEdit(s.id)}
                          className="cursor-pointer"
                        >
                          <line
                            x1={cx}
                            y1={cy}
                            x2={nx}
                            y2={ny}
                            className="stroke-teal-500/40 dark:stroke-teal-400/40"
                            strokeWidth="2"
                          />
                          <circle
                            cx={nx}
                            cy={ny}
                            r="26"
                            className="fill-teal-50 stroke-teal-600 dark:fill-teal-950 dark:stroke-teal-400"
                            strokeWidth="1.5"
                          />
                          <text
                            x={nx}
                            y={ny + 3}
                            textAnchor="middle"
                            fontSize="10"
                            fontWeight="600"
                            className="fill-teal-800 dark:fill-teal-200"
                          >
                            {shortName}
                          </text>
                          <text
                            x={lx}
                            y={ly}
                            textAnchor="middle"
                            fontSize="10"
                            className="fill-slate-500 dark:fill-slate-400"
                          >
                            {tieLabel}
                          </text>
                        </g>
                      );
                    })}
                    <circle
                      cx={cx}
                      cy={cy}
                      r="32"
                      className="fill-slate-900 stroke-slate-700 dark:fill-teal-600 dark:stroke-teal-400"
                      strokeWidth="1.5"
                    />
                    <text
                      x={cx}
                      y={cy + 4}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="700"
                      className="fill-white"
                    >
                      HOD
                    </text>
                  </>
                );
              })()}
            </svg>
          </div>
        )}

        {missingTieConnectors.length > 0 && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="leading-relaxed">
              <strong>Flagged:</strong>{' '}
              {missingTieConnectors.map((s) => s.name || 'Unnamed staff').join(', ')} — marked as a
              connector, but the external tie domain has not been entered yet so it cannot appear on
              the map above.
            </p>
          </div>
        )}
      </section>

      {/* Lens 3: Roster-Wide Wins, Progress & Beginning-of-Year Workload Audit */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Progress &amp; Planning
              </span>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Roster-wide wins, support &amp; workload audit
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Spot recognition gaps, unsupported challenges, and workload balance across{' '}
              {scopeLabel} at a glance.
            </p>
          </div>
          {totalWins > 0 && (
            <button
              type="button"
              onClick={handleExportWins}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Wins CSV</span>
            </button>
          )}
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Wins Logged</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400">
              {totalWins}
              {unacknowledgedWins > 0 && (
                <span className="ml-1.5 text-[11px] font-normal text-amber-600 dark:text-amber-400">
                  ({unacknowledgedWins} to share)
                </span>
              )}
            </div>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">No Win Logged</div>
            <div
              className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${
                noWinCount > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {noWinCount} / {totalStaff}
            </div>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Challenge w/o Resource
            </div>
            <div
              className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${
                challengeNoResCount > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {challengeNoResCount} / {totalStaff}
            </div>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Avg Teaching Load</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {avgTeachHrs}h<span className="text-xs font-normal text-slate-400">/wk</span>
            </div>
          </div>
        </div>

        {/* Roster Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2.5 pr-3">Staff</th>
                <th className="py-2.5 px-3">Wins / Impact</th>
                <th className="py-2.5 px-3">Load</th>
                <th className="py-2.5 px-3">Current Challenge</th>
                <th className="py-2.5 px-3">Dev Resource</th>
                <th className="py-2.5 pl-3">Delegated Focus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {staff.map((s) => {
                const sortedWins = [...s.wins].sort((a, b) =>
                  String(b.date || '').localeCompare(String(a.date || ''))
                );
                const latestWin = sortedWins[0];
                const commCount = s.committees.length + s.customComms.length;
                return (
                  <tr
                    key={s.id}
                    onClick={() => onSelectStaffToEdit(s.id)}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3 pr-3 align-top">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {s.name || 'Unnamed Staff'}
                      </div>
                      {s.role && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {s.role}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 align-top">
                      {latestWin ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-teal-700 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                            <Award className="h-2.5 w-2.5" />
                            {s.wins.length} logged
                          </span>
                          <p className="mt-1 max-w-[200px] truncate text-[11px] text-slate-600 dark:text-slate-300">
                            {latestWin.text}
                          </p>
                          <div className="font-mono text-[10px] text-slate-400">
                            {formatShortDate(latestWin.date)}
                          </div>
                        </div>
                      ) : (
                        <span className="inline-block rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
                          Not logged
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 align-top font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <div>{s.teachHrs}h teach</div>
                      <div className="text-slate-400">
                        {s.devHrs}h dev · {commCount} {commCount === 1 ? 'role' : 'roles'}
                      </div>
                    </td>
                    <td className="py-3 px-3 align-top text-slate-600 dark:text-slate-300">
                      {s.challenge.trim() ? clipText(s.challenge, 55) : '—'}
                    </td>
                    <td className="py-3 px-3 align-top text-slate-600 dark:text-slate-300">
                      {s.devRes.trim() ? (
                        clipText(s.devRes, 50)
                      ) : s.challenge.trim() ? (
                        <span className="font-medium text-rose-600 dark:text-rose-400">
                          Not entered
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 pl-3 align-top text-slate-600 dark:text-slate-300">
                      {s.task.trim() ? (
                        <div>
                          <span>{clipText(s.task, 55)}</span>
                          <span className="ml-1.5 font-mono text-[10px] font-semibold text-teal-700 dark:text-teal-400">
                            ({s.vroomChoice})
                          </span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {noWinCount > 0 && totalStaff > 1 && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="leading-relaxed">
              <strong>Flagged:</strong> {noWinCount} of {totalStaff} staff have no win logged yet.
              Seen together, this helps ensure recognition runs consistently across your whole
              department — not just for the most visible teachers.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
