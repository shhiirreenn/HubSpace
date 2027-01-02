import type {
  DepartmentConfig,
  DepartmentId,
  StaffAdopterType,
  StaffMember,
  StaffWinCategory,
  StaffWinEntry,
  VroomStyle,
} from '../types';
import {
  escapeCsvCell,
  generateId,
  normalizeToISODate,
  parseCsvRows,
  todayISO,
} from './workspace';

export const STAFF_COMMITTEES = [
  'Department Leadership',
  'School Curriculum Committee',
  'Assessment and Examination Committee',
  'Year Head Pastoral Team',
  'Professional Development Committee',
  'SSD / Discipline Management Committee',
  'Mother Tongue Committee',
  'Applied Learning Programme (ALP)',
  'Learning for Life Programme (LLP)',
  'Student Leadership Committee',
  'Staff Well-being Committee',
  'ICT & EdTech Committee',
  'School Marketing & Communications',
  'Project Work (PW) Committee',
  'Values-in-Action (VIA) Committee',
  'CCA Management Committee',
  'Parent Support Group (PSG) Liaison',
  'ECG Guidance Committee',
  'SEN / Learning Support Committee',
  'School Safety & Security Committee',
] as const;

export const STAFF_STRENGTHS = [
  'Curriculum Design & Development',
  'Instructional Leadership',
  'Assessment Design & Literacy',
  'Coaching & Mentoring',
  'Differentiated Instruction',
  'AI Supported Learning',
  'Strategic Planning',
  'Staff Development & PD Facilitation',
  'Lesson Study Facilitation',
  'Educational Research',
  'EdTech Integration',
  'Communication & Stakeholder Engagement',
  'Project Management',
  'Cross-disciplinary Collaboration',
  'Resource Development',
  'Parent & Community Engagement',
  'Student Motivation & Pastoral Leadership',
  'Creative Problem-Solving',
  'AI Adoption',
  'Flipped Classroom',
  'Pedagogical Innovation',
] as const;

export interface AdopterMeta {
  id: StaffAdopterType;
  label: string;
  shortLabel: string;
  desc: string;
  badgeClass: string;
  guidance: string;
}

export const ADOPTER_PROFILES: AdopterMeta[] = [
  {
    id: 'innovator',
    label: 'Innovator',
    shortLabel: 'Innovator',
    desc: 'Risk-taker, tech-savvy, comfortable with uncertainty. First to embrace new ideas; high ambiguity tolerance.',
    badgeClass:
      'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
    guidance:
      'High autonomy, ambiguity tolerance, minimal oversight. Delegate frontier tasks and pilots.',
  },
  {
    id: 'early_adopt',
    label: 'Early Adopter',
    shortLabel: 'Early Adopter',
    desc: 'Opinion leader, respected peer. Judicious adopter who translates innovations for others; socially credible.',
    badgeClass:
      'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
    guidance:
      'Opinion leader. Delegate tasks that require translating new practices and modelling for peers.',
  },
  {
    id: 'early_maj',
    label: 'Early Majority',
    shortLabel: 'Early Majority',
    desc: 'Pragmatic and deliberate. Adopts after seeing peer evidence; above-average social connections; risk-averse.',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    guidance:
      'Needs peer evidence. Pair with an Early Adopter first and share concrete examples.',
  },
  {
    id: 'late_maj',
    label: 'Late Majority',
    shortLabel: 'Late Majority',
    desc: 'Skeptical and cautious. Responds to peer pressure and social norms; prefers certainty over novelty.',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    guidance:
      'Responds to established norms. Delegate clearly scoped work once practices are proven.',
  },
  {
    id: 'laggard',
    label: 'Laggard',
    shortLabel: 'Laggard',
    desc: 'Tradition-bound, suspicious of change. Isolated social network; adopts only when no alternative remains.',
    badgeClass:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
    guidance:
      'Tradition-bound. Delegate essential, well-structured tasks with clear guardrails and support.',
  },
];

export interface VroomMeta {
  id: VroomStyle;
  label: string;
  desc: string;
}

