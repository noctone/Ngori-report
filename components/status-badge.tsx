import { Badge } from "@/components/ui/badge";
import { STATUS_BADGE_CLASSES, STATUS_LABELS, type CaseStatus } from "@/lib/cases/types";

export function StatusBadge({ status }: { status: string }) {
  const key = status as CaseStatus;
  const label = STATUS_LABELS[key] ?? status;
  const classes = STATUS_BADGE_CLASSES[key] ?? "";
  return (
    <span className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${classes}`}>
      {label}
    </span>
  );
}

export function CategoryBadge({ label }: { label: string }) {
  return <Badge variant="secondary">{label}</Badge>;
}
