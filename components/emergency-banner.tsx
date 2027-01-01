import { AlertTriangle } from "lucide-react";

export function EmergencyBanner() {
  return (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-950 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-100">
      <div className="max-w-6xl mx-auto px-4 py-2 text-xs sm:text-sm flex items-start sm:items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5 sm:mt-0" />
        <p>
          <strong>Not an emergency service.</strong> If you are in immediate danger or a crime is in progress, call Kenya Police on{" "}
          <a href="tel:999" className="font-bold underline underline-offset-2">999</a> or{" "}
          <a href="tel:112" className="font-bold underline underline-offset-2">112</a>, or go to the nearest police station.
        </p>
      </div>
    </div>
  );
}
