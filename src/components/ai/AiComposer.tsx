import { memo, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Activity, ArrowUp, Moon, SunMedium, Timer, Waves } from 'lucide-react';
import { AI_MODEL_ORDER, AI_MODELS_META, formatResetCountdown } from '../../data/aiModels';
import { SLASH_COMMANDS } from '../../services/aiCommandRouter';
import type { AiModelId, AiQuotaSnapshot } from '../../types';
import { ModelBadgeIcon } from './ModelBadgeIcon';

interface AiComposerProps {
  input: string;
  selectedModel: AiModelId;
  loading: boolean;
  isGuest: boolean;
  isLight: boolean;
  quota: AiQuotaSnapshot | null;
  onInputChange: (val: string) => void;
  onSwitchModel: (model: AiModelId) => void;
  onSubmit: (text: string) => void;
}

export const AiComposer = memo(function AiComposer({
  input,
  selectedModel,
  loading,
  isGuest,
  isLight,
  quota,
  onInputChange,
  onSwitchModel,
  onSubmit,
}: AiComposerProps) {
  const composerId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [slashIdx, setSlashIdx] = useState(0);

  const slashMatches = useMemo(() => {
    if (!input.startsWith('/') || input.includes(' ')) return [];
    const q = input.toLowerCase();
    return SLASH_COMMANDS.filter((c) => c.command.startsWith(q));
  }, [input]);

  const applySlash = (template: string) => {
    onInputChange(template);
    setSlashIdx(0);
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus({ preventScroll: true });
    });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashMatches.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIdx((i) => (i + 1) % slashMatches.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIdx((i) => (i - 1 + slashMatches.length) % slashMatches.length);
        return;
      }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey && input.trim() !== slashMatches[slashIdx]?.command)) {
        e.preventDefault();
        applySlash(slashMatches[slashIdx].template);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const nativeEvent = e.nativeEvent as globalThis.KeyboardEvent & { keyCode?: number };
      if (nativeEvent.isComposing || nativeEvent.keyCode === 229) return;
      formRef.current?.requestSubmit();
    }
  };

  const quickActions = [
    { label: 'Focus 25m', icon: Timer, cmd: '/focus 25m' },
    { label: 'Urge wave', icon: Waves, cmd: '/wave' },
    { label: 'Status', icon: Activity, cmd: '/status' },
    {
      label: isLight ? 'Dark' : 'Light',
      icon: isLight ? Moon : SunMedium,
      cmd: isLight ? '/dark' : '/light',
    },
  ];

  return (
    <div className="relative z-10 px-3 sm:px-6 pb-3 pt-1.5 shrink-0">
      <div className="mx-auto w-full max-w-3xl space-y-2">
        {/* Slash Command Autocomplete */}
        {slashMatches.length > 0 && (
          <div
            role="listbox"
            aria-label="Commands"
            className="ai-popover-in rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-solid)] shadow-[var(--shadow-modal)] p-1.5 max-h-56 overflow-y-auto"
          >
            {slashMatches.map((item, i) => {
              const active = i === slashIdx;
              return (
                <button
                  key={item.command}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setSlashIdx(i)}
                  onClick={() => applySlash(item.template)}
                  className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left text-[13px] transition-ui cursor-pointer ${
                    active
                      ? 'bg-[var(--ai-accent-soft)] text-[var(--ink)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--elevated)]'
                  }`}
                >
                  <span className="font-mono font-semibold text-[var(--ink)]">{item.command}</span>
                  <span className="text-[12px] text-[var(--ink-muted)] truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* 1-Tap Instant Actions Bar (0 tokens) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {quickActions.map(({ label, icon: Icon, cmd }) => (
            <button
              key={cmd}
              type="button"
              disabled={loading}
              onClick={() => onSubmit(cmd)}
              className="min-h-[30px] px-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--elevated)] text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-ui disabled:opacity-45"
            >
              <Icon className="w-3 h-3 text-[var(--ai-accent)]" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <form
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(input);
          }}
          className="ai-composer-box rounded-[22px] px-4 pt-3 pb-2.5 space-y-2"
        >
          <label htmlFor={composerId} className="sr-only">
            Message {AI_MODELS_META[selectedModel].label}
          </label>
          <textarea
            ref={textareaRef}
            id={composerId}
            rows={1}
            value={input}
            onChange={(e) => {
              setSlashIdx(0);
              onInputChange(e.target.value);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              selectedModel === 'comeback'
                ? 'Give an instruction or type / for commands…'
                : 'Ask or type / for instant actions…'
            }
            className="ai-composer-textarea"
          />

          <div className="flex items-center justify-between gap-2">
            <div
              className="inline-flex items-center p-0.5 rounded-full bg-[var(--inset-well)] border border-[var(--border)]"
              role="group"
              aria-label="Choose model"
            >
              {AI_MODEL_ORDER.map((id) => {
                const active = selectedModel === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSwitchModel(id)}
                    className={`min-h-[30px] px-3 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 transition-ui cursor-pointer ${
                      active
                        ? 'bg-[var(--surface-solid)] text-[var(--ink)] shadow-sm border border-[var(--border)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)] border border-transparent'
                    }`}
                  >
                    <ModelBadgeIcon model={id} size="xs" />
                    <span>{AI_MODELS_META[id].label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label={`Send to ${AI_MODELS_META[selectedModel].label}`}
              className="w-9 h-9 rounded-full bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-bg-hover)] text-[var(--btn-primary-fg)] flex items-center justify-center shrink-0 transition-ui cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed active:scale-95"
            >
              <ArrowUp className="w-4 h-4" strokeWidth={2.4} />
            </button>
          </div>
        </form>

        {!isGuest && quota && (
          <p className="text-center text-[11px] text-[var(--ink-muted)] num">
            Resets in {formatResetCountdown(quota.resetAt)}
          </p>
        )}
      </div>
    </div>
  );
});
