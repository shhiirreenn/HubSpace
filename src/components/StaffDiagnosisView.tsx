import { ChevronDown, ChevronUp, ClipboardCheck } from 'lucide-react';
import React, { useMemo, useState } from 'react';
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
}

type Severity = 'good' | 'warn' | 'alert';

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

function gaugeClasses(score: number): { box: string; num: string; lbl: string } {
  if (score >= 70) {
    return {
      box: 'border-teal-600 bg-teal-50/80 dark:border-teal-500 dark:bg-teal-950/60',
      num: 'text-teal-700 dark:text-teal-300',
      lbl: 'text-teal-700 dark:text-teal-400',
    };
  }
  if (score >= 45) {
    return {
      box: 'border-amber-600 bg-amber-50/80 dark:border-amber-500 dark:bg-amber-950/60',
      num: 'text-amber-700 dark:text-amber-300',
      lbl: 'text-amber-700 dark:text-amber-400',
    };
  }
  return {
    box: 'border-rose-600 bg-rose-50/80 dark:border-rose-500 dark:bg-rose-950/60',
    num: 'text-rose-700 dark:text-rose-300',
    lbl: 'text-rose-700 dark:text-rose-400',
  };
}

function severityFromScore(score: number): Severity {
  if (score >= 65) return 'good';
  if (score >= 40) return 'warn';
  return 'alert';
}

const MiniBar: React.FC<{ val: number }> = ({ val }) => (
  <div className="flex items-center gap-1.5">
    <span className={`font-mono text-[11px] font-bold tabular-nums ${scoreColorClass(val)}`}>
      {val}
    </span>
    <div className="h-1.5 w-11 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      <div className={`h-full rounded-full ${scoreBarBgClass(val)}`} style={{ width: `${val}%` }} />
    </div>
  </div>
);

