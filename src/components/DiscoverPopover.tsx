import {
  OVERLAY_EXIT_MS,
  POPOVER_CLASS,
  popoverAttrs,
  presenceAttrs,
  useHeldWhileClosed,
  usePresence,
} from "../hooks/usePresence";

export interface DiscoverPopoverInfo {
  title: string;
  author: string;
  summary: string;
  /** Bounding box of the card the popover hangs from. */
  rect: DOMRect;
}

const POPOVER_WIDTH = 272;

/**
 * The summary popover under a Discover card. `info` is the entry to show, or
 * `null` to close; the last non-null value is held so the card's text does not
 * change while the popover fades out.
 */
export default function DiscoverPopover({ info, onClose }: { info: DiscoverPopoverInfo | null; onClose: () => void }) {
  const open = info != null;
  const { mounted, state, onAnimationEnd } = usePresence(open, OVERLAY_EXIT_MS);
  const shown = useHeldWhileClosed(open, info);
  if (!mounted || !shown) return null;

  const { rect } = shown;
  let left = rect.left + rect.width / 2 - POPOVER_WIDTH / 2;
  left = Math.max(8, Math.min(left, window.innerWidth - POPOVER_WIDTH - 8));
  return (
    <>
      <div {...presenceAttrs(state)} className="fixed inset-0 z-50" onClick={onClose} />
      <div
        {...popoverAttrs(state)}
        onAnimationEnd={onAnimationEnd}
        className={`fixed z-50 w-[272px] p-3.5 bg-surface border border-warm-border rounded-xl shadow-xl ${POPOVER_CLASS}`}
        style={{ top: rect.bottom + 8, left }}
      >
        <p className="text-xs font-semibold text-ink mb-0.5 leading-snug">{shown.title}</p>
        {shown.author && <p className="text-[10px] text-ink-muted mb-2">{shown.author}</p>}
        <p className="text-[11px] text-ink-muted/80 leading-relaxed line-clamp-[8]">{shown.summary}</p>
      </div>
    </>
  );
}
