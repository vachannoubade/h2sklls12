import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type BadgeTone = "neutral" | "accent" | "warning" | "error";

const toneStyles: Record<BadgeTone, string> = {
  neutral: "border-[#E5E7EB] bg-[#F8F9FB] text-[#525252]",
  accent: "border-[#C6DFCA] bg-[#EAF2EB] text-[#166534]",
  warning: "border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]",
  error: "border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]",
};

export function StatusBadge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium leading-4",
        toneStyles[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