export const VROOM_STYLES: VroomMeta[] = [
  {
    id: 'AI',
    label: 'AI — Autocratic I',
    desc: 'Decide alone using information already available to you. No staff input is sought.',
  },
  {
    id: 'AII',
    label: 'AII — Autocratic II',
    desc: 'Obtain specific data from staff members, then decide alone. Staff provide information, not opinions.',
  },
  {
    id: 'CI',
    label: 'CI — Consultative I',
    desc: 'Consult staff members individually, consider their views, then decide alone.',
  },
  {
    id: 'CII',
    label: 'CII — Consultative II',
    desc: 'Consult the department as a group, consider collective input, then decide alone.',
  },
  {
    id: 'GII',
    label: 'GII — Delegative',
    desc: 'Facilitate team decision-making. You accept and implement whatever decision the group reaches.',
  },
];

export const WIN_CATEGORIES: Array<{ id: StaffWinCategory; label: string }> = [
  { id: 'student-impact', label: 'Student Impact' },
  { id: 'pedagogy', label: 'Pedagogy & Curriculum' },
  { id: 'team-support', label: 'Team & Collaboration' },
  { id: 'innovation', label: 'Innovation / Initiative' },
  { id: 'leadership', label: 'Leadership & Ownership' },
];

export interface ReflectionPrompt {
  title: string;
  intro: string;
  questions: Array<[string, string]>;
  takeaway: string;
}

export const STAFF_REFLECT_PROMPTS: Record<
  'connector' | 'sliders' | 'wins' | 'challenge' | 'delegation',
  ReflectionPrompt
> = {
  connector: {
    title: 'Six Degrees · External Tie',
    intro:
      'Yes/No tells you whether a bridge exists. Recording the domain tells you what it is a bridge to — which is what makes it useful when you actually need it.',
    questions: [
      [
        '1. Domain, not name.',
        'What kind of network is this — another school, cluster body, industry, or community group? A field or role is enough.',
      ],
      [
        '2. Has it been used recently?',
        'A tie logged two years ago is not the same as one you can call on this term.',
      ],
      [
        '3. Could you find this without asking them?',
        'If no, that is why it is worth recording now while you know it.',
      ],
    ],
    takeaway:
      'Turns "Connector: Yes" into a mappable bridge your department can actually draw on.',
  },
  sliders: {
    title: 'Rogers Profile & Readiness Sliders',
    intro:
      'An adopter profile label should line up with how much autonomy this person is ready for, how wide their network reach is, and how much pressure they can absorb right now.',
    questions: [
      [
        '1. Does the label match the sliders?',
        'Do the adopter profile and the three scores pull in the same direction (or e.g. an "Innovator" with low autonomy preference)?',
      ],
      [
        '2. If they disagree, which is more accurate?',
        'The label is a broad category; the sliders are your specific read right now — usually trust the sliders.',
      ],
      [
        '3. What does Resilience suggest?',
        'Does this person have real room to take on more, or are they already close to capacity?',
      ],
    ],
    takeaway:
      'Two teachers with the same adopter label can have very different slider profiles — let the sliders shape how you delegate.',
  },
  wins: {
    title: 'Progress Principle · Staff Wins & Impact',
    intro:
      'Noticing a win privately is not the same as acknowledging it. A real win only acts as a nourisher and catalyst when you name it specifically with the teacher.',
    questions: [
      [
        '1. Did I actually tell them?',
        'Or did I just notice it privately and move on? Toggle "Acknowledged" once you have actually shared it.',
      ],
      [
        '2. Was it specific?',
        'Naming what exactly they did and its concrete impact on students or colleagues lands far better than generic praise.',
      ],
      [
        '3. If a teacher has no wins logged, why?',
        'Is it because there has not been a moment yet — or because you have not been looking for one?',
      ],
    ],
    takeaway:
      'Consistent, specific win logs both sustain day-to-day motivation and build rich evidence for year-end reviews.',
  },
  challenge: {
    title: 'Challenge ↔ Development Resource Fit',
    intro:
      'These two fields should connect directly — the development resource named should actually move the stated challenge, not just be a generic PD item.',
    questions: [
      [
        '1. Does the resource address the challenge?',
        'Or is it a generic answer ("more PD", "a course") that does not touch the real bottleneck?',
      ],
      [
        '2. Is this a resource problem or a relational one?',
        'Some challenges need a tool or training (catalyst); others need coaching, check-ins, or a sounding board (nourisher).',
      ],
      [
        '3. Have I actually asked them?',
        'Is this your guess at what they need, or something they shared with you directly?',
      ],
    ],
    takeaway:
      'Verify the challenge and resource genuinely map to each other before finalising a delegation plan.',
  },
  delegation: {
    title: 'Tailored Delegation & Vroom-Yetton Fit',
    intro:
      'Your rationale should justify the task using this teacher’s specific profile above — not read like a generic statement anyone could swap onto another card.',
    questions: [
      [
        '1. Is my rationale specific to them?',
        'Does it connect to their strengths, adopter profile, or emerging competencies above?',
      ],
      [
        '2. Does the Vroom-Yetton style match their autonomy readiness?',
        'Are you matching their readiness, or defaulting to your own habitual style regardless of who it is?',
      ],
      [
        '3. Is it actually theirs to own?',
        'Once delegated, is real decision-making with them — or are you still holding it while calling it delegation?',
      ],
    ],
    takeaway:
      'A strong delegation plan reads differently for each staff member and actively builds their capacity.',
  },
};

