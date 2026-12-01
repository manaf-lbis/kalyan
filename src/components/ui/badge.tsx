import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "outline";
}

export function Badge({
  className,
  variant = "default",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium tracking-tight transition-colors",
        variant === "outline" &&
          "border border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)]",
        className
      )}
      {...props}
    />
  );
}
