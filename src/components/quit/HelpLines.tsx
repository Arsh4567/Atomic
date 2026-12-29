import { ExternalLink, Phone } from 'lucide-react';
import { HELP_LINES } from '../../data/quitTargets';

/** Real people to talk to. Shown on the roadmap and on the landing page. */
export function HelpLines({ onSky = false }: { onSky?: boolean }) {
  return (
    <ul className={onSky ? 'grid sm:grid-cols-2 gap-x-8 gap-y-1' : 'divide-y divide-[var(--border-subtle)]'}>
      {HELP_LINES.map((line) => {
        const web = line.href.startsWith('http');
        const Icon = web ? ExternalLink : Phone;
        return (
          <li key={line.name}>
            <a
              href={line.href}
              {...(web ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              className="min-h-[60px] py-2.5 flex items-center gap-4 group"
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold group-hover:underline underline-offset-4">{line.name}</span>
                <span className="block text-[13px] opacity-85">
                  {line.place}. {line.detail}.
                </span>
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
