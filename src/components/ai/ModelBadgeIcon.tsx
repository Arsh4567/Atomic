import { Feather, Sparkles } from 'lucide-react';
import type { AiModelId } from '../../types';

interface ModelBadgeIconProps {
  model: AiModelId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  xs: { box: 'w-5 h-5 rounded-md', icon: 'w-3 h-3' },
  sm: { box: 'w-7 h-7 rounded-lg', icon: 'w-3.5 h-3.5' },
  md: { box: 'w-9 h-9 rounded-xl', icon: 'w-4 h-4' },
  lg: { box: 'w-12 h-12 rounded-2xl', icon: 'w-6 h-6' },
};

export function ModelBadgeIcon({ model, size = 'sm', className = '' }: ModelBadgeIconProps) {
  const s = SIZE_MAP[size];
  const isComeback = model === 'comeback';
  return (
    <span
      className={`${s.box} ${isComeback ? 'ai-model-tile-comeback' : 'ai-model-tile-flamingo'} inline-flex items-center justify-center shrink-0 ${className}`}
      aria-hidden="true"
    >
      {isComeback ? (
        <Sparkles className={s.icon} strokeWidth={2.2} />
      ) : (
        <Feather className={s.icon} strokeWidth={2.2} />
      )}
    </span>
  );
}
