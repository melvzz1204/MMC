import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, ArrowUpRight, Building2, Check, HardHat } from 'lucide-react'
import heroImage from '../../assets/images/hero/retail-excellence.webp'
import airshaftImage from '../../assets/images/projects/high-park-airshaft.webp'
import { company } from '../../data/company'
import { trackCtaClick } from '../../utils/analytics'
import { EASE_OUT, fadeUp, staggerContainer } from '../../utils/motion'
import Button from '../ui/Button'
import StatCounter from '../ui/StatCounter'

const proofCredentials = [
  company.credentials[0],
  company.credentials[3],
  company.credentials[1],
]

export default function Hero() {
  const reduceMotion = useReducedMotion()
  const intro = staggerContainer(reduceMotion ? 0 : 0.09, reduceMotion ? 0 : 0.05)

  return (
    <section
      id="top"
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden bg-ink text-white"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_78%_18%,rgba(11,92,173,0.48),transparent_48%)]"
      />
      <div aria-hidden="true" className="absolute inset-0 bg-blueprint opacity-70" />
      <div
        aria-hidden="true"
        className="absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-blue/25 to-transparent"
      />
      <div
        aria-hidden="true"
        className="absolute -left-24 top-28 h-72 w-72 rounded-full bg-blue/20 blur-3xl"
      />

      <div className="relative mx-auto grid min-h-[100svh] max-w-7xl items-center gap-14 px-5 pb-20 pt-32 sm:px-8 sm:pt-36 lg:grid-cols-12 lg:gap-8 lg:px-10 lg:pb-24 lg:pt-36">
        <motion.div
          variants={intro}
          initial="hidden"
          animate="visible"
          className="lg:col-span-7"
        >
          <motion.p
            variants={fadeUp}
            className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.68rem] font-bold uppercase tracking-[0.22em] text-gold sm:text-[0.72rem]"
          >
            {company.name}
            <span className="hidden text-white/35 sm:inline" aria-hidden="true">
              /
            </span>
            <span>Since {company.foundedYear}</span>
          </motion.p>

          <motion.h1
            id="hero-title"
            variants={fadeUp}
            className="mt-6 font-display text-[clamp(3.55rem,8.6vw,7.25rem)] font-extrabold uppercase leading-[0.86] tracking-[-0.015em]"
          >
            <span className="block text-white">Built right.</span>
            <span className="block text-gold">Built to last.</span>
          </motion.h1>

          <motion.p
            variants={fadeUp}
            className="mt-6 max-w-xl text-base leading-relaxed text-mist/80 sm:mt-7 sm:text-lg"
          >
            From design-build and renovation to general fit-out and engineering services,{' '}
            {company.name} delivers dependable craftsmanship for residential, retail, and
            commercial projects across Metro Manila and Rizal.
          </motion.p>

          <motion.div
            variants={fadeUp}
            className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4"
          >
            <Button
              href="#contact"
              size="lg"
              icon={ArrowRight}
              className="w-full sm:w-auto"
              onClick={() => trackCtaClick('hero_request_quote')}
            >
              Request a Quote
            </Button>
            <Button
              href="#projects"
              variant="secondary"
              size="lg"
              icon={ArrowUpRight}
              className="w-full sm:w-auto"
              onClick={() => trackCtaClick('hero_explore_projects')}
            >
              Explore Our Projects
            </Button>
          </motion.div>

          <motion.ul
            variants={fadeUp}
            aria-label="Company registrations"
            className="mt-8 flex flex-wrap gap-2.5"
          >
            {proofCredentials.map((credential) => (
              <li
                key={credential}
                className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[0.64rem] font-semibold uppercase tracking-[0.13em] text-white/80"
              >
                <Check className="h-3 w-3 text-gold" strokeWidth={2.6} aria-hidden="true" />
                {credential}
              </li>
            ))}
          </motion.ul>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: reduceMotion ? 0 : 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: reduceMotion ? 0.01 : 0.9,
            ease: EASE_OUT,
            delay: reduceMotion ? 0 : 0.2,
          }}
          className="relative lg:col-span-5"
        >
          <div className="relative mx-auto w-full max-w-[34rem] pb-12 sm:pb-14 lg:max-w-none">
            <div
              aria-hidden="true"
              className="absolute -right-4 -top-5 hidden h-28 w-28 bg-dots-light sm:block"
            />
            <div
              aria-hidden="true"
              className="absolute -bottom-2 right-10 h-40 w-40 rounded-full border border-white/10"
            />

            <div className="relative ml-auto w-[92%] rounded-2xl border border-white/12 bg-white/[0.04] p-2 shadow-[0_36px_80px_-34px_rgba(0,0,0,0.85)] backdrop-blur-sm sm:w-[88%] lg:w-full">
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-navy">
                <img
                  src={heroImage}
                  alt="Finished luxury retail storefront with glass entrance and an illuminated facade"
                  width="1080"
                  height="810"
                  fetchPriority="high"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-ink/45 via-transparent to-transparent"
                />
              </div>
            </div>

            <div className="absolute -top-5 left-2 z-20 flex items-center gap-3 rounded-xl border border-ink/10 bg-white px-4 py-3 text-ink shadow-lift sm:left-2 sm:top-10 lg:-left-5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-gold/25 text-ink">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="leading-none">
                <StatCounter
                  value={15}
                  className="font-display text-4xl font-extrabold leading-none text-ink"
                />
                <span className="mt-1 block text-[0.6rem] font-bold uppercase tracking-[0.14em] text-steel">
                  Project engagements
                </span>
              </span>
            </div>

            <div className="absolute bottom-0 left-1 z-20 w-[44%] overflow-hidden rounded-xl border-[5px] border-ink bg-ink shadow-[0_32px_60px_-24px_rgba(0,0,0,0.9)] sm:left-4 lg:left-0 lg:w-[46%]">
              <div className="relative aspect-[4/3]">
                <img
                  src={airshaftImage}
                  alt="Workers installing steel framing for an airshaft cover at Alveo High Park"
                  width="1200"
                  height="900"
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-ink/55 via-transparent to-transparent"
                />
              </div>
            </div>

            <div className="absolute bottom-3 right-0 z-30 flex items-center gap-2.5 rounded-lg bg-gold px-3.5 py-2.5 text-ink shadow-gold sm:bottom-5 sm:right-1 sm:px-4 sm:py-3 lg:-right-2">
              <HardHat className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="leading-tight">
                <span className="block font-display text-lg font-extrabold uppercase leading-none">
                  On-site precision
                </span>
                <span className="mt-0.5 block text-[0.58rem] font-bold uppercase tracking-[0.13em] text-ink/70">
                  From plan to turnover
                </span>
              </span>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
