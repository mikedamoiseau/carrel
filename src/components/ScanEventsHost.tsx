import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "./Toast";
import { startLibraryChangeListener } from "../lib/libraryChanges";
import { startScanListeners, subscribeScanCancelled } from "../lib/scanProgress";

/**
 * Mounted once at the app shell, so the scan's Tauri listeners (and the
 * `library-changed` one that a plugin's writes arrive on) outlive the
 * Library (which is hidden while a book is open). Shows the "scan cancelled"
 * toast wherever the user is: the toast layer is app-wide, it reports their
 * own cancel, and the scan's final event is delivered exactly once.
 */
export default function ScanEventsHost() {
  const { addToast } = useToast();
  const { t } = useTranslation();
  useEffect(() => {
    startScanListeners();
    startLibraryChangeListener();
    return subscribeScanCancelled((count) => {
      addToast(t("library.scanCancelled", { count }), "info");
    });
  }, [addToast, t]);
  return null;
}