const ScoreBar: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div>
    <div className="flex items-center justify-between text-xs">
      <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">{label}</span>
      <span className={`font-mono text-xs font-bold tabular-nums ${scoreColorClass(value)}`}>
        {value}/100
      </span>
    </div>
    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      <div
        className={`h-full rounded-full transition-all duration-500 ${scoreBarBgClass(value)}`}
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
    <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] font-bold">
      <span className={scoreColorClass(total)}>{title}</span>
      <span className={scoreColorClass(total)}>= {total}/100</span>
    </div>
    <ul className="divide-y divide-slate-200/70 overflow-hidden rounded-lg border border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
      {rows.map((r, i) => (
        <li
          key={i}
          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] ${
            r.met
              ? 'bg-teal-50/50 dark:bg-teal-950/25'
              : 'bg-rose-50/50 dark:bg-rose-950/25'
          }`}
        >
          <span className="text-slate-700 dark:text-slate-200">
            <span
              className={`mr-1.5 font-bold ${
                r.met ? 'text-teal-700 dark:text-teal-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {r.met ? '✓' : '✗'}
            </span>
            {r.factor}
          </span>
          <span
            className={`shrink-0 font-mono font-bold tabular-nums ${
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

const CritiqueCard: React.FC<{
  severity: Severity;
  title: string;
  summary: string;
  steps: string[];
  script: string;
  indicators: string[];
  pitfalls: string[];
}> = ({ severity, title, summary, steps, script, indicators, pitfalls }) => {
  const wrapperClass =
    severity === 'good'
      ? 'border-teal-200 bg-teal-50/60 dark:border-teal-900/70 dark:bg-teal-950/25'
      : severity === 'warn'
      ? 'border-amber-200 bg-amber-50/60 dark:border-amber-900/70 dark:bg-amber-950/25'
      : 'border-rose-200 bg-rose-50/60 dark:border-rose-900/70 dark:bg-rose-950/25';

  const headingClass =
    severity === 'good'
      ? 'text-teal-800 dark:text-teal-300'
      : severity === 'warn'
      ? 'text-amber-800 dark:text-amber-300'
      : 'text-rose-800 dark:text-rose-300';

  return (
    <div className={`rounded-xl border p-4 ${wrapperClass}`}>
      <div className={`font-mono text-[10px] font-bold uppercase tracking-wider ${headingClass}`}>
        {title}
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
        {summary}
      </p>

      <div className="mt-3 space-y-3 rounded-lg border border-slate-200/80 bg-white/80 p-3.5 dark:border-slate-800 dark:bg-slate-900/80">
        {/* Implementation Steps */}
        <div>
          <h5 className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Implementation Steps
          </h5>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {steps.map((st, idx) => (
              <li key={idx}>{st}</li>
            ))}
          </ol>
        </div>

        {/* Verbatim Script */}
        <div>
          <h5 className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Verbatim Script
          </h5>
          <div className="mt-1.5 rounded-r-md border-l-3 border-teal-600 bg-slate-100/80 px-3 py-2 text-xs italic leading-relaxed text-slate-700 dark:border-teal-400 dark:bg-slate-800/70 dark:text-slate-200">
            {script}
          </div>
        </div>

        {/* Success Indicators & Common Pitfalls side by side on wider screens */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <h5 className="font-mono text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              Success Indicators
            </h5>
            <ul className="mt-1.5 list-disc space-y-1 rounded-md border border-teal-200/80 bg-teal-50/60 py-2 pl-6 pr-3 text-xs leading-relaxed text-slate-700 dark:border-teal-900/60 dark:bg-teal-950/35 dark:text-slate-300">
              {indicators.map((ind, idx) => (
                <li key={idx}>{ind}</li>
              ))}
            </ul>
          </div>

          <div>
            <h5 className="font-mono text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
              Common Pitfalls
            </h5>
            <ul className="mt-1.5 list-disc space-y-1 rounded-md border border-rose-200/80 bg-rose-50/60 py-2 pl-6 pr-3 text-xs leading-relaxed text-slate-700 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-slate-300">
              {pitfalls.map((pit, idx) => (
                <li key={idx}>{pit}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export const StaffDiagnosisView: React.FC<StaffDiagnosisViewProps> = ({ staff, scopeLabel }) => {
  const [openAuditIds, setOpenAuditIds] = useState<Record<string, boolean>>({});
  const [collapsedCardIds, setCollapsedCardIds] = useState<Record<string, boolean>>({});

  const scored = useMemo(
    () => staff.map((s) => ({ member: s, score: scoreStaffMember(s) })),
    [staff]
  );

  if (scored.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
        <ClipboardCheck className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
        <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
          No staff in {scopeLabel} to diagnose yet
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Add staff profiles and planned delegations to view the Delegation Analysis, Matrix, and
          coaching guidance.
        </p>
      </div>
    );
  }

  const avgDelegation = Math.round(
    scored.reduce((sum, x) => sum + x.score.overall, 0) / scored.length
  );

  const allCollapsed = scored.every((x) => Boolean(collapsedCardIds[x.member.id]));

  const toggleAllCards = () => {
    if (allCollapsed) {
      setCollapsedCardIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const x of scored) next[x.member.id] = true;
      setCollapsedCardIds(next);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Banner (inspired by Section 2 Diagnosis header) */}
      <section className="relative overflow-hidden rounded-xl bg-gradient-to-br from-slate-800 via-slate-900 to-teal-950 p-6 text-white shadow-sm dark:border dark:border-slate-800">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-10 -right-10 h-40 w-40 rounded-full bg-white/5"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-teal-300/80">
              Section 2 Diagnosis
            </div>
            <h3 className="mt-1.5 font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              Delegation Analysis — {scored.length} {scored.length === 1 ? 'Staff' : 'Staff'}
            </h3>
            <p className="mt-1 text-xs text-slate-300">
              {scopeLabel} · Vroom-Yetton readiness fit, Preferential Attachment, Progress
              Principle &amp; Resilience
            </p>
          </div>

          <div className="inline-flex flex-col items-center justify-center self-start rounded-xl border-2 border-white/25 bg-white px-5 py-3 text-center shadow-md sm:self-auto dark:bg-slate-950 dark:border-slate-700">
            <span
              className={`font-display text-3xl font-extrabold leading-none tabular-nums ${scoreColorClass(
                avgDelegation
              )}`}
            >
              {avgDelegation}
            </span>
            <span className="mt-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              Avg Delegation
            </span>
          </div>
        </div>
      </section>

      {/* Delegation Matrix Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-block rounded bg-slate-100 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Delegation Matrix
          </span>
          <button
            type="button"
            onClick={toggleAllCards}
            className="text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400"
          >
            {allCollapsed ? 'Expand All Staff Cards' : 'Collapse All Staff Cards'}
          </button>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b-2 border-slate-200 bg-slate-50/80 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="py-2.5 pl-3 pr-3">Staff</th>
                <th className="py-2.5 px-2.5">Adopter</th>
                <th className="py-2.5 px-2.5">Rec.</th>
                <th className="py-2.5 px-2.5">Chosen</th>
                <th className="py-2.5 px-2.5">Overall</th>
                <th className="py-2.5 px-2.5">Vroom</th>
                <th className="py-2.5 px-2.5">Fit</th>
                <th className="py-2.5 px-2.5">Prog</th>
                <th className="py-2.5 pl-2.5 pr-3">Res</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {scored.map(({ member, score }) => {
                const adopter = getAdopterMeta(member.adopterType);
                const mismatch = member.vroomChoice !== score.recommendedVroom;
                return (
                  <tr
                    key={member.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 pl-3 pr-3 font-semibold text-slate-900 dark:text-slate-100">
                      {member.name || 'Unnamed'}
                    </td>
                    <td className="py-2.5 px-2.5">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${adopter.badgeClass}`}
                      >
                        {adopter.shortLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 font-mono font-bold text-teal-700 dark:text-teal-400">
                      {score.recommendedVroom}
                    </td>
                    <td
                      className={`py-2.5 px-2.5 font-mono font-semibold ${
                        mismatch
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {member.vroomChoice}
                    </td>
                    <td
                      className={`py-2.5 px-2.5 font-mono text-sm font-bold tabular-nums ${scoreColorClass(
                        score.overall
                      )}`}
                    >
                      {score.overall}
                    </td>
                    <td className="py-2.5 px-2.5">
                      <MiniBar val={score.vroom} />
                    </td>
                    <td className="py-2.5 px-2.5">
                      <MiniBar val={score.att} />
                    </td>
                    <td className="py-2.5 px-2.5">
                      <MiniBar val={score.prog} />
                    </td>
                    <td className="py-2.5 pl-2.5 pr-3">
                      <MiniBar val={score.res} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Per-Staff Full Diagnosis Cards */}
      <div className="space-y-4">
        {scored.map(({ member, score }, index) => {
          const adopter = getAdopterMeta(member.adopterType);
          const chosenMeta = getVroomMeta(member.vroomChoice);
          const gauge = gaugeClasses(score.overall);
          const isCollapsed = Boolean(collapsedCardIds[member.id]);
          const auditOpen = Boolean(openAuditIds[member.id]);
          const nm = member.name || `Staff ${index + 1}`;
          const isEarlyProfile =
            member.adopterType === 'innovator' || member.adopterType === 'early_adopt';

          const fitNote =
            score.fitGap === 0
              ? 'Exact match — optimal.'
              : score.fitGap === 1
              ? 'One step from readiness — reasonable.'
              : `${score.fitGap} steps from readiness — consider adjusting to ${score.recommendedVroom}.`;

          const rogersSteps = [
            `Match delegation language to ${adopter.label} communication style.`,
            `Set check-ins: ${isEarlyProfile ? 'monthly' : 'fortnightly'}.`,
            `Identify a peer reference in the department for ${nm}.`,
          ];
          const rogersScript = isEarlyProfile
            ? '"Take the lead on this. I trust your judgment. Let\'s check in [timeframe]."'
            : '"[Colleague X] has done something similar — their experience might be useful before you begin."';
          const rogersIndicators = [
            `${nm} reports feeling appropriately supported`,
            'Check-in frequency matches autonomy readiness',
          ];
          const rogersPitfalls = [
            'Delegating frontier tasks to Late Majority / Laggard profiles',
            'Over-managing Innovators and Early Adopters',
          ];

          const vroomSteps = [
            'Review style against actual capacity, not your default.',
            'Adjust before delegation begins — mid-course changes confuse.',
            'Plan first check-in with style-appropriate structure.',
          ];
          const vroomScript =
            score.recommendedVroom === 'GII'
              ? '"This is your project. I\'m a resource if needed. Let\'s check in [timeframe]."'
              : '"I need you to work on [aspect]. Here are the parameters. Let\'s meet [timeframe] for a progress review."';
          const vroomIndicators = [
            `${nm} reports the right level of support and autonomy`,
            'Task progress aligns with agreed milestones',
          ];
          const vroomPitfalls = [
            'Defaulting to preferred style regardless of readiness',
            'Micro-managing after communicating autonomy',
          ];

          return (
            <article
              key={member.id}
              className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              {/* Staff Header with Delegation Gauge */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedCardIds((prev) => ({
                      ...prev,
                      [member.id]: !prev[member.id],
                    }))
                  }
                  className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5 text-left"
                >
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    Staff {index + 1}
                  </span>
                  <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {nm}
                  </h4>
                  <span
                    className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${adopter.badgeClass}`}
                  >
                    {adopter.label}
                  </span>
                  {isCollapsed ? (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                <div
                  className={`inline-flex min-w-[84px] flex-col items-center justify-center rounded-lg border-2 px-3 py-1.5 text-center ${gauge.box}`}
                >
                  <span
                    className={`font-display text-2xl font-extrabold leading-none tabular-nums ${gauge.num}`}
                  >
                    {score.overall}
                  </span>
                  <span
                    className={`mt-1 font-mono text-[9px] font-bold uppercase tracking-wider ${gauge.lbl}`}
                  >
                    Delegation
                  </span>
                </div>
              </div>

              {!isCollapsed && (
                <div className="mt-4 space-y-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                  {/* Delegated Task Callout */}
                  {member.task.trim() && (
                    <div className="rounded-lg border border-teal-200 bg-teal-50/60 px-4 py-3 dark:border-teal-900/70 dark:bg-teal-950/30">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                        Delegated Task
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                        {member.task}
                      </p>
                    </div>
                  )}

                  {/* 4 Dimension Score Bars */}
                  <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                    <ScoreBar label="Vroom-Yetton" value={score.vroom} />
                    <ScoreBar label="Pref. Attachment" value={score.att} />
                    <ScoreBar label="Progress" value={score.prog} />
                    <ScoreBar label="Resilience" value={score.res} />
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
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      <span>Score Audit</span>
                      <span className="font-normal normal-case text-slate-400">
                        {auditOpen ? '▲ hide' : '▼ click to expand'}
                      </span>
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
                          title="Progress"
                          total={score.prog}
                          rows={score.audits.prog}
                        />
                        <AuditGroup
                          title="Resilience"
                          total={score.res}
                          rows={score.audits.res}
                        />
                      </div>
                    )}
                  </div>

                  {/* Structured Critique Cards (Rogers + Vroom-Yetton) */}
                  <div className="space-y-3">
                    <CritiqueCard
                      severity={severityFromScore(score.overall)}
                      title={`Rogers' Adoption Theory — ${adopter.label}`}
                      summary={`${adopter.label}: ${adopter.guidance}`}
                      steps={rogersSteps}
                      script={rogersScript}
                      indicators={rogersIndicators}
                      pitfalls={rogersPitfalls}
                    />

                    <CritiqueCard
                      severity={severityFromScore(score.vroom)}
                      title={`Vroom-Yetton — ${nm}`}
                      summary={`Chosen: ${chosenMeta.label}. ${fitNote} Recommended: ${score.recommendedVroom}.`}
                      steps={vroomSteps}
                      script={vroomScript}
                      indicators={vroomIndicators}
                      pitfalls={vroomPitfalls}
                    />
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
