import { Fragment, memo } from 'react';

function renderInlineBold(text, keyPrefix) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-${idx}`} className="font-semibold text-[#1C1917]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={`${keyPrefix}-${idx}`}>{part}</Fragment>;
  });
}

export const FormattedMessage = memo(function FormattedMessage({ text, isUser = false }) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  if (isUser) {
    return <div className="text-sm leading-relaxed whitespace-pre-wrap">{raw}</div>;
  }

  const blocks = raw.split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-[#292524]">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n').map((l) => l.trimEnd());
        const isBulletList = lines.every((l) => /^[-*•]\s+/.test(l.trim()));
        const isNumberedList = lines.every((l) => /^\d+[.)]\s+/.test(l.trim()));

        if (isBulletList) {
          return (
            <ul key={bIdx} className="list-disc pl-5 space-y-1.5">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInlineBold(line.trim().replace(/^[-*•]\s+/, ''), `b-${bIdx}-${lIdx}`)}</li>
              ))}
            </ul>
          );
        }

        if (isNumberedList) {
          return (
            <ol key={bIdx} className="list-decimal pl-5 space-y-1.5">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInlineBold(line.trim().replace(/^\d+[.)]\s+/, ''), `n-${bIdx}-${lIdx}`)}</li>
              ))}
            </ol>
          );
        }

        return (
          <p key={bIdx} className="whitespace-pre-line">
            {renderInlineBold(block, `p-${bIdx}`)}
          </p>
        );
      })}
    </div>
  );
});
