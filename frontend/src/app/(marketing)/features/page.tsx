"use client";

import Link from "next/link";
import { BentoFeatures } from "@/components/marketing/BentoFeatures";

const AUDIENCES = [
  {
    title: "AI Startups",
    description:
      "Cut GPT, Claude, and Gemini token spend by 60%+ on repetitive customer queries while keeping OpenAI SDK compatibility.",
    tag: "FinOps & Caching",
  },
  {
    title: "Fintech Engineering Teams",
    description:
      "Scrub emails, secret keys, and sensitive PII before upstream egress with OWASP LLM01/LLM06 guardrails and circuit breakers.",
    tag: "Security & Failover",
  },
  {
    title: "University & Capstone Labs",
    description:
      "Run reproducible 200-thread concurrency tests and 1,000-prompt benchmarks locally on a 100% free open-source stack.",
    tag: "Zero-Cost Stack",
  },
];

export default function FeaturesPage() {
  return (
    <>
      <BentoFeatures />

      <section className="py-16 bg-transparent">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-headline text-2xl sm:text-3xl font-semibold text-on-surface">
              Designed for high-concurrency AI workloads
            </h2>
            <Link
              href="/how-it-works"
              className="font-label text-label-lg text-primary hover:underline"
            >
              Inspect the 8-stage pipeline
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border border-y border-border">
            {AUDIENCES.map((item) => (
              <article
                key={item.title}
                className="py-6 md:px-6 md:first:pl-0 md:last:pr-0 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-headline text-headline-md text-on-surface">{item.title}</h3>
                  <span className="font-mono text-mono-sm text-on-surface-muted shrink-0">
                    {item.tag}
                  </span>
                </div>
                <p className="font-body text-body-sm text-on-surface-muted leading-relaxed">
                  {item.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
