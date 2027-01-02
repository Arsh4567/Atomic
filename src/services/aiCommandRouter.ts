import type {
  AiAppAction,
  AiComebackAnchorId,
  AiNavTarget,
  FocusSoundPreset,
  UserState,
} from '../types';
import { buildLocalStatusSummary } from './aiAppActions';

export interface LocalCommandResult {
  reply: string;
  actions: AiAppAction[];
  /** If true, close the AI drawer automatically after running (e.g., navigation or Urge Wave). */
  closeDrawer?: boolean;
}

export interface SlashCommandDef {
  command: string;
  label: string;
  template: string;
}

export const SLASH_COMMANDS: readonly SlashCommandDef[] = [
  { command: '/focus', label: 'Start focus timer', template: '/focus 25m ' },
  { command: '/wave', label: 'Open 3-min urge wave', template: '/wave' },
  { command: '/pause', label: 'Pause focus timer', template: '/pause' },
  { command: '/dark', label: 'Dark mode', template: '/dark' },
  { command: '/light', label: 'Light mode', template: '/light' },
  { command: '/easy', label: 'Easy Day Floor on', template: '/easy on' },
  { command: '/rest', label: 'Mark rest day', template: '/rest' },
  { command: '/clean', label: 'Mark quit day clean', template: '/clean' },
  { command: '/tomorrow', label: "Set tomorrow's step", template: '/tomorrow ' },
  { command: '/milestone', label: 'Add milestone', template: '/milestone ' },
  { command: '/note', label: 'Save future-self note', template: '/note ' },
  { command: '/status', label: 'Live progress summary', template: '/status' },
] as const;

function parseSound(raw: string): FocusSoundPreset | undefined {
  const s = raw.toLowerCase();
  if (/\b(brown)\b/.test(s)) return 'brown';
  if (/\b(pink|rain)\b/.test(s)) return 'pink';
  if (/\b(beta|pulse)\b/.test(s)) return 'beta_pulse';
  if (/\b(gamma|40\s*hz)\b/.test(s)) return 'gamma_40hz';
  if (/\b(silent|quiet|no sound|mute|none)\b/.test(s)) return 'none';
  return undefined;
}

function parseMinutes(raw: string): number | null {
  const hrMatch = raw.match(/\b(\d{1,2})\s*(?:h|hr|hrs|hour|hours)\b/i);
  const minMatch = raw.match(/\b(\d{1,3})\s*(?:m|min|mins|minute|minutes)\b/i);
  if (hrMatch || minMatch) {
    const total = (hrMatch ? Number(hrMatch[1]) * 60 : 0) + (minMatch ? Number(minMatch[1]) : 0);
    if (Number.isFinite(total) && total >= 1 && total <= 240) return Math.round(total);
  }
  const bareNum = raw.match(/\b(\d{1,3})\b/);
  if (bareNum) {
    const n = Number(bareNum[1]);
    if (Number.isFinite(n) && n >= 1 && n <= 240) return n;
  }
  return null;
}

function extractFocusTask(raw: string): string | undefined {
  const cleaned = raw
    .replace(/^\/focus\s*/i, '')
    .replace(/\b(?:start|set|begin|launch|open|run|do|a|an|my|the|please|now)\b/gi, ' ')
    .replace(/\b(?:focus|timer|sprint|session|block|deep work|pomodoro)\b/gi, ' ')
    .replace(/\b\d{1,3}\s*(?:h|hr|hrs|hour|hours|m|min|mins|minute|minutes)\b/gi, ' ')
    .replace(/\b(?:with|using|and|play)?\s*(?:brown noise|pink noise|rain|beta pulse|gamma|40\s*hz|silent|quiet|no sound|mute)\b/gi, ' ')
    .replace(/\b(?:for|on|about|to)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length < 2) return undefined;
  return cleaned.slice(0, 80);
}

