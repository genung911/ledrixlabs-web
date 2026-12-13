'use client';

// SampleDeliverables — "see what your client gets": two clickable tiles that open real samples in a new
// tab — the live Home Portal (rendered by /share/[id], always the current design) and the PDF report.
// Light cards, big real photos leading, copy reflowed to scannable bullets (the finding-card voice).
// Swap SAMPLE_PORTAL_ID for the inspection you want to feature; drop a fresh /sample-report.html to refresh
// the PDF.
import Image from 'next/image';
import { motion } from 'framer-motion';
import { fadeUp, stagger } from '@/lib/motion';
import { PhoneBezel } from './PhoneBezel';

// 2026-11-24 (owner: "make a new sample or use this one"): the featured sample is 123 Test St, by its share_token —
// the old SAMPLE_WEB_REPORT token matched no home. Re-sealing the same job with more findings refreshes it, same link.
const SAMPLE_PORTAL_ID = '3278d9ad528e73043203892cdfee2fb2';   // the featured sample home (123 Test St)
// The Web Report tile deep-links the same home's tokenized share URL straight to its Reports view.
const SAMPLE_WEB_REPORT_URL = `/share/${SAMPLE_PORTAL_ID}?tab=report`;

const PORTAL_POINTS = [
  'The living portal your buyer keeps — every finding in plain language.',
  'A maintenance schedule and property records.',
  'Tap any finding: repair videos, Ask Ledrix, and top-rated local pros where they fit.',
];
const PDF_POINTS = [
  'A full report and a one-page summary for the agent.',
  'Every finding grouped by system, then component.',
  'Every finding backed by the inspector’s own timestamped photos.',
  'Checklists built from your company’s own template — no generic noise.',
  'Verified and signed by the inspector.',
];

function Points({ items, tone }: { items: string[]; tone: 'accent' | 'muted' }) {
  return (
    <ul className="mt-4 flex flex-col gap-2.5">
      {items.map((p) => (
        <li key={p} className="flex items-start gap-2.5">
          <span
            className={`mt-[7px] h-1.5 w-1.5 flex-shrink-0 rounded-full ${
              tone === 'accent' ? 'bg-ink' : 'bg-muted'
            }`}
          />
          <span className="text-sm leading-relaxed text-body">{p}</span>
        </li>
      ))}
    </ul>
  );
}

export function SampleDeliverables() {
  return (
    <section id="sample" className="relative bg-ground py-28 sm:py-32">
      <div className="mx-auto max-w-5xl px-6">
        <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.2 }} className="flex flex-col items-center text-center">
          <motion.span
            variants={fadeUp}
            className="mb-5 inline-flex items-center gap-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.28em] text-muted"
          >
            <span className="h-px w-6 bg-muted/50" />
            See what your client gets
          </motion.span>
          <motion.h2 variants={fadeUp} className="text-4xl font-bold tracking-tight text-ink [text-wrap:balance] sm:text-5xl">
            Open a real one.
          </motion.h2>
          <motion.p variants={fadeUp} className="mt-5 max-w-xl text-lg leading-relaxed text-body [text-wrap:balance]">
            Every inspection delivers two things — a clean, professional PDF and a live home portal the buyer keeps.
            Click either to open a real sample.
          </motion.p>
        </motion.div>

        <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.2 }} className="mt-14 grid gap-5 sm:grid-cols-2">
          {/* Home Portal — the live, current design */}
          <motion.a
            variants={fadeUp}
            href={`/share/${SAMPLE_PORTAL_ID}`}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex flex-col overflow-hidden rounded-2xl border border-hairline bg-surface shadow-[0_18px_50px_-38px_rgba(10,15,20,0.4)] transition-all duration-300 hover:-translate-y-1 hover:border-ink/25"
          >
            <div className="relative flex justify-center overflow-hidden bg-[#e2e8ee] p-8 sm:p-10">
              <PhoneBezel className="aspect-[1000/2053] w-full max-w-[220px] transition-transform duration-500 group-hover:scale-[1.03] sm:max-w-[260px] lg:max-w-[300px]">
                <Image
                  src="/screenshots/site-2026-11/s7-share-page.jpg"
                  alt="The live Ledrix client home portal"
                  fill
                  className="object-contain"
                  sizes="(min-width: 1024px) 300px, (min-width: 640px) 260px, 220px"
                />
              </PhoneBezel>
            </div>
            <div className="flex flex-1 flex-col p-7">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-muted">Client Home Record · Live</span>
              <h3 className="mt-2 text-xl font-bold tracking-tight text-ink">Sample Home Portal</h3>
              <Points items={PORTAL_POINTS} tone="accent" />
              <span className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-bold text-white transition-colors duration-300 group-hover:bg-accent-ink">
                Open the live portal
                <span className="transition-transform duration-300 group-hover:translate-x-0.5">→</span>
              </span>
            </div>
          </motion.a>

          {/* PDF report */}
          <motion.a
            variants={fadeUp}
            href={SAMPLE_WEB_REPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex flex-col overflow-hidden rounded-2xl border border-hairline bg-surface shadow-[0_18px_50px_-38px_rgba(10,15,20,0.4)] transition-all duration-300 hover:-translate-y-1 hover:border-ink/25"
          >
            <div className="relative flex justify-center overflow-hidden bg-[#e2e8ee] p-8 sm:p-10">
              {/* The web report on a phone (owner 2026-12-12, build 1262: "use the web version"): a finding as the client sees it. */}
              <PhoneBezel className="aspect-[9/19.5] w-full max-w-[220px] transition-transform duration-500 group-hover:scale-[1.03] sm:max-w-[260px] lg:max-w-[300px]">
                <Image
                  src="/screenshots/site-2026-11/s6b-web-report.jpg"
                  alt="A finding in the Ledrix web report: the photo with its ring, the issue, component, location and priority"
                  fill
                  className="object-contain"
                  sizes="(min-width: 1024px) 300px, (min-width: 640px) 260px, 220px"
                />
              </PhoneBezel>
            </div>
            <div className="flex flex-1 flex-col p-7">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-muted">Inspection Report · Web + PDF</span>
              <h3 className="mt-2 text-xl font-bold tracking-tight text-ink">Sample Web Report</h3>
              <Points items={PDF_POINTS} tone="muted" />
              <span className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-bold text-white transition-colors duration-300 group-hover:bg-accent-ink">
                Open the sample
                <span className="transition-transform duration-300 group-hover:translate-x-0.5">→</span>
              </span>
            </div>
          </motion.a>
        </motion.div>
      </div>
    </section>
  );
}
