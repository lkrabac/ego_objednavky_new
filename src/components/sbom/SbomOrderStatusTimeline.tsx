import { Check } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { SBOM_ORDER_STATUS_LABELS } from "@/lib/sbom-constants";
import type { SbomOrderStatus, SbomOrderStatusHistory } from "@/types/sbom";

const TIMELINE_STATUSES: SbomOrderStatus[] = [
  "sbom_prijate",
  "sbom_potvrdene",
  "sbom_vybavovane",
  "sbom_pripravene",
  "sbom_odoslane",
];

interface SbomOrderStatusTimelineProps {
  currentStatus: SbomOrderStatus;
  history: SbomOrderStatusHistory[];
}

export function SbomOrderStatusTimeline({ currentStatus, history }: SbomOrderStatusTimelineProps) {
  const isMobile = useIsMobile();
  const currentIndex = TIMELINE_STATUSES.indexOf(currentStatus);

  const statusDates: Partial<Record<SbomOrderStatus, string>> = {};
  for (const entry of history) {
    if (!statusDates[entry.new_status]) {
      statusDates[entry.new_status] = new Date(entry.changed_at).toLocaleDateString("sk-SK", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    }
  }

  if (currentIndex < 0) return null;

  return (
    <div className={`flex ${isMobile ? "flex-col gap-0" : "items-start gap-0"} w-full`}>
      {TIMELINE_STATUSES.map((status, index) => {
        const isCompleted = index < currentIndex;
        const isCurrent = index === currentIndex;
        const date = statusDates[status];

        return (
          <div
            key={status}
            className={`flex ${isMobile ? "flex-row items-start" : "flex-col items-center"} ${
              isMobile ? "" : "flex-1"
            } relative`}
          >
            {isMobile ? (
              <div className="flex flex-col items-center mr-3">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border-2 transition-colors ${
                    isCompleted
                      ? "bg-success border-success text-success-foreground"
                      : isCurrent
                      ? "bg-primary border-primary text-primary-foreground"
                      : "bg-muted border-muted-foreground/30 text-muted-foreground"
                  }`}
                >
                  {isCompleted ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <span className="text-xs font-bold">{index + 1}</span>
                  )}
                </div>
                {index < TIMELINE_STATUSES.length - 1 && (
                  <div
                    className={`w-0.5 h-8 ${isCompleted ? "bg-success" : "bg-muted-foreground/20"}`}
                  />
                )}
              </div>
            ) : (
              <div className="flex items-center w-full">
                {index > 0 ? (
                  <div
                    className={`h-0.5 flex-1 ${
                      index <= currentIndex ? "bg-success" : "bg-muted-foreground/20"
                    }`}
                  />
                ) : (
                  <div className="flex-1" />
                )}
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border-2 transition-colors ${
                    isCompleted
                      ? "bg-success border-success text-success-foreground"
                      : isCurrent
                      ? "bg-primary border-primary text-primary-foreground ring-4 ring-primary/20"
                      : "bg-muted border-muted-foreground/30 text-muted-foreground"
                  }`}
                >
                  {isCompleted ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <span className="text-xs font-bold">{index + 1}</span>
                  )}
                </div>
                {index < TIMELINE_STATUSES.length - 1 ? (
                  <div
                    className={`h-0.5 flex-1 ${
                      index < currentIndex ? "bg-success" : "bg-muted-foreground/20"
                    }`}
                  />
                ) : (
                  <div className="flex-1" />
                )}
              </div>
            )}

            <div className={`${isMobile ? "pb-6 pt-0.5" : "mt-2 text-center"}`}>
              <p
                className={`text-xs font-medium leading-tight ${
                  isCurrent
                    ? "text-primary"
                    : isCompleted
                    ? "text-success"
                    : "text-muted-foreground"
                }`}
              >
                {SBOM_ORDER_STATUS_LABELS[status]}
              </p>
              {date && <p className="text-[10px] text-muted-foreground mt-0.5">{date}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SbomOrderStatusDots({ status }: { status: SbomOrderStatus }) {
  const currentIndex = TIMELINE_STATUSES.indexOf(status);
  if (currentIndex < 0) return null;

  return (
    <div className="flex items-center gap-1">
      {TIMELINE_STATUSES.map((s, index) => (
        <div
          key={s}
          className={`w-2 h-2 rounded-full ${
            index < currentIndex
              ? "bg-success"
              : index === currentIndex
              ? "bg-primary"
              : "bg-muted-foreground/25"
          }`}
          title={SBOM_ORDER_STATUS_LABELS[s]}
        />
      ))}
    </div>
  );
}
