import { createComebackRoadmap, getRoadmapPosition, toggleRoadmapAnchor } from '../engine/comebackRoadmapEngine';
import { getProgression } from '../engine/missionsEngine';
import { getActiveQuitPlan, getQuitStats, quitPlanName } from '../engine/quitEngine';
import { getComebackTrack } from '../data/comebackTracks';
import type {
  AiActionReceipt,
  AiAppAction,
  AiComebackAnchorId,
  AiModalTarget,
  AiNavTarget,
  AiRoadmapPreview,
  ComebackRoadmapState,
  ComebackTrackId,
  FocusSoundPreset,
  UserState,
  VoiceNoteMeta,
} from '../types';
import { applyHabitActions, restoreHabitUndoSnapshot, type HabitUndoSnapshot } from './aiHabitActions';
import { GUEST_MAX_WRITTEN_NOTES, canAccess, type AuthRole } from './permissions';

const TIME_HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const VALID_TRACK_IDS = new Set<ComebackTrackId>([
  'exam_deep_study',
  'builder_career_sprint',
  'fitness_energy_rebuild',
  'digital_monk',
  'custom_2027',
]);

const VALID_ANCHOR_IDS = new Set<AiComebackAnchorId>([
  'morning_primer',
  'deep_output',
  'circadian_shutdown',
  'weekly_calibration',
]);

const ANCHOR_LABELS: Record<AiComebackAnchorId, string> = {
  morning_primer: 'Morning Reset',
  deep_output: 'Deep Focus Block',
  circadian_shutdown: 'Evening Wind-Down',
  weekly_calibration: 'Sunday Check-In',
};

const TAB_LABELS: Record<AiNavTarget, string> = {
  roadmap: 'Roadmap',
  sos: 'Neuron',
  focus: 'Focus',
  voice: 'Manifestation',
  profile: 'Profile',
  settings: 'Settings',
};

const MODAL_LABELS: Record<AiModalTarget, string> = {
  urge_wave: '3-min Urge Wave',
  urge_interceptor: 'Urge Pause',
  elo_ledger: 'Elo Ledger',
  install_guide: 'Install Guide',
};

const SOUND_LABELS: Record<FocusSoundPreset, string> = {
  none: 'Silent',
  brown: 'Brown noise',
  pink: 'Pink noise',
  beta_pulse: 'Beta pulse',
  gamma_40hz: '40Hz focus',
};

export interface AppActionUndoSnapshot {
  comebackChanged?: boolean;
  prevComeback?: ComebackRoadmapState;
  nextComeback?: ComebackRoadmapState;
  circadianChanged?: boolean;
  prevCircadian?: UserState['circadian'];
  tomorrowChanged?: boolean;
  prevRituals?: NonNullable<UserState['dailyRhythms']>['dailyRituals'];
  addedNoteIds?: string[];
  habitUndo?: HabitUndoSnapshot | null;
}

export interface UiActionEffects {
  startFocus?: {
    minutes: number;
    taskName?: string;
    soundPreset?: FocusSoundPreset;
    autoStart?: boolean;
  };
  controlFocus?: 'pause' | 'resume' | 'reset';
  navigateTab?: AiNavTarget;
  openModal?: AiModalTarget;
  markQuitClean?: boolean;
  addedNotes?: VoiceNoteMeta[];
}

export interface ApplyAppActionsResult {
  nextState: UserState;
  mutated: boolean;
  receipts: AiActionReceipt[];
  effects: UiActionEffects;
  skippedReasons: string[];
  roadmapPreview: AiRoadmapPreview | null;
  undoSnapshot: AppActionUndoSnapshot | null;
  summaryLine?: string;
}

function makeReceiptId(prefix: string, idx: number): string {
  return `rc_${prefix}_${idx}_${Date.now().toString(36)}`;
}

