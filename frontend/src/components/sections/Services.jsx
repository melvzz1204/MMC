import { motion } from 'framer-motion'
import { ArrowUpRight } from 'lucide-react'
import { services } from '../../data/services'
import { trackCtaClick } from '../../utils/analytics'
import { fadeUp, staggerContainer } from '../../utils/motion'
import Reveal from '../ui/Reveal'
import SectionHeading from '../ui/SectionHeading'

export default function Services({ onSelectService }) {
  return (
    <section
      id="services"
      aria-labelledby="services-title"
      className="on-light relative overflow-hidden bg-white py-20 sm:py-24 lg:py-32"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-blueprint-light opacity-60"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 bottom-16 hidden h-64 w-64 bg-dots opacity-60 lg:block"
      />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
          <div className="relative pt-7">
            <span
              aria-hidden="true"
              className="ghost-number pointer-events-none absolute -left-1 -top-4 text-[7rem] sm:-top-6 sm:text-[9rem]"
            >
              02
            </span>
            <SectionHeading
              id="services-title"
              eyebrow="What We Do"
              title={
                <>
                  Complete construction support,{' '}
                  <span className="text-blue">under one roof.</span>
                </>
              }
              className="relative"
            />
          </div>
          <Reveal delay={0.1} className="max-w-sm lg:pb-1.5">
            <p className="text-base leading-relaxed text-steel">
              From first estimate to final finish, our teams bring the right people, materials,
              and coordination to every stage of your project.
            </p>
          </Reveal>
        </div>

        <motion.div
          variants={staggerContainer(0.07)}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.1 }}
          className="mt-12 grid gap-5 md:grid-cols-2 lg:mt-16 lg:grid-cols-3 lg:gap-6"
        >
          {services.map((service) => {
            const { Icon } = service
            return (
              <motion.article
                key={service.id}
                variants={fadeUp}
                className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-ink/10 bg-paper/60 p-6 transition-all duration-300 hover:-translate-y-1.5 hover:border-blue/25 hover:bg-white hover:shadow-card motion-reduce:transform-none sm:p-7"
              >
                <div className="flex items-start justify-between gap-4">
                  <span className="grid h-12 w-12 place-items-center rounded-lg bg-blue/10 text-blue transition-colors duration-300 group-hover:bg-blue group-hover:text-white">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span
                    aria-hidden="true"
                    className="font-display text-2xl font-bold leading-none text-ink/20 transition-colors duration-300 group-hover:text-blue"
                  >
                    {service.number}
                  </span>
                </div>

                <h3 className="mt-6 font-display text-[1.95rem] font-bold uppercase leading-[1.02] text-ink">
                  {service.title}
                </h3>
                <p className="mt-3 flex-1 text-[0.95rem] leading-relaxed text-steel">
                  {service.description}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    trackCtaClick(`service_${service.id}`)
                    onSelectService?.(service.id)
                  }}
                  aria-label={`Discuss ${service.title}`}
                  className="mt-6 inline-flex min-h-11 items-center gap-2 self-start text-[0.7rem] font-bold uppercase tracking-[0.16em] text-blue transition-colors hover:text-ink"
                >
                  Discuss this service
                  <ArrowUpRight
                    className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none"
                    aria-hidden="true"
                  />
                </button>
              </motion.article>
            )
          })}
        </motion.div>
      </div>
    </section>
  )
}