export interface AuditRow {
  factor: string;
  delta: string;
  met: boolean;
}

export interface StaffScoreResult {
  net: number;
  vroom: number;
  att: number;
  prog: number;
  res: number;
  overall: number;
  recommendedVroom: VroomStyle;
  taskMatches: string[];
  fitGap: number;
  readiness: number;
  audits: {
    net: AuditRow[];
    vroom: AuditRow[];
    att: AuditRow[];
    prog: AuditRow[];
    res: AuditRow[];
  };
}

export function getAdopterMeta(id: StaffAdopterType): AdopterMeta {
  return ADOPTER_PROFILES.find((a) => a.id === id) ?? ADOPTER_PROFILES[2];
}

export function getVroomMeta(id: VroomStyle): VroomMeta {
  return VROOM_STYLES.find((v) => v.id === id) ?? VROOM_STYLES[3];
}

export function hasRogersSliderMismatch(s: StaffMember): boolean {
  const topTier = s.adopterType === 'innovator' || s.adopterType === 'early_adopt';
  return topTier && (s.autoPref <= 2 || s.netBreadth <= 2);
}

/**
 * Exact Section 2 scoring engine ported from HOD Live Model v19,
 * adapted to recognize multi-entry wins logs (any logged win counts as documented).
 */
export function scoreStaffMember(s: StaffMember): StaffScoreResult {
  const adNet: Record<StaffAdopterType, number> = {
    innovator: 24,
    early_adopt: 20,
    early_maj: 10,
    late_maj: 4,
    laggard: 0,
  };
  const adAu: Record<StaffAdopterType, number> = {
    innovator: 22,
    early_adopt: 18,
    early_maj: 8,
    late_maj: 3,
    laggard: 0,
  };
  const sRank: Record<VroomStyle, number> = {
    AI: 1,
    AII: 2,
    CI: 3,
    CII: 4,
    GII: 5,
  };

  const adopter = getAdopterMeta(s.adopterType);
  const comms = (s.committees?.length ?? 0) + (s.customComms?.length ?? 0);
  const hasWin = (s.wins?.length ?? 0) > 0;

  // 1. Six Degrees (Network)
  let net = Math.round((s.netBreadth / 5) * 15) + (adNet[s.adopterType] || 0);
  if (comms >= 2) net += 12;
  if (s.cluster?.trim()) net += 8;
  if (s.connector === 'yes') net += 14;
  net = Math.min(net, 100);

  // 2. Vroom-Yetton Readiness & Fit
  let vroom = Math.round((s.autoPref / 5) * 14) + (adAu[s.adopterType] || 0);
  if (s.teachHrs < 22) vroom += 10;
  if ((s.strengths?.length ?? 0) >= 3) vroom += 8;
  const chosen = sRank[s.vroomChoice || 'CII'] || 4;
  const readiness = Math.max(
    1,
    Math.min(5, Math.round(s.autoPref * 0.8 + ((adAu[s.adopterType] || 0) / 22) * 1.2))
  );
  const fitGap = Math.abs(chosen - readiness);
  if (fitGap === 0) vroom += 14;
  else if (fitGap === 1) vroom += 8;
  else if (fitGap >= 3) vroom -= 6;
  vroom = Math.min(Math.max(vroom, 0), 100);

  // 3. Preferential Attachment (Task-Strength Fit)
  const tw = (s.task || '')
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 3);
  const taskMatches = (s.strengths || []).filter((st) =>
    tw.some((w) => st.toLowerCase().includes(w))
  );
  let att = taskMatches.length * 22 + (s.strengths?.length ?? 0) * 6;
  if (s.emerging?.trim()) att += 14;
  if (s.rationale?.trim()) att += 12;
  att = Math.min(att, 100);

  // 4. Progress Principle
  let prog = 0;
  if (hasWin) prog += 28;
  if (s.challenge?.trim()) prog += 10;
  if (s.devHrs >= 1) prog += 14;
  if ((s.strengths?.length ?? 0) >= 2) prog += 22;
  if (s.teachHrs <= 20) prog += 14;
  prog = Math.min(prog, 100);

  // 5. Resilience
  let res = s.resilience * 14;
  if (comms >= 1 && comms <= 3) res += 12;
  if (s.teachHrs <= 22) res += 12;
  if (hasWin) res += 16;
  res = Math.min(res, 100);

  const overall = Math.round((net + vroom + att + prog + res) / 5);
  const recommendedVroom: VroomStyle =
    vroom >= 75 ? 'GII' : vroom >= 58 ? 'CII' : vroom >= 40 ? 'CI' : 'AII';

  return {
    net,
    vroom,
    att,
    prog,
    res,
    overall,
    recommendedVroom,
    taskMatches,
    fitGap,
    readiness,
    audits: {
      net: [
        {
          factor: `Network breadth (${s.netBreadth}/5) × 3`,
          delta: `+${Math.round((s.netBreadth / 5) * 15)}`,
          met: s.netBreadth >= 3,
        },
        {
          factor: `Adopter network bonus (${adopter.label})`,
          delta: `+${adNet[s.adopterType] || 0}`,
          met: (adNet[s.adopterType] || 0) > 8,
        },
        {
          factor: `Committees ≥ 2 (actual: ${comms})`,
          delta: comms >= 2 ? '+12' : '0',
          met: comms >= 2,
        },
        {
          factor: 'Cluster project participation',
          delta: s.cluster?.trim() ? '+8' : '0',
          met: Boolean(s.cluster?.trim()),
        },
        {
          factor: 'External network connector',
          delta: s.connector === 'yes' ? '+14' : '0',
          met: s.connector === 'yes',
        },
      ],
      vroom: [
        {
          factor: `Autonomy preference (${s.autoPref}/5) × 2.8`,
          delta: `+${Math.round((s.autoPref / 5) * 14)}`,
          met: s.autoPref >= 3,
        },
        {
          factor: `Adopter autonomy bonus (${adopter.label})`,
          delta: `+${adAu[s.adopterType] || 0}`,
          met: (adAu[s.adopterType] || 0) > 8,
        },
        {
          factor: `Teaching < 22h/wk (actual: ${s.teachHrs}h)`,
          delta: s.teachHrs < 22 ? '+10' : '0',
          met: s.teachHrs < 22,
        },
        {
          factor: `Strengths ≥ 3 (actual: ${s.strengths?.length ?? 0})`,
          delta: (s.strengths?.length ?? 0) >= 3 ? '+8' : '0',
          met: (s.strengths?.length ?? 0) >= 3,
        },
        {
          factor: `Vroom fit: chosen ${s.vroomChoice || 'CII'} vs rec ${recommendedVroom} (gap ${fitGap})`,
          delta: fitGap === 0 ? '+14' : fitGap === 1 ? '+8' : fitGap >= 3 ? '−6' : '0',
          met: fitGap <= 1,
        },
      ],
      att: [
        {
          factor: `Task–strength overlaps: ${taskMatches.length}${taskMatches.length ? ` (${taskMatches.join(', ')})` : ''}`,
          delta: `+${taskMatches.length * 22}`,
          met: taskMatches.length > 0,
        },
        {
          factor: `Strength count (${s.strengths?.length ?? 0} × 6)`,
          delta: `+${(s.strengths?.length ?? 0) * 6}`,
          met: (s.strengths?.length ?? 0) > 0,
        },
        {
          factor: 'Emerging competency named',
          delta: s.emerging?.trim() ? '+14' : '0',
          met: Boolean(s.emerging?.trim()),
        },
        {
          factor: 'Delegation rationale documented',
          delta: s.rationale?.trim() ? '+12' : '0',
          met: Boolean(s.rationale?.trim()),
        },
      ],
      prog: [
        {
          factor: `Staff win(s) logged (${s.wins?.length ?? 0})`,
          delta: hasWin ? '+28' : '0',
          met: hasWin,
        },
        {
          factor: 'Current challenge articulated',
          delta: s.challenge?.trim() ? '+10' : '0',
          met: Boolean(s.challenge?.trim()),
        },
        {
          factor: `Dev time ≥ 1h/wk (actual: ${s.devHrs}h)`,
          delta: s.devHrs >= 1 ? '+14' : '0',
          met: s.devHrs >= 1,
        },
        {
          factor: `Strengths ≥ 2 (actual: ${s.strengths?.length ?? 0})`,
          delta: (s.strengths?.length ?? 0) >= 2 ? '+22' : '0',
          met: (s.strengths?.length ?? 0) >= 2,
        },
        {
          factor: `Teaching ≤ 20h/wk (actual: ${s.teachHrs}h)`,
          delta: s.teachHrs <= 20 ? '+14' : '0',
          met: s.teachHrs <= 20,
        },
      ],
      res: [
        {
          factor: `Resilience slider (${s.resilience}/5) × 14`,
          delta: `+${s.resilience * 14}`,
          met: s.resilience >= 3,
        },
        {
          factor: `Committees 1–3 (actual: ${comms})`,
          delta: comms >= 1 && comms <= 3 ? '+12' : '0',
          met: comms >= 1 && comms <= 3,
        },
        {
          factor: `Teaching ≤ 22h/wk (actual: ${s.teachHrs}h)`,
          delta: s.teachHrs <= 22 ? '+12' : '0',
          met: s.teachHrs <= 22,
        },
        {
          factor: 'Staff win documented',
          delta: hasWin ? '+16' : '0',
          met: hasWin,
        },
      ],
    },
  };
}

