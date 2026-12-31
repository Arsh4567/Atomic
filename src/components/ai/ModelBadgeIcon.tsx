import type { AiModelId } from '../../types';

interface ModelBadgeIconProps {
  model: AiModelId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

/** Minimal glowing status dot — keeps the Gemini/ChatGPT aesthetic clean and logo-free. */
export function ModelBadgeIcon({ model, size = 'sm', className = '' }: ModelBadgeIconProps) {
  const isComeback = model === 'comeback';
  const dim =
    size === 'xs' ? 'w-[7px] h-[7px]' : size === 'lg' ? 'w-3 h-3' : 'w-2 h-2';
  return (
    <span
      className={`ai-model-dot ${isComeback ? 'ai-model-dot-comeback' : 'ai-model-dot-flamingo'} ${dim} ${className}`}
      aria-hidden="true"
    />
  );
}
