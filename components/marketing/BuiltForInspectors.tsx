'use client';

// "Built for how inspectors work" — the five things inspectors say before they try Ledrix, each answered beside the
// screen that answers it (owner 2026-12-13, mockup QqU2RXn3jmBSycizqVJBri: "Approve"). Sits after How it works.
// Screenshots: one test job at a test address, never a client's (public/screenshots/site-2026-11/).
import Image from 'next/image';
import { motion } from 'framer-motion';
import { fadeUp, stagger } from '@/lib/motion';
import { SectionHeading } from './ui/SectionHeading';
import { PhoneBezel } from './PhoneBezel';

const CARDS: Array<{ img: string; alt: string; quote: string; answer: string }> = [
  {
    img: '/screenshots/site-2026-11/s1-suggests.jpg',
    alt: 'Water Heater: two Ledrix suggestions, each showing what it read, waiting for Not this or Approve',
    quote: '“I don’t want AI inspecting for me.”',
    answer:
      'It doesn’t. Ledrix drafts and you decide. Every finding waits for your approval, Ledrix suggests a priority but never sets one, and the report can’t be sent while anything it wrote is still waiting.',
  },
  {
    img: '/screenshots/site-2026-11/s10-job.jpg',
    alt: 'The job page mid-inspection: Inspect, 3 done, 11 left, next Roofing',
    quote: '“I already know how to inspect.”',
    answer:
      'Inspect your way. Your company’s template, your walk order, any system in any order. Tap Next to be led, or ignore it. There’s no new routine to learn.',
  },
  {
    img: '/screenshots/site-2026-11/s2-details.jpg',
    alt: 'Ledrix reading a furnace data plate',
    quote: '“I don’t want to take more pictures.”',
    answer:
      'Take the ones you already take. A data plate fills make, model, serial and year; a system photo fills its details. Nothing needs a photo: the checklist works by hand.',
  },
  {
    img: '/screenshots/site-2026-11/s3-finding.jpg',
    alt: 'A finding draft with its ring and Ledrix’s reasons',
    quote: '“AI gets things wrong.”',
    answer:
      'Every guess shows its evidence: the spot it read, what it saw, why it suggests that priority. One tap fixes any field, and a ring drags to where it belongs.',
  },
  {
    img: '/screenshots/site-2026-11/s9-systems.jpg',
    alt: 'The systems list: 3 of 14 done, Done and to answer tiles',
    quote: '“I don’t want to miss something.”',
    answer:
      'Ledrix won’t let you. Every system shows Done or what’s left, the walk names what’s next, and Send waits until every system is answered.',
  },
];

export function BuiltForInspectors() {
  return (
    <section id="built-for-inspectors" className="relative bg-ground py-28">
      <div className="mx-auto max-w-7xl px-6">
        <SectionHeading
          eyebrow="Built for how inspectors work"
          title="You inspect. Ledrix documents."
          sub="The five things inspectors tell us before they try it, and what Ledrix does about each one."
        />

        <motion.ul
          variants={stagger}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.15 }}
          className="mt-16 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
        >
          {CARDS.map((c) => (
            <motion.li
              key={c.img}
              variants={fadeUp}
              className="flex min-w-0 flex-col gap-4 rounded-2xl border border-hairline bg-surface p-5 shadow-[0_18px_50px_-36px_rgba(10,15,20,0.4)]"
            >
              <div className="flex justify-center rounded-xl bg-gradient-to-b from-[#eef2f5] to-[#e2e8ee] py-5">
                <PhoneBezel className="aspect-[9/19.5] h-[20rem]">
                  <Image src={c.img} alt={c.alt} fill className="object-cover object-top" sizes="150px" />
                </PhoneBezel>
              </div>
              <h3 className="text-lg font-bold leading-snug text-ink">{c.quote}</h3>
              <p className="text-[0.95rem] leading-relaxed text-body">{c.answer}</p>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}
