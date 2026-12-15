import { Fragment, memo } from 'react';

function renderInlineBold(text, keyPrefix) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-${idx}`} className="font-semibold text-[#1C1917]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={`${keyPrefix}-${idx}`} className="italic text-[#1C1917]">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <Fragment key={`${keyPrefix}-${idx}`}>{part}</Fragment>;
  });
}

function parseBlockSegments(raw) {
  const lines = raw.split('\n');
  const segments = [];
  let current = null;

  const flush = () => {
    if (current) {
      segments.push(current);
      current = null;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flush();
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flush();
      segments.push({ type: 'heading', text: headingMatch[1] });
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (current?.type !== 'ul') {
        flush();
        current = { type: 'ul', items: [] };
      }
      current.items.push(bulletMatch[1]);
      continue;
    }

    const orderedMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (orderedMatch) {
      if (current?.type !== 'ol') {
        flush();
        current = { type: 'ol', items: [] };
      }
      current.items.push(orderedMatch[1]);
      continue;
    }

    if (current?.type !== 'p') {
      flush();
      current = { type: 'p', lines: [] };
    }
    current.lines.push(trimmed);
  }

  flush();
  return segments;
}

export const FormattedMessage = memo(function FormattedMessage({ text, isUser = false }) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  if (isUser) {
    return (
      <div className="text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
        {raw}
      </div>
    );
  }

  const segments = parseBlockSegments(raw);
  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-[#292524] break-words [overflow-wrap:anywhere]">
      {segments.map((seg, sIdx) => {
        if (seg.type === 'heading') {
          return (
            <h4 key={sIdx} className="font-display text-lg font-semibold text-[#1C1917] pt-0.5">
              {renderInlineBold(seg.text, `h-${sIdx}`)}
            </h4>
          );
        }

        if (seg.type === 'ul') {
          return (
            <ul key={sIdx} className="list-disc pl-5 space-y-1.5">
              {seg.items.map((item, iIdx) => (
                <li key={iIdx}>{renderInlineBold(item, `ul-${sIdx}-${iIdx}`)}</li>
              ))}
            </ul>
          );
        }

        if (seg.type === 'ol') {
          return (
            <ol key={sIdx} className="list-decimal pl-5 space-y-1.5">
              {seg.items.map((item, iIdx) => (
                <li key={iIdx}>{renderInlineBold(item, `ol-${sIdx}-${iIdx}`)}</li>
              ))}
            </ol>
          );
        }

        return (
          <p key={sIdx} className="whitespace-pre-line">
            {renderInlineBold(seg.lines.join('\n'), `p-${sIdx}`)}
          </p>
        );
      })}
    </div>
  );
});