/** Builds a compact, privacy-safe snapshot of live app state for the AI prompt. Never includes quitPlans, slips, or transcripts. */
export function buildCompactAppContext(params: {
  state: UserState;
  activeTab: AiNavTarget;
  displayName?: string;
  isLight: boolean;
  focusRunning: boolean;
  focusTask: string;
  focusMinutesLeft: number;
  todayDeepMinutes: number;
  isFollowUp?: boolean;
}) {
  const {
    state,
    activeTab,
    displayName,
    isLight,
    focusRunning,
    focusTask,
    focusMinutesLeft,
    todayDeepMinutes,
    isFollowUp,
  } = params;

  const todayKey = state.today.date;
  const roadmap = state.comebackRoadmap;
  const comeback = roadmap
    ? (() => {
        const pos = getRoadmapPosition(roadmap, todayKey);
        const todayAnchors = roadmap.dailyAnchors[todayKey] ?? {};
        const anchorIds: AiComebackAnchorId[] =
          pos.weekNumber >= 4
            ? ['morning_primer', 'deep_output', 'circadian_shutdown', 'weekly_calibration']
            : ['morning_primer', 'deep_output', 'circadian_shutdown'];
        return {
          title: roadmap.title,
          week: pos.weekNumber,
          day: pos.dayNumber,
          tier: roadmap.workingTier,
          chaosFloor: roadmap.chaosFloorActive,
          restToday: roadmap.plannedRestDates.includes(todayKey),
          bedtimeCutoff: roadmap.bedtimeCutoff,
          anchorsDone: anchorIds.filter((id) => Boolean(todayAnchors[id])),
          anchorsOpen: anchorIds.filter((id) => !todayAnchors[id]),
          capstone: roadmap.capstoneTitle,
          milestones: roadmap.capstoneMilestones.length,
        };
      })()
    : undefined;

  const tomorrowStep = state.dailyRhythms?.dailyRituals[todayKey]?.tomorrowInbox?.trim() || undefined;

  if (isFollowUp) {
    return {
      elo: Math.round(state.elo),
      streak: state.streak,
      urgesSurfedToday: state.today.urgesSurfed ?? 0,
      activeTab,
      theme: isLight ? 'light' : 'dark',
      focusRunning,
      todayDeepMinutes,
      ...(comeback ? { comeback } : {}),
    };
  }

  return {
    displayName: displayName || 'Friend',
    elo: Math.round(state.elo),
    honor: Math.round(state.honor),
    streak: state.streak,
    longestStreak: state.longestStreak,
    primaryBottleneck: state.primaryBottleneck || '',
    urgesSurfedToday: state.today.urgesSurfed ?? 0,
    activeTab,
    theme: isLight ? 'light' : 'dark',
    wakeTime: state.circadian.wakeTime,
    bedTime: state.circadian.bedTime,
    focusRunning,
    ...(focusTask.trim() ? { focusTask: focusTask.trim().slice(0, 60) } : {}),
    ...(focusRunning ? { focusMinutesLeft } : {}),
    todayDeepMinutes,
    ...(tomorrowStep ? { tomorrowStep: tomorrowStep.slice(0, 120) } : {}),
    ...(comeback ? { comeback } : {}),
  };
}

/** Builds a crisp local status summary with zero API cost. */
export function buildLocalStatusSummary(params: {
  state: UserState;
  todayDeepMinutes: number;
  includePrivateQuitDay?: boolean;
}): string {
  const { state, todayDeepMinutes, includePrivateQuitDay = true } = params;
  const prog = getProgression(state);
  const lines = [
    `- **${Math.round(state.elo)} Elo** · **${state.streak}-day streak** (best ${state.longestStreak}d)`,
    `- **Level ${prog.level}** (${prog.xp} XP) · **${Math.round(state.honor)}%** consistency`,
    `- **Focus today**: ${Math.round(todayDeepMinutes)}m · **Urges beaten**: ${state.today.urgesSurfed ?? 0}`,
  ];

  if (state.comebackRoadmap) {
    const pos = getRoadmapPosition(state.comebackRoadmap, state.today.date);
    const doneCount = Object.values(state.comebackRoadmap.dailyAnchors[state.today.date] ?? {}).filter(Boolean).length;
    lines.push(
      `- **12-Week Plan**: ${state.comebackRoadmap.title} (W${pos.weekNumber}/12 · D${pos.dayNumber}/84 · ${doneCount} anchors done)`
    );
  }

  if (includePrivateQuitDay) {
    const activePlan = getActiveQuitPlan(state.quitPlans);
    const stats = activePlan ? getQuitStats(activePlan, state.today.date) : null;
    if (activePlan && stats) {
      lines.push(
        `- **Quit Road (${quitPlanName(activePlan)})**: Day ${stats.cleanTotal}/90 (${stats.stage.name})`
      );
    }
  }

  const tomorrow = state.dailyRhythms?.dailyRituals[state.today.date]?.tomorrowInbox?.trim();
  if (tomorrow) lines.push(`- **Tomorrow step**: ${tomorrow}`);
  return lines.join('\n');
}

