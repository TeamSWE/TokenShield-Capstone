"use client";

interface SimulatedBadgeProps {
  label?: string;
  className?: string;
}

export function SimulatedBadge({
  label = "Sample data — connect backend",
  className = "",
}: SimulatedBadgeProps) {
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-surface-elevated border border-border font-mono text-mono-sm text-on-surface-muted whitespace-nowrap ${className}`}
      title="Sample preview values shown until live backend telemetry is available"
    >
      <span className="w-1.5 h-1.5 rounded-full bg-warning shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
