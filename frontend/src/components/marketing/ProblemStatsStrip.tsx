"use client";

export function ProblemStatsStrip() {
  const segments = 28;
  const filledSegments = Math.round(0.64 * segments);

  return (
    <section
      aria-label="The Cost of Unguarded AI"
      className="py-16 bg-transparent border-b border-border/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
        <div className="max-w-xl">
          <h2 className="font-headline text-2xl sm:text-3xl font-semibold tracking-tight text-on-surface">
            Why production LLM apps fail without a gateway
          </h2>
        </div>

        <div className="w-full grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border border-y border-border">
          {/* Metric 1: 60% HTTP 429 rate-limit failures */}
          <article className="py-8 md:px-8 md:first:pl-0 flex flex-col items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
                  <circle cx="60" cy="60" r="46" fill="none" stroke="#1E1E22" strokeWidth="12" />
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 46}
                    strokeDashoffset={2 * Math.PI * 46 * (1 - 0.6)}
                  />
                </svg>
              </div>
              <span className="font-mono text-3xl font-bold text-on-surface tabular-nums">
                60%
              </span>
            </div>

            <div className="space-y-1">
              <p className="font-body text-body-md text-on-surface">
                HTTP 429 rate-limit failures
              </p>
              <p className="font-body text-body-sm text-on-surface-muted">
                Upstream quota bursts drop traffic when requests lack atomic rate limiting and
                circuit-breaker failover.
              </p>
            </div>
          </article>

          {/* Metric 2: $47,200 unguarded agent loop */}
          <article className="py-8 md:px-8 flex flex-col items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 flex items-center justify-center shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
                  <circle cx="60" cy="60" r="46" fill="none" stroke="#1E1E22" strokeWidth="12" />
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    stroke="#EF4444"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 46}
                    strokeDashoffset={2 * Math.PI * 46 * (1 - 0.78)}
                  />
                </svg>
              </div>
              <span className="font-mono text-3xl font-bold text-error tabular-nums">
                $47,200
              </span>
            </div>

            <div className="space-y-1">
              <p className="font-body text-body-md text-on-surface">
                Burned by one unguarded agent loop
              </p>
              <p className="font-body text-body-sm text-on-surface-muted">
                Documented multi-agent retry incident left running for 11 days without loop
                detection.
              </p>
            </div>
          </article>

          {/* Metric 3: ~18% exact vs 60%+ semantic cache */}
          <article className="py-8 md:px-8 md:last:pr-0 flex flex-col items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full" aria-hidden="true">
                  {Array.from({ length: segments }).map((_, i) => {
                    const angle = (i / segments) * 360 - 90;
                    const rad = (angle * Math.PI) / 180;
                    const x1 = 60 + Math.cos(rad) * 41;
                    const y1 = 60 + Math.sin(rad) * 41;
                    const x2 = 60 + Math.cos(rad) * 51;
                    const y2 = 60 + Math.sin(rad) * 51;
                    const active = i < filledSegments;
                    return (
                      <line
                        key={i}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={active ? "#10B981" : "#27272A"}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                      />
                    );
                  })}
                </svg>
              </div>
              <span className="font-mono text-3xl font-bold text-success tabular-nums">
                60%+
              </span>
            </div>

            <div className="space-y-1">
              <p className="font-body text-body-md text-on-surface">
                Semantic cache hit rate vs ~18% exact-match
              </p>
              <p className="font-body text-body-sm text-on-surface-muted">
                Two-stage HNSW lookup with Stage-2 intent verification prevents false-positive hits.
              </p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