// ---------- Staff CSV Export & Import ----------

export function staffProfilesToCsv(staff: StaffMember[]): string {
  const headers = [
    'id',
    'departmentId',
    'name',
    'role',
    'adopterType',
    'teachHrs',
    'devHrs',
    'committeesJson',
    'customCommsJson',
    'cluster',
    'adhoc',
    'strengthsJson',
    'interests',
    'emerging',
    'winsJson',
    'challenge',
    'devRes',
    'connector',
    'externalTie',
    'resilience',
    'autoPref',
    'netBreadth',
    'task',
    'rationale',
    'vroomChoice',
  ];
  const lines = [headers.join(',')];
  for (const s of staff) {
    const row: Record<string, unknown> = {
      id: s.id,
      departmentId: s.departmentId,
      name: s.name,
      role: s.role,
      adopterType: s.adopterType,
      teachHrs: s.teachHrs,
      devHrs: s.devHrs,
      committeesJson: JSON.stringify(s.committees || []),
      customCommsJson: JSON.stringify(s.customComms || []),
      cluster: s.cluster || '',
      adhoc: s.adhoc || '',
      strengthsJson: JSON.stringify(s.strengths || []),
      interests: s.interests || '',
      emerging: s.emerging || '',
      winsJson: JSON.stringify(s.wins || []),
      challenge: s.challenge || '',
      devRes: s.devRes || '',
      connector: s.connector,
      externalTie: s.externalTie || '',
      resilience: s.resilience,
      autoPref: s.autoPref,
      netBreadth: s.netBreadth,
      task: s.task || '',
      rationale: s.rationale || '',
      vroomChoice: s.vroomChoice,
    };
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(','));
  }
  return lines.join('\r\n');
}