/** Executes validated AI actions across EloHabit's features and builds a clean Undo snapshot + UI receipts. */
export function applyAppActions(
  state: UserState,
  rawActions: AiAppAction[],
  role: AuthRole = 'member'
): ApplyAppActionsResult {
  let current = state;
  let mutated = false;
  const receipts: AiActionReceipt[] = [];
  const effects: UiActionEffects = {};
  const skippedReasons: string[] = [];
  let roadmapPreview: AiRoadmapPreview | null = null;
  let habitUndo: HabitUndoSnapshot | null = null;

  const undo: AppActionUndoSnapshot = {};
  const addedNoteIds: string[] = [];
  const todayKey = state.today.date;

  rawActions.slice(0, 6).forEach((action, idx) => {
    if (!action || typeof action !== 'object') return;

    if (action.type === 'view') {
      receipts.push({
        id: makeReceiptId('view', idx),
        kind: 'info',
        label: 'Status checked',
      });
      return;
    }

    if (action.type === 'start_focus') {
      const minutes = Math.max(1, Math.min(240, Math.round(Number(action.minutes) || 25)));
      const taskName = action.taskName?.trim().slice(0, 80) || undefined;
      const soundPreset = action.soundPreset;
      const autoStart = action.autoStart !== false;
      effects.startFocus = { minutes, taskName, soundPreset, autoStart };
      const detailParts = [
        taskName || '',
        soundPreset ? SOUND_LABELS[soundPreset] : '',
        autoStart ? 'Running' : 'Ready',
      ].filter(Boolean);
      receipts.push({
        id: makeReceiptId('focus', idx),
        kind: 'focus',
        label: `Focus set: ${minutes}m`,
        detail: detailParts.join(' · ') || undefined,
        openTab: 'focus',
      });
      return;
    }

    if (action.type === 'control_focus') {
      effects.controlFocus = action.command;
      const verb =
        action.command === 'pause'
          ? 'Focus timer paused'
          : action.command === 'resume'
          ? 'Focus timer resumed'
          : 'Focus timer reset';
      receipts.push({
        id: makeReceiptId('focus_ctl', idx),
        kind: 'focus',
        label: verb,
        openTab: 'focus',
      });
      return;
    }

    if (action.type === 'navigate') {
      if (TAB_LABELS[action.tab]) {
        effects.navigateTab = action.tab;
        receipts.push({
          id: makeReceiptId('nav', idx),
          kind: 'navigate',
          label: `Opened ${TAB_LABELS[action.tab]}`,
          openTab: action.tab,
        });
      }
      return;
    }

    if (action.type === 'open_modal') {
      if (MODAL_LABELS[action.target]) {
        effects.openModal = action.target;
        receipts.push({
          id: makeReceiptId('modal', idx),
          kind: 'modal',
          label: `Opened ${MODAL_LABELS[action.target]}`,
          openModal: action.target,
        });
      }
      return;
    }

    if (action.type === 'set_theme') {
      if (!undo.circadianChanged) {
        undo.circadianChanged = true;
        undo.prevCircadian = { ...current.circadian };
      }
      current = {
        ...current,
        circadian: {
          ...current.circadian,
          themePreference: action.theme === 'light' ? 'daylight' : 'dusk',
          autoCircadian: false,
          monkModeActive: false,
          shutdownDuskDate: null,
        },
      };
      mutated = true;
      receipts.push({
        id: makeReceiptId('theme', idx),
        kind: 'theme',
        label: action.theme === 'light' ? 'Switched to Light mode' : 'Switched to Dark mode',
      });
      return;
    }

    if (action.type === 'set_sleep_times') {
      const nextWake = action.wakeTime && TIME_HHMM_RE.test(action.wakeTime) ? action.wakeTime : undefined;
      const nextBed = action.bedTime && TIME_HHMM_RE.test(action.bedTime) ? action.bedTime : undefined;
      if (!nextWake && !nextBed) {
        skippedReasons.push('Use 24-hour HH:MM time (e.g. 07:00 or 22:30).');
        receipts.push({ id: makeReceiptId('sleep_skip', idx), kind: 'skipped', label: 'Invalid time format' });
        return;
      }
      if (!undo.circadianChanged) {
        undo.circadianChanged = true;
        undo.prevCircadian = { ...current.circadian };
      }
      current = {
        ...current,
        circadian: {
          ...current.circadian,
          ...(nextWake ? { wakeTime: nextWake } : {}),
          ...(nextBed ? { bedTime: nextBed } : {}),
        },
      };
      mutated = true;
      const detail = [nextWake ? `Wake ${nextWake}` : '', nextBed ? `Bed ${nextBed}` : ''].filter(Boolean).join(' · ');
      receipts.push({
        id: makeReceiptId('sleep', idx),
        kind: 'settings',
        label: 'Sleep times updated',
        detail,
        openTab: 'settings',
      });
      return;
    }

    if (action.type === 'save_tomorrow_step') {
      const cleanText = action.text.trim().slice(0, 500);
      if (!cleanText) return;
      const prevRhythms = current.dailyRhythms ?? {
        shipLogs: [],
        failureResumes: [],
        dailyRituals: {},
      };
      if (!undo.tomorrowChanged) {
        undo.tomorrowChanged = true;
        undo.prevRituals = { ...prevRhythms.dailyRituals };
      }
      const existing = prevRhythms.dailyRituals[todayKey] ?? {
        date: todayKey,
        morningCompleted: false,
        priorities: [],
        microSuckHabitId: null,
        availableHours: 4,
        phoneConsumeMinutes: 0,
        shutdownCompleted: false,
        tomorrowInbox: '',
      };
      current = {
        ...current,
        dailyRhythms: {
          ...prevRhythms,
          dailyRituals: {
            ...prevRhythms.dailyRituals,
            [todayKey]: {
              ...existing,
              tomorrowInbox: cleanText,
            },
          },
        },
      };
      mutated = true;
      receipts.push({
        id: makeReceiptId('tomorrow', idx),
        kind: 'roadmap',
        label: 'Tomorrow step saved',
        detail: cleanText.length > 72 ? `${cleanText.slice(0, 72)}…` : cleanText,
        openTab: 'roadmap',
      });
      return;
    }

    if (action.type === 'add_note') {
      const body = action.text.trim().slice(0, 2000);
      if (!body) return;
      if (!canAccess(role, 'voice_recording') && current.voiceNotes.length >= GUEST_MAX_WRITTEN_NOTES) {
        const msg = `Guest mode allows up to ${GUEST_MAX_WRITTEN_NOTES} written notes. Sign in for more.`;
        skippedReasons.push(msg);
        receipts.push({ id: makeReceiptId('note_cap', idx), kind: 'skipped', label: 'Note limit reached' });
        return;
      }
      const note: VoiceNoteMeta = {
        id: `ai_note_${Date.now().toString(36)}_${idx}`,
        createdAt: new Date().toISOString(),
        title: action.title.trim().slice(0, 60) || 'Letter to future me',
        transcript: body,
        durationSeconds: 0,
        hasAudio: false,
        mimeType: 'text/plain',
      };
      current = {
        ...current,
        voiceNotes: [note, ...current.voiceNotes].slice(0, 200),
      };
      addedNoteIds.push(note.id);
      effects.addedNotes = [...(effects.addedNotes ?? []), note];
      mutated = true;
      receipts.push({
        id: makeReceiptId('note', idx),
        kind: 'note',
        label: `Saved "${note.title}"`,
        openTab: 'voice',
      });
      return;
    }

    if (action.type === 'create_comeback_plan') {
      const trackId: ComebackTrackId = VALID_TRACK_IDS.has(action.trackId) ? action.trackId : 'custom_2027';
      const track = getComebackTrack(trackId);
      const created = createComebackRoadmap({
        trackId,
        title: action.title?.trim() || track.name,
        startDate: todayKey,
        bedtimeCutoff: action.bedtimeCutoff && TIME_HHMM_RE.test(action.bedtimeCutoff) ? action.bedtimeCutoff : '21:30',
        workingTier: typeof action.workingTier === 'number' ? action.workingTier : 1,
        woop: {
          wish: action.wish.trim() || `Stay consistent on ${track.name}`,
          outcome: action.outcome.trim() || 'Calm, proud, and steadily progressing',
          innerObstacle: action.innerObstacle.trim() || 'Checking my phone when tired or stuck',
          ifThenPlan: action.ifThenPlan.trim() || 'If I drift, then I park my phone and start a 2-minute step.',
        },
        capstoneTitle: action.capstoneTitle?.trim() || track.capstoneExample,
        capstoneMilestones: track.defaultMilestones,
      });
      if (!undo.comebackChanged) {
        undo.comebackChanged = true;
        undo.prevComeback = current.comebackRoadmap;
      }
      current = { ...current, comebackRoadmap: created };
      undo.nextComeback = created;
      mutated = true;
      receipts.push({
        id: makeReceiptId('cb_create', idx),
        kind: 'roadmap',
        label: `12-week plan ready: ${created.title}`,
        detail: created.woop.ifThenPlan,
        openTab: 'roadmap',
      });
      return;
    }

    if (action.type === 'toggle_comeback_anchor') {
      if (!current.comebackRoadmap) {
        skippedReasons.push('Build a 12-week plan first to check off daily anchors.');
        receipts.push({ id: makeReceiptId('anc_skip', idx), kind: 'skipped', label: 'No 12-week plan yet' });
        return;
      }
      if (!VALID_ANCHOR_IDS.has(action.anchorId)) return;
      const isDone = Boolean(current.comebackRoadmap.dailyAnchors[todayKey]?.[action.anchorId]);
      const targetDone = typeof action.done === 'boolean' ? action.done : !isDone;
      if (targetDone === isDone) {
        receipts.push({
          id: makeReceiptId('anc_noop', idx),
          kind: 'anchor',
          label: `${ANCHOR_LABELS[action.anchorId]} already ${isDone ? 'done' : 'open'}`,
          openTab: 'roadmap',
        });
        return;
      }
      if (!undo.comebackChanged) {
        undo.comebackChanged = true;
        undo.prevComeback = current.comebackRoadmap;
      }
      const nextRoadmap = toggleRoadmapAnchor(current.comebackRoadmap, todayKey, action.anchorId);
      current = { ...current, comebackRoadmap: nextRoadmap };
      undo.nextComeback = nextRoadmap;
      mutated = true;
      receipts.push({
        id: makeReceiptId('anc', idx),
        kind: 'anchor',
        label: `${targetDone ? 'Checked' : 'Unchecked'} ${ANCHOR_LABELS[action.anchorId]}`,
        openTab: 'roadmap',
      });
      return;
    }

    if (action.type === 'set_comeback_mode') {
      if (!current.comebackRoadmap) {
        skippedReasons.push('Build a 12-week plan first.');
        receipts.push({ id: makeReceiptId('mode_skip', idx), kind: 'skipped', label: 'No 12-week plan yet' });
        return;
      }
      if (!undo.comebackChanged) {
        undo.comebackChanged = true;
        undo.prevComeback = current.comebackRoadmap;
      }
      let nextRoadmap: ComebackRoadmapState = { ...current.comebackRoadmap };
      const changes: string[] = [];

      if (typeof action.chaosFloorActive === 'boolean') {
        nextRoadmap.chaosFloorActive = action.chaosFloorActive;
        changes.push(`Easy Day Floor ${action.chaosFloorActive ? 'On' : 'Off'}`);
      }
      if (typeof action.plannedRestToday === 'boolean') {
        const has = nextRoadmap.plannedRestDates.includes(todayKey);
        if (action.plannedRestToday && !has) {
          nextRoadmap.plannedRestDates = [...nextRoadmap.plannedRestDates, todayKey].sort();
        } else if (!action.plannedRestToday && has) {
          nextRoadmap.plannedRestDates = nextRoadmap.plannedRestDates.filter((d) => d !== todayKey);
        }
        changes.push(action.plannedRestToday ? 'Rest day marked' : 'Rest day removed');
      }
      if (action.bedtimeCutoff && TIME_HHMM_RE.test(action.bedtimeCutoff)) {
        nextRoadmap.bedtimeCutoff = action.bedtimeCutoff;
        changes.push(`Cutoff ${action.bedtimeCutoff}`);
      }
      if (typeof action.workingTier === 'number' && Number.isFinite(action.workingTier)) {
        nextRoadmap.workingTier = Math.max(0, Math.min(7, Math.round(action.workingTier)));
        changes.push(`Tier ${nextRoadmap.workingTier}`);
      }

      if (changes.length === 0) return;
      nextRoadmap = { ...nextRoadmap, updatedAt: new Date().toISOString() };
      current = { ...current, comebackRoadmap: nextRoadmap };
      undo.nextComeback = nextRoadmap;
      mutated = true;
      receipts.push({
        id: makeReceiptId('mode', idx),
        kind: 'roadmap',
        label: changes.join(' · '),
        openTab: 'roadmap',
      });
      return;
    }

    if (action.type === 'add_capstone_milestone') {
      if (!current.comebackRoadmap) {
        skippedReasons.push('Build a 12-week plan first to add milestones.');
        receipts.push({ id: makeReceiptId('ms_skip', idx), kind: 'skipped', label: 'No 12-week plan yet' });
        return;
      }
      const label = action.label.trim().slice(0, 120);
      if (!label) return;
      if (current.comebackRoadmap.capstoneMilestones.length >= 5) {
        skippedReasons.push('Capstone already has 5/5 milestones.');
        receipts.push({ id: makeReceiptId('ms_cap', idx), kind: 'skipped', label: 'Milestone limit 5/5' });
        return;
      }
      if (!undo.comebackChanged) {
        undo.comebackChanged = true;
        undo.prevComeback = current.comebackRoadmap;
      }
      const nextRoadmap: ComebackRoadmapState = {
        ...current.comebackRoadmap,
        capstoneMilestones: [
          ...current.comebackRoadmap.capstoneMilestones,
          { id: `ms_${Date.now().toString(36)}_${idx}`, label, done: false },
        ],
        updatedAt: new Date().toISOString(),
      };
      current = { ...current, comebackRoadmap: nextRoadmap };
      undo.nextComeback = nextRoadmap;
      mutated = true;
      receipts.push({
        id: makeReceiptId('ms', idx),
        kind: 'roadmap',
        label: `Added milestone: ${label}`,
        openTab: 'roadmap',
      });
      return;
    }

    if (action.type === 'mark_quit_clean') {
      const activePlan = getActiveQuitPlan(current.quitPlans);
      if (!activePlan) {
        skippedReasons.push('No active 90-day quit road yet. Open Neuron to pick one.');
        receipts.push({ id: makeReceiptId('clean_skip', idx), kind: 'skipped', label: 'No active quit road', openTab: 'sos' });
        return;
      }
      effects.markQuitClean = true;
      receipts.push({
        id: makeReceiptId('clean', idx),
        kind: 'clean',
        label: `Marked today clean (${quitPlanName(activePlan)})`,
        openTab: 'sos',
      });
      return;
    }

    if (action.type === 'generate_roadmap') {
      const res = applyHabitActions(current, [action], role);
      if (res.mutated) {
        current = res.nextState;
        mutated = true;
        habitUndo = res.undoSnapshot;
      }
      if (res.roadmapPreview) {
        roadmapPreview = res.roadmapPreview;
      }
      skippedReasons.push(...res.skippedReasons);
      if (res.roadmapPreview) {
        receipts.push({
          id: makeReceiptId('quit_road', idx),
          kind: 'roadmap',
          label: `Quit road created: ${res.roadmapPreview.title}`,
          openTab: 'sos',
        });
      }
    }
  });

  if (addedNoteIds.length > 0) {
    undo.addedNoteIds = addedNoteIds;
  }
  if (habitUndo) {
    undo.habitUndo = habitUndo;
  }

  const hasUndo = Boolean(
    undo.comebackChanged ||
      undo.circadianChanged ||
      undo.tomorrowChanged ||
      (undo.addedNoteIds && undo.addedNoteIds.length > 0) ||
      undo.habitUndo
  );

  return {
    nextState: current,
    mutated,
    receipts,
    effects,
    skippedReasons,
    roadmapPreview,
    undoSnapshot: hasUndo ? undo : null,
  };
}

