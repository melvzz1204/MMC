import { motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { deliveryPoints, values } from '../../data/values'
import { fadeUp, staggerContainer } from '../../utils/motion'
import Reveal from '../ui/Reveal'
import SectionHeading from '../ui/SectionHeading'

export default function WhyChooseUs() {
  return (
    <section
      id="why-us"
      aria-labelledby="why-us-title"
      className="on-light relative overflow-hidden bg-paper py-20 sm:py-24 lg:py-32"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-blueprint-light opacity-75"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 bottom-16 hidden h-64 w-64 bg-dots opacity-65 lg:block"
      />

      <div className="relative mx-auto grid max-w-7xl items-start gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-12 lg:px-10 xl:gap-16">
        <div className="lg:col-span-5">
          <div className="relative pt-7">
            <span
              aria-hidden="true"
              className="ghost-number pointer-events-none absolute -left-1 -top-4 text-[7rem] sm:-top-6 sm:text-[9rem]"
            >
              04
            </span>
            <SectionHeading
              id="why-us-title"
              eyebrow="Why M.M. Carpio"
              title={
                <>
                  Built on values. Focused on{' '}
                  <span className="text-blue">your project.</span>
                </>
              }
              className="relative"
            />
          </div>

          <Reveal delay={0.08}>
            <p className="mt-6 text-base leading-relaxed text-steel sm:text-lg">
              A hands-on team that communicates openly, takes ownership of quality, and treats
              safety as non-negotiable, from the first site visit to the final walkthrough.
            </p>
          </Reveal>

          <Reveal delay={0.16}>
            <div className="relative mt-8 overflow-hidden rounded-2xl bg-ink p-6 text-white shadow-lift sm:p-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-blueprint opacity-60"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-blue/35 blur-2xl"
              />
              <div className="relative">
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.22em] text-gold">
                  How We Deliver
                </p>
                <h3 className="mt-2 font-display text-3xl font-bold uppercase leading-none text-white sm:text-4xl">
                  Built around your priorities.
                </h3>
                <ul className="mt-6 space-y-3.5">
                  {deliveryPoints.map((point) => (
                    <li key={point} className="flex items-start gap-3 text-sm leading-relaxed text-mist/80">
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-gold text-ink">
                        <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Reveal>
        </div>

        <motion.div
          variants={staggerContainer(0.08)}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          className="grid gap-4 sm:grid-cols-2 lg:col-span-7 lg:gap-5"
        >
          {values.map((value, index) => {
            const { Icon } = value
            return (
              <motion.article
                key={value.id}
                variants={fadeUp}
                className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-ink/10 bg-white p-6 shadow-card transition-all duration-300 hover:-translate-y-1.5 hover:border-blue/25 motion-reduce:transform-none lg:p-7"
              >
                <div className="flex items-start justify-between gap-4">
                  <span className="grid h-12 w-12 place-items-center rounded-lg bg-blue/10 text-blue transition-colors duration-300 group-hover:bg-blue group-hover:text-white">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span
                    aria-hidden="true"
                    className="font-display text-2xl font-bold leading-none text-ink/20 transition-colors duration-300 group-hover:text-blue"
                  >
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </div>
                <h3 className="mt-6 font-display text-[2rem] font-bold uppercase leading-none text-ink">
                  {value.title}
                </h3>
                <p className="mt-3 text-[0.95rem] leading-relaxed text-steel">{value.description}</p>
              </motion.article>
            )
          })}
        </motion.div>
      </div>
    </section>
  )
}