export function staffWinsToCsv(
  staff: StaffMember[],
  departments: [DepartmentConfig, DepartmentConfig]
): string {
  const headers = [
    'department',
    'staffName',
    'role',
    'date',
    'category',
    'acknowledged',
    'winOrImpact',
  ];
  const lines = [headers.join(',')];
  const deptLabel = (id: DepartmentId) =>
    departments.find((d) => d.id === id)?.name || id;
  const catLabel = (cat: StaffWinCategory) =>
    WIN_CATEGORIES.find((c) => c.id === cat)?.label || cat;

  for (const s of staff) {
    const sortedWins = [...(s.wins || [])].sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || ''))
    );
    for (const w of sortedWins) {
      lines.push(
        [
          deptLabel(s.departmentId),
          s.name || 'Unnamed Staff',
          s.role || '',
          w.date || '',
          catLabel(w.category),
          w.acknowledged ? 'Yes' : 'No',
          w.text || '',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }
  return lines.join('\r\n');
}

function parseJsonStringArray(raw: string): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((x) => String(x || '').trim()).filter(Boolean);
    }
  } catch {
    return raw
      .split(/[;|]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function parseJsonWins(raw: string): StaffWinEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .filter((w) => w && typeof w.text === 'string' && w.text.trim())
        .map((w) => ({
          id: String(w.id || generateId('win')),
          date: normalizeToISODate(w.date) || todayISO(),
          text: String(w.text).trim(),
          category: (WIN_CATEGORIES.some((c) => c.id === w.category)
            ? w.category
            : 'student-impact') as StaffWinCategory,
          acknowledged: Boolean(w.acknowledged),
        }));
    }
  } catch {
    const trimmed = raw.trim();
    if (trimmed) {
      return [
        {
          id: generateId('win'),
          date: todayISO(),
          text: trimmed,
          category: 'student-impact',
          acknowledged: true,
        },
      ];
    }
  }
  return [];
}