/** Reverses only the state mutations performed by an AI action batch. */
export function restoreAppUndoSnapshot(state: UserState, snapshot: AppActionUndoSnapshot): UserState {
  let next = state;
  if (snapshot.habitUndo) {
    next = restoreHabitUndoSnapshot(next, snapshot.habitUndo);
  }
  if (snapshot.comebackChanged) {
    next = {
      ...next,
      comebackRoadmap: snapshot.prevComeback,
    };
  }
  if (snapshot.circadianChanged && snapshot.prevCircadian) {
    next = {
      ...next,
      circadian: { ...snapshot.prevCircadian },
    };
  }
  if (snapshot.tomorrowChanged && snapshot.prevRituals) {
    const rhythms = next.dailyRhythms ?? { shipLogs: [], failureResumes: [], dailyRituals: {} };
    next = {
      ...next,
      dailyRhythms: {
        ...rhythms,
        dailyRituals: { ...snapshot.prevRituals },
      },
    };
  }
  if (snapshot.addedNoteIds && snapshot.addedNoteIds.length > 0) {
    const removeSet = new Set(snapshot.addedNoteIds);
    next = {
      ...next,
      voiceNotes: next.voiceNotes.filter((n) => !removeSet.has(n.id)),
    };
  }
  return next;
}
