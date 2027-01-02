import { ArrowRight, ChevronDown, ChevronRight, ChevronUp, ClipboardCheck, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { StaffMember } from '../types';
import {
  getAdopterMeta,
  getVroomMeta,
  scoreStaffMember,
  type AuditRow,
} from '../utils/staffFramework';

interface StaffDiagnosisViewProps {
  staff: StaffMember[];
  scopeLabel: string;
  onSelectStaffToEdit: (staffId: string) => void;
}

function scoreColorClass(score: number): string {
  if (score >= 70) return 'text-teal-700 dark:text-teal-400';
  if (score >= 45) return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

function scoreBarBgClass(score: number): string {
  if (score >= 70) return 'bg-teal-600 dark:bg-teal-400';
  if (score >= 45) return 'bg-amber-500 dark:bg-amber-400';
  return 'bg-rose-600 dark:bg-rose-400';
}

const MiniBar: React.FC<{ val: number }> = ({ val }) => (
  <div className="flex items-center gap-1.5">
    <span className={`font-mono text-[11px] font-semibold tabular-nums ${scoreColorClass(val)}`}>
      {val}
    </span>
    <div className="h-1.5 w-10 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      <div className={`h-full rounded-full ${scoreBarBgClass(val)}`} style={{ width: `${val}%` }} />
    </div>
  </div>
);

const ScoreBar: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div>
    <div className="flex items-center justify-between text-xs">
      <span className="text-slate-600 dark:text-slate-400">{label}</span>
      <span className={`font-mono font-semibold tabular-nums ${scoreColorClass(value)}`}>
        {value}/100
      </span>
    </div>
    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      <div
        className={`h-full rounded-full ${scoreBarBgClass(value)}`}
        style={{ width: `${value}%` }}
      />
    </div>
  </div>
);

const AuditGroup: React.FC<{ title: string; total: number; rows: AuditRow[] }> = ({
  title,
  total,
  rows,
}) => (
  <div>
    <div className="mb-1 flex items-center justify-between text-[11px] font-mono font-semibold">
      <span className="text-slate-700 dark:text-slate-200">{title}</span>
      <span className={scoreColorClass(total)}>{total}/100</span>
    </div>
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100 bg-slate-50/60 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/60">
      {rows.map((r, i) => (
        <li
          key={i}
          className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]"
        >
          <span className="text-slate-600 dark:text-slate-300">
            <span
              className={`mr-1.5 font-bold ${
                r.met ? 'text-teal-600 dark:text-teal-400' : 'text-rose-500 dark:text-rose-400'
              }`}
            >
              {r.met ? '✓' : '✗'}
            </span>
            {r.factor}
          </span>
          <span
            className={`shrink-0 font-mono font-semibold tabular-nums ${
              r.met ? 'text-teal-700 dark:text-teal-400' : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {r.delta}
          </span>
        </li>
      ))}
    </ul>
  </div>
);

export const StaffDiagnosisView: React.FC<StaffDiagnosisViewProps> = ({
  staff,
  scopeLabel,
  onSelectStaffToEdit,
}) => {
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [openAuditIds, setOpenAuditIds] = useState<Record<string, boolean>>({});
  const detailRef = useRef<HTMLElement | null>(null);

  const scored = useMemo(
    () => staff.map((s) => ({ member: s, score: scoreStaffMember(s) })),
    [staff]
  );

  // Clear selection if switching departments removes the selected staff member
  useEffect(() => {
    if (selectedStaffId && !staff.some((s) => s.id === selectedStaffId)) {
      setSelectedStaffId(null);
    }
  }, [staff, selectedStaffId]);

  if (scored.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
        <ClipboardCheck className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
        <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
          No staff in {scopeLabel} to diagnose yet
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Add staff profiles and planned delegations to view the Delegation Matrix and Vroom-Yetton
          fit analysis.
        </p>
      </div>
    );
  }

  const avgDelegation = Math.round(
    scored.reduce((sum, x) => sum + x.score.overall, 0) / scored.length
  );

  const selectedEntry = selectedStaffId
    ? scored.find((x) => x.member.id === selectedStaffId) ?? null
    : null;

  const handleRowClick = (staffId: string) => {
    const nextId = selectedStaffId === staffId ? null : staffId;
    setSelectedStaffId(nextId);
    if (nextId) {
      requestAnimationFrame(() => {
        detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Summary + Clickable Delegation Matrix */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Delegation Matrix — {scopeLabel}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Click any staff member below to view their score breakdown, coaching guidance, and
              audit trail.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-center dark:border-slate-700 dark:bg-slate-950">
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Avg Readiness
            </div>
            <div
              className={`font-mono text-xl font-bold tabular-nums ${scoreColorClass(
                avgDelegation
              )}`}
            >
              {avgDelegation}/100
            </div>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-3">Staff</th>
                <th className="py-2 px-2">Adopter</th>
                <th className="py-2 px-2">Rec.</th>
                <th className="py-2 px-2">Chosen</th>
                <th className="py-2 px-2">Overall</th>
                <th className="py-2 px-2">Vroom</th>
                <th className="py-2 px-2">Fit</th>
                <th className="py-2 px-2">Prog</th>
                <th className="py-2 pl-2">Res</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {scored.map(({ member, score }) => {
                const adopter = getAdopterMeta(member.adopterType);
                const mismatch = member.vroomChoice !== score.recommendedVroom;
                const isSelected = selectedStaffId === member.id;
                return (
                  <tr
                    key={member.id}
                    onClick={() => handleRowClick(member.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleRowClick(member.id);
                      }
                    }}
                    aria-expanded={isSelected}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-teal-50/70 dark:bg-teal-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                        {isSelected ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                        <span className={isSelected ? 'text-teal-800 dark:text-teal-300' : ''}>
                          {member.name || 'Unnamed'}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2">
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${adopter.badgeClass}`}
                      >
                        {adopter.shortLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-mono font-semibold text-teal-700 dark:text-teal-400">
                      {score.recommendedVroom}
                    </td>
                    <td
                      className={`py-2.5 px-2 font-mono font-medium ${
                        mismatch
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {member.vroomChoice}
                    </td>
                    <td
                      className={`py-2.5 px-2 font-mono font-bold tabular-nums ${scoreColorClass(
                        score.overall
                      )}`}
                    >
                      {score.overall}
                    </td>
                    <td className="py-2.5 px-2">
                      <MiniBar val={score.vroom} />
                    </td>
                    <td className="py-2.5 px-2">
                      <MiniBar val={score.att} />
                    </td>
                    <td className="py-2.5 px-2">
                      <MiniBar val={score.prog} />
                    </td>
                    <td className="py-2.5 pl-2">
                      <MiniBar val={score.res} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Selected Staff Breakdown Card (appears immediately when a row is clicked) */}
      {selectedEntry &&
        (() => {
          const { member, score } = selectedEntry;
          const adopter = getAdopterMeta(member.adopterType);
          const chosenMeta = getVroomMeta(member.vroomChoice);
          const auditOpen = Boolean(openAuditIds[member.id]);
          const fitSummary =
            score.fitGap === 0
              ? 'Exact match with autonomy readiness.'
              : score.fitGap === 1
              ? `1 step from readiness (recommended: ${score.recommendedVroom}).`
              : `${score.fitGap} steps from readiness — consider adjusting to ${score.recommendedVroom}.`;
          const rogersScript =
            member.adopterType === 'innovator' || member.adopterType === 'early_adopt'
              ? '"Take the lead on this. I trust your judgment — let\'s check in monthly."'
              : '"A colleague has tried something similar — their experience might be useful before you begin. Let\'s check in fortnightly."';

          return (
            <article
              ref={detailRef}
              className="rounded-xl border border-teal-200 bg-white p-5 shadow-xs dark:border-teal-900/70 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {member.name || 'Unnamed Staff'}
                  </h4>
                  {member.role && (
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      · {member.role}
                    </span>
                  )}
                  <span
                    className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${adopter.badgeClass}`}
                  >
                    {adopter.label}
                  </span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {member.vroomChoice} → Rec {score.recommendedVroom}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`font-mono text-sm font-bold tabular-nums ${scoreColorClass(
                      score.overall
                    )}`}
                  >
                    {score.overall}/100
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectStaffToEdit(member.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 dark:border-slate-700 dark:text-teal-400 dark:hover:bg-teal-950/40 whitespace-nowrap"
                  >
                    <span>Edit Profile</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedStaffId(null)}
                    aria-label="Close staff breakdown"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-4">
                {member.task.trim() && (
                  <div className="rounded-lg border border-teal-200/80 bg-teal-50/50 px-3.5 py-2.5 text-xs dark:border-teal-900/70 dark:bg-teal-950/30">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      Delegated Task
                    </div>
                    <p className="mt-1 text-slate-800 dark:text-slate-200">{member.task}</p>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <ScoreBar label="Vroom-Yetton (Fit)" value={score.vroom} />
                  <ScoreBar label="Preferential Attachment (Task Fit)" value={score.att} />
                  <ScoreBar label="Progress Principle" value={score.prog} />
                  <ScoreBar label="Resilience" value={score.res} />
                </div>

                {/* Tailored Coaching Cards */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/50">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      Rogers Guidance · {adopter.label}
                    </div>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">{adopter.guidance}</p>
                    <p className="mt-2 border-l-2 border-teal-500 pl-2.5 italic text-slate-600 dark:text-slate-400">
                      {rogersScript}
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/50">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      Vroom-Yetton Fit
                    </div>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">
                      <strong>Chosen:</strong> {chosenMeta.label}. {fitSummary}
                    </p>
                    <p className="mt-2 border-l-2 border-teal-500 pl-2.5 italic text-slate-600 dark:text-slate-400">
                      {score.recommendedVroom === 'GII'
                        ? '"This is your project. I\'m a resource if needed — let\'s check in at the next milestone."'
                        : '"Here are the parameters and outcome we need. Let\'s review progress together at our check-in."'}
                    </p>
                  </div>
                </div>

                {/* Expandable Score Audit Trail */}
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenAuditIds((prev) => ({
                        ...prev,
                        [member.id]: !prev[member.id],
                      }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <span>{auditOpen ? 'Hide Score Audit' : 'View Score Audit'}</span>
                    {auditOpen ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>

                  {auditOpen && (
                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                      <AuditGroup
                        title="Vroom-Yetton"
                        total={score.vroom}
                        rows={score.audits.vroom}
                      />
                      <AuditGroup
                        title="Pref. Attachment"
                        total={score.att}
                        rows={score.audits.att}
                      />
                      <AuditGroup
                        title="Progress Principle"
                        total={score.prog}
                        rows={score.audits.prog}
                      />
                      <AuditGroup title="Resilience" total={score.res} rows={score.audits.res} />
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })()}
    </div>
  );
};