function normalizeTimeHHMM(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : 0;
  const ampm = m[3]?.toLowerCase();
  if (minute < 0 || minute > 59) return null;
  if (ampm === 'pm' && hour < 12) hour += 12;
  if (ampm === 'am' && hour === 12) hour = 0;
  if (hour < 0 || hour > 23) return null;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function matchAnchor(raw: string): AiComebackAnchorId | null {
  const s = raw.toLowerCase();
  if (/morning|primer|reset/.test(s)) return 'morning_primer';
  if (/deep|focus block|output/.test(s)) return 'deep_output';
  if (/evening|wind[\s-]?down|shutdown|night/.test(s)) return 'circadian_shutdown';
  if (/sunday|weekly|check[\s-]?in|calibration/.test(s)) return 'weekly_calibration';
  return null;
}

const TAB_PATTERNS: Array<{ re: RegExp; tab: AiNavTarget; label: string }> = [
  { re: /\b(?:focus(?:\s+timer|\s+chamber)?)\b/i, tab: 'focus', label: 'Focus' },
  { re: /\b(?:neuron|quit\s+road|sos)\b/i, tab: 'sos', label: 'Neuron' },
  { re: /\b(?:manifestation|voice|letters?)\b/i, tab: 'voice', label: 'Manifestation' },
  { re: /\b(?:profile|friends)\b/i, tab: 'profile', label: 'Profile' },
  { re: /\b(?:settings?|preferences)\b/i, tab: 'settings', label: 'Settings' },
  { re: /\b(?:roadmap|home|today|plan)\b/i, tab: 'roadmap', label: 'Roadmap' },
];

/**
 * Zero-token deterministic router for direct app instructions and slash commands.
 * Returns null for open-ended coaching or multi-step prompts that should go to Gemini.
 */
export function tryResolveLocalCommand(
  rawInput: string,
  state: UserState,
  todayDeepMinutes = 0
): LocalCommandResult | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase().replace(/[?!.]+$/g, '').trim();

  // If user is asking a multi-clause planning request, let Comeback handle the full intent
  const isComplex =
    /\b(?:and also|build me a|generate a|create a (?:full |90[\s-]?day |12[\s-]?week )?(?:plan|roadmap)|why do i|how can i|help me design|audit)\b/i.test(
      trimmed
    );
  if (isComplex && !trimmed.startsWith('/')) return null;

  // 1) Status / progress / Elo / streak (0 tokens!)
  if (
    lower === '/status' ||
    /^(?:check|show|what(?:'s| is))?\s*(?:my\s+)?(?:status|stats|progress|elo|rating|streak|xp|summary)(?:\s*(?:&|and)\s*(?:streak|elo|rating|xp|stats|progress))?$/i.test(
      lower
    )
  ) {
    return {
      reply: buildLocalStatusSummary({ state, todayDeepMinutes }),
      actions: [{ type: 'view' }],
    };
  }

  // 2) Urge / Breathing wave
  if (
    lower === '/wave' ||
    /^(?:i (?:have|feel|got) (?:an? )?(?:urge|craving)|open (?:the )?(?:urge )?wave|urge wave|calm me down|start breathing|need help now)$/i.test(
      lower
    )
  ) {
    return {
      reply: 'Opening the 3-minute Urge Wave. Breathe in 4s, out 6s.',
      actions: [{ type: 'open_modal', target: 'urge_wave' }],
      closeDrawer: true,
    };
  }

  if (/^(?:open (?:the )?(?:urge )?pause|open interceptor|pause gate)$/i.test(lower)) {
    return {
      reply: 'Opening Urge Pause.',
      actions: [{ type: 'open_modal', target: 'urge_interceptor' }],
      closeDrawer: true,
    };
  }

  // 3) Theme switching
  if (
    lower === '/dark' ||
    /^(?:switch to|turn on|use|enable|go)?\s*dark\s*(?:mode|theme)$/i.test(lower)
  ) {
    return {
      reply: 'Switched to Dark mode.',
      actions: [{ type: 'set_theme', theme: 'dark' }],
    };
  }
  if (
    lower === '/light' ||
    /^(?:switch to|turn on|use|enable|go)?\s*light\s*(?:mode|theme)$/i.test(lower)
  ) {
    return {
      reply: 'Switched to Light mode.',
      actions: [{ type: 'set_theme', theme: 'light' }],
    };
  }

  // 4) Focus timer controls
  if (lower === '/pause' || /^(?:pause|stop)\s+(?:the\s+)?(?:focus\s+)?timer$/i.test(lower)) {
    return {
      reply: 'Focus timer paused.',
      actions: [{ type: 'control_focus', command: 'pause' }],
    };
  }
  if (/^(?:resume|continue)\s+(?:the\s+)?(?:focus\s+)?timer$/i.test(lower)) {
    return {
      reply: 'Focus timer resumed.',
      actions: [{ type: 'control_focus', command: 'resume' }],
    };
  }
  if (/^(?:reset|clear)\s+(?:the\s+)?(?:focus\s+)?timer$/i.test(lower)) {
    return {
      reply: 'Focus timer reset.',
      actions: [{ type: 'control_focus', command: 'reset' }],
    };
  }

  // Start focus timer (e.g. "/focus 25m physics" or "start a 45 min focus timer on coding with brown noise")
  if (
    /^\/focus\b/i.test(trimmed) ||
    /^(?:start|set|begin|launch|run)\s+(?:a\s+)?(?:(?:\d{1,3}\s*(?:h|hr|hrs|hour|hours|m|min|mins|minute|minutes))\s+){0,2}(?:deep\s+)?(?:focus|timer|sprint|pomodoro|block)\b/i.test(
      trimmed
    ) ||
    /^focus\s+(?:for\s+)?\d{1,3}\s*(?:m|min|mins|minute|minutes|h|hr|hour|hours)\b/i.test(trimmed)
  ) {
    const minutes = parseMinutes(trimmed) ?? 25;
    const soundPreset = parseSound(trimmed);
    const taskName = extractFocusTask(trimmed);
    const taskPart = taskName ? ` for **${taskName}**` : '';
    return {
      reply: `Started a **${minutes}-minute** focus block${taskPart}.`,
      actions: [
        {
          type: 'start_focus',
          minutes,
          ...(taskName ? { taskName } : {}),
          ...(soundPreset ? { soundPreset } : {}),
          autoStart: true,
        },
      ],
    };
  }

  // 5) Quit roadmap clean check-in (local only, private!)
  if (
    lower === '/clean' ||
    /^(?:mark|log|set)\s+(?:today|my day)\s+(?:as\s+)?clean$/i.test(lower)
  ) {
    return {
      reply: 'Checking in today as clean.',
      actions: [{ type: 'mark_quit_clean' }],
    };
  }

  // 6) Easy Day Floor / Rest Day
  if (/^\/easy\b/i.test(trimmed) || /\beasy\s+day(?:\s+floor)?\b/i.test(lower)) {
    const turnOff = /\b(off|disable|false|stop)\b/i.test(lower);
    const on = !turnOff;
    return {
      reply: `Easy Day Floor turned **${on ? 'on' : 'off'}**.`,
      actions: [{ type: 'set_comeback_mode', chaosFloorActive: on }],
    };
  }

  if (
    lower === '/rest' ||
    /^(?:mark|set|take|enable)\s+(?:today\s+(?:as\s+)?(?:a\s+)?)?rest\s+day$/i.test(lower)
  ) {
    return {
      reply: 'Marked today as a planned rest day.',
      actions: [{ type: 'set_comeback_mode', plannedRestToday: true }],
    };
  }
  if (/^(?:unmark|remove|cancel)\s+(?:today(?:'s)?\s+)?rest\s+day$/i.test(lower)) {
    return {
      reply: 'Removed planned rest day for today.',
      actions: [{ type: 'set_comeback_mode', plannedRestToday: false }],
    };
  }

  // 7) Tomorrow's first 2-minute step
  const tomorrowMatch = trimmed.match(
    /^(?:\/tomorrow|tomorrow(?:'s)?\s+(?:first\s+)?step(?:\s+is|\s*:|\s+to)?)\s+(.+)$/i
  );
  if (tomorrowMatch && tomorrowMatch[1].trim().length >= 2) {
    const text = tomorrowMatch[1].trim().slice(0, 500);
    return {
      reply: `Saved tomorrow's first step: **${text}**`,
      actions: [{ type: 'save_tomorrow_step', text }],
    };
  }

  // 8) Add 12-week capstone milestone
  const milestoneMatch = trimmed.match(
    /^(?:\/milestone|add\s+(?:a\s+)?milestone(?:\s*:|\s+to)?)\s+(.+)$/i
  );
  if (milestoneMatch && milestoneMatch[1].trim().length >= 2) {
    const label = milestoneMatch[1].trim().slice(0, 120);
    return {
      reply: `Added milestone: **${label}**`,
      actions: [{ type: 'add_capstone_milestone', label }],
    };
  }

  // 9) Save Manifestation note / letter
  const noteMatch = trimmed.match(/^(?:\/note|save\s+(?:a\s+)?note(?:\s*:|\s+to)?)\s+(.+)$/is);
  if (noteMatch && noteMatch[1].trim().length >= 2) {
    const payload = noteMatch[1].trim();
    const pipeIdx = payload.indexOf('|');
    const title = pipeIdx > 0 ? payload.slice(0, pipeIdx).trim() : 'Note to future me';
    const text = pipeIdx > 0 ? payload.slice(pipeIdx + 1).trim() : payload;
    if (text.length >= 2) {
      return {
        reply: `Saved **"${title}"** in Manifestation.`,
        actions: [{ type: 'add_note', title, text }],
      };
    }
  }

  // 10) Check off / uncheck today's Comeback anchor
  const anchorMatch = lower.match(/^(check(?:\s+off)?|complete|done|uncheck)\s+(.+)$/i);
  if (anchorMatch) {
    const anchorId = matchAnchor(anchorMatch[2]);
    if (anchorId) {
      const done = anchorMatch[1] !== 'uncheck';
      return {
        reply: `Updated daily anchor.`,
        actions: [{ type: 'toggle_comeback_anchor', anchorId, done }],
      };
    }
  }

  // 11) Sleep times (wake / bed)
  const wakeMatch = lower.match(/^(?:set\s+)?wake(?:-up)?\s+time(?:\s+to|\s*:)?\s*(.+)$/i);
  if (wakeMatch) {
    const hhmm = normalizeTimeHHMM(wakeMatch[1]);
    if (hhmm) {
      return {
        reply: `Wake time set to **${hhmm}**.`,
        actions: [{ type: 'set_sleep_times', wakeTime: hhmm }],
      };
    }
  }
  const bedMatch = lower.match(/^(?:set\s+)?bed\s*time(?:\s+to|\s*:)?\s*(.+)$/i);
  if (bedMatch) {
    const hhmm = normalizeTimeHHMM(bedMatch[1]);
    if (hhmm) {
      return {
        reply: `Bedtime set to **${hhmm}**.`,
        actions: [{ type: 'set_sleep_times', bedTime: hhmm }],
      };
    }
  }

  // 12) Direct Elo ledger / Install guide modal
  if (/^(?:show|open)\s+(?:my\s+)?elo(?:\s+ledger|\s+history)?$/i.test(lower)) {
    return {
      reply: 'Opening your Elo ledger.',
      actions: [{ type: 'open_modal', target: 'elo_ledger' }],
      closeDrawer: true,
    };
  }
  if (/^(?:install(?:\s+app)?|how to install)$/i.test(lower)) {
    return {
      reply: 'Opening install instructions.',
      actions: [{ type: 'open_modal', target: 'install_guide' }],
      closeDrawer: true,
    };
  }

  // 13) Navigation
  const navMatch = lower.match(/^(?:open|go to|show|take me to)\s+(?:the\s+)?(.+)$/i);
  if (navMatch) {
    const dest = navMatch[1].trim();
    for (const entry of TAB_PATTERNS) {
      if (entry.re.test(dest)) {
        return {
          reply: `Opened **${entry.label}**.`,
          actions: [{ type: 'navigate', tab: entry.tab }],
          closeDrawer: true,
        };
      }
    }
  }

  return null;
}
