import { Info } from "lucide-react";

/** A small info icon that reveals a plain-English definition on hover/focus. */
export default function InfoTip({ text }: { text: string }) {
  return (
    <span className="info-tip" tabIndex={0} aria-label={text}>
      <Info size={12} />
      <span className="info-bubble" role="tooltip">
        {text}
      </span>
    </span>
  );
}