export function csvToStaffProfiles(csvText: string): StaffMember[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name.toLowerCase());
  const nowIso = new Date().toISOString();

  const staff: StaffMember[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const get = (col: string, fallback = '') => {
      const pos = idx(col);
      return pos >= 0 && row[pos] !== undefined ? row[pos].trim() : fallback;
    };
    const name = get('name');
    if (!name) continue;

    const rawDept = get('departmentId', 'dept-a').toLowerCase();
    const departmentId: DepartmentId =
      rawDept === 'dept-b' || rawDept.includes('svp') || rawDept.includes('vocational')
        ? 'dept-b'
        : 'dept-a';

    const rawAdopt = get('adopterType', 'early_maj').toLowerCase();
    const adopterType: StaffAdopterType = ADOPTER_PROFILES.some((a) => a.id === rawAdopt)
      ? (rawAdopt as StaffAdopterType)
      : 'early_maj';

    const rawVroom = get('vroomChoice', 'CII').toUpperCase();
    const vroomChoice: VroomStyle = VROOM_STYLES.some((v) => v.id === rawVroom)
      ? (rawVroom as VroomStyle)
      : 'CII';

    const clamp = (val: string, fallback: number, min: number, max: number) => {
      const n = Number(val);
      return Number.isNaN(n) || val === '' ? fallback : Math.max(min, Math.min(max, n));
    };

    staff.push({
      id: get('id') || generateId('staff'),
      departmentId,
      name,
      role: get('role'),
      adopterType,
      teachHrs: clamp(get('teachHrs'), 20, 0, 40),
      devHrs: clamp(get('devHrs'), 1, 0, 20),
      committees: parseJsonStringArray(get('committeesJson') || get('committees')),
      customComms: parseJsonStringArray(get('customCommsJson') || get('customComms')),
      cluster: get('cluster'),
      adhoc: get('adhoc'),
      strengths: parseJsonStringArray(get('strengthsJson') || get('strengths')),
      interests: get('interests'),
      emerging: get('emerging'),
      wins: parseJsonWins(get('winsJson') || get('wins') || get('win')),
      challenge: get('challenge'),
      devRes: get('devRes'),
      connector: get('connector').toLowerCase() === 'yes' ? 'yes' : 'no',
      externalTie: get('externalTie'),
      resilience: clamp(get('resilience'), 3, 1, 5),
      autoPref: clamp(get('autoPref'), 3, 1, 5),
      netBreadth: clamp(get('netBreadth'), 3, 1, 5),
      task: get('task'),
      rationale: get('rationale'),
      vroomChoice,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }
  return staff;
}
