import { memo, type ReactNode } from 'react';

interface SafeMarkdownProps {
  content: string;
  className?: string;
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = [];
  // Matches inline `code`, **bold**, or *italic*
  const re = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = re.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}_c_${idx++}`}
          className="px-1.5 py-0.5 rounded-md bg-[var(--elevated)] border border-[var(--border)] font-mono text-[0.86em] text-[var(--ink)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`${keyPrefix}_b_${idx++}`} className="font-semibold text-[var(--ink)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`${keyPrefix}_i_${idx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

type Block =
  | { type: 'code'; lang: string; text: string }
  | { type: 'heading'; level: number; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'p'; text: string };

function parseBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        buf.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      blocks.push({ type: 'code', lang, text: buf.join('\n') });
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2] });
      i++;
      continue;
    }

    if (/^[•\-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[•\-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[•\-*]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,3})\s+/.test(lines[i].trim()) &&
      !/^[•\-*]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim())
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    blocks.push({ type: 'p', text: pLines.join(' ') });
  }

  return blocks;
}

/** Safe, dependency-free markdown renderer for AI replies (pure React JSX, no innerHTML). */
export const SafeMarkdown = memo(function SafeMarkdown({ content, className = '' }: SafeMarkdownProps) {
  const blocks = parseBlocks(content);
  return (
    <div className={`space-y-2.5 text-[14.5px] leading-[1.65] text-[var(--ink)] ${className}`}>
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return (
            <pre
              key={bIdx}
              className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--inset-well)] px-3.5 py-3 text-[12.5px] font-mono leading-relaxed text-[var(--ink)]"
            >
              <code>{block.text}</code>
            </pre>
          );
        }
        if (block.type === 'heading') {
          const cls =
            block.level === 1
              ? 'text-[16px] font-semibold tracking-[-0.01em] text-[var(--ink)] pt-1'
              : 'text-[14.5px] font-semibold text-[var(--ink)] pt-0.5';
          return (
            <p key={bIdx} className={cls}>
              {renderInline(block.text, `h_${bIdx}`)}
            </p>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={bIdx} className="space-y-1.5 pl-4 list-disc marker:text-[var(--ink-muted)]">
              {block.items.map((item, i) => (
                <li key={i} className="pl-0.5">
                  {renderInline(item, `ul_${bIdx}_${i}`)}
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={bIdx} className="space-y-1.5 pl-5 list-decimal marker:text-[var(--ink-muted)] marker:font-medium">
              {block.items.map((item, i) => (
                <li key={i} className="pl-0.5">
                  {renderInline(item, `ol_${bIdx}_${i}`)}
                </li>
              ))}
            </ol>
          );
        }
        return <p key={bIdx}>{renderInline(block.text, `p_${bIdx}`)}</p>;
      })}
    </div>
  );
});
