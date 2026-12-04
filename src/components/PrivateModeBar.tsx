import { useTranslation } from "react-i18next";
import { usePrivateMode } from "../hooks/usePrivateMode";
import { Icon } from "./Icon";

/**
 * App-wide persistent indicator for "don't track this session" (private
 * mode). Mounted once at the very top of the app shell — above the nav and
 * outside the reader's own auto-hiding header — so the signal stays visible
 * everywhere, including while actively reading a book (when the reader
 * header, and its PrivateModeToggle, is hidden on scroll).
 *
 * Indicator only: the on/off switch lives in the header PrivateModeToggle
 * and its popover. This strip's job is purely to make the app *look*
 * different while tracking is paused (cf. a browser's incognito chrome),
 * using the cool indigo `--private` hue that sits deliberately outside
 * Carrel's warm palette.
 */
export default function PrivateModeBar() {
  const { t } = useTranslation();
  const { enabled } = usePrivateMode();

  if (!enabled) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="shrink-0 h-7 flex items-center justify-center gap-1.5 bg-private text-private-fg text-xs font-medium tracking-wide select-none animate-fade-in"
    >
      <Icon name="eye-off" size={14} />
      <span>{t("privateMode.stripLabel")}</span>
    </div>
  );
}
