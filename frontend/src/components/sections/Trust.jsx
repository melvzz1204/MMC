import { motion } from 'framer-motion'
import { BadgeCheck, ShieldCheck } from 'lucide-react'
import { company } from '../../data/company'
import { partners } from '../../data/partners'
import { fadeUp, staggerContainer } from '../../utils/motion'
import Reveal from '../ui/Reveal'
import SectionHeading from '../ui/SectionHeading'

export default function Trust() {
  return (
    <section
      id="trust"
      aria-labelledby="trust-title"
      className="on-light relative overflow-hidden bg-white py-20 sm:py-24 lg:py-32"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-blueprint-light opacity-55"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-1/3 hidden h-56 w-56 bg-dots opacity-60 lg:block"
      />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <SectionHeading
          id="trust-title"
          align="center"
          eyebrow="Clients & Project Partners"
          title={
            <>
              Trusted by teams shaping{' '}
              <span className="text-blue">Metro Manila.</span>
            </>
          }
          description="From luxury retail to residential towers and hospitality, our work is built on repeat partnerships and dependable delivery."
        />

        <motion.ul
          variants={staggerContainer(0.055)}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.1 }}
          className="mt-12 grid gap-3 sm:grid-cols-2 lg:mt-14 lg:grid-cols-4"
          aria-label="Selected clients and project partners"
        >
          {partners.map((partner) => (
            <motion.li
              key={partner}
              variants={fadeUp}
              className="flex min-h-[5.5rem] items-center justify-center rounded-xl border border-ink/10 bg-paper/65 px-4 py-4 text-center font-display text-[1.3rem] font-bold uppercase leading-[1.05] tracking-[0.015em] text-ink/70 transition-colors duration-300 hover:border-blue/25 hover:bg-white hover:text-ink sm:min-h-[6.75rem] sm:px-5 sm:py-5 sm:text-[1.45rem] lg:text-[1.6rem]"
            >
              {partner}
            </motion.li>
          ))}
        </motion.ul>

        <Reveal delay={0.1}>
          <div className="mt-10 flex flex-col gap-6 rounded-2xl border border-blue/10 bg-blue/[0.04] p-6 sm:p-7 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3.5">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-blue text-white">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-sans text-[0.68rem] font-bold uppercase tracking-[0.2em] text-blue">
                  Government Registrations
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-steel">
                  Registered to operate, committed to standards.
                </p>
              </div>
            </div>

            <ul className="flex flex-wrap gap-2" aria-label="Registrations held">
              {company.credentials.map((credential) => (
                <li
                  key={credential}
                  className="inline-flex items-center gap-1.5 rounded-full border border-blue/15 bg-white px-3 py-2 text-[0.63rem] font-bold uppercase tracking-[0.09em] text-ink shadow-sm"
                >
                  <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-blue" aria-hidden="true" />
                  {credential}
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
