import { Info } from "lucide-react";

/**
 * A small info icon that reveals a plain-English definition on hover/focus.
 * When `calc` is supplied, the bubble also shows a "How it's calculated" note
 * so operators can see the derivation, not just the meaning.
 */
export default function InfoTip({ text, calc }: { text: string; calc?: string }) {
  const label = calc ? `${text} How it's calculated: ${calc}` : text;
  return (
    <span className="info-tip" tabIndex={0} aria-label={label}>
      <Info size={12} />
      <span className="info-bubble" role="tooltip">
        {text}
        {calc && (
          <>
            <span className="info-calc-label">How it's calculated</span>
            <span className="info-calc">{calc}</span>
          </>
        )}
      </span>
    </span>
  );
}
