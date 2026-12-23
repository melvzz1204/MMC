import { ArrowRight, Eye, Target } from 'lucide-react'
import teamImage from '../../assets/images/about/team-fitout.webp'
import progressImage from '../../assets/images/about/interior-progress.webp'
import { company } from '../../data/company'
import Button from '../ui/Button'
import Reveal from '../ui/Reveal'
import SectionHeading from '../ui/SectionHeading'
import StatCounter from '../ui/StatCounter'

const pillars = [
  {
    label: 'Our Mission',
    Icon: Target,
    text: company.mission,
  },
  {
    label: 'Our Vision',
    Icon: Eye,
    text: company.vision,
  },
]

export default function About() {
  return (
    <section
      id="about"
      aria-labelledby="about-title"
      className="on-light relative overflow-hidden bg-paper py-20 sm:py-24 lg:py-32"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-blueprint-light opacity-80"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 top-24 hidden h-64 w-64 bg-dots opacity-70 lg:block"
      />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="grid items-start gap-14 lg:grid-cols-12 lg:gap-14 xl:gap-20">
          <div className="lg:col-span-6">
            <div className="relative pt-7">
              <span
                aria-hidden="true"
                className="ghost-number pointer-events-none absolute -left-1 -top-4 text-[7rem] sm:-top-6 sm:text-[9rem]"
              >
                01
              </span>
              <SectionHeading
                id="about-title"
                eyebrow="Who We Are"
                title={
                  <>
                    A construction partner you can{' '}
                    <span className="text-blue">build on.</span>
                  </>
                }
                className="relative"
              />
            </div>

            <Reveal delay={0.08}>
              <p className="mt-6 text-base leading-relaxed text-steel sm:text-lg">
                {company.overview}
              </p>
            </Reveal>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {pillars.map(({ label, Icon, text }, index) => (
                <Reveal key={label} delay={0.1 + index * 0.08} className="h-full">
                  <article className="flex h-full flex-col rounded-xl border border-ink/10 border-t-[3px] border-t-blue bg-white p-5 shadow-card sm:p-6">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-lg bg-blue/8 text-blue">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="font-display text-2xl font-bold uppercase leading-none text-ink">
                        {label}
                      </h3>
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-steel">{text}</p>
                  </article>
                </Reveal>
              ))}
            </div>

            <Reveal delay={0.2}>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-4">
                <Button href="#contact" variant="navy" icon={ArrowRight}>
                  Talk to Our Team
                </Button>
                <p className="text-sm font-medium text-steel">
                  Serving <span className="font-semibold text-ink">{company.serviceArea}</span>
                </p>
              </div>
            </Reveal>
          </div>

          <div className="lg:col-span-6">
            <Reveal delay={0.12} y={30}>
              <div className="relative mx-auto max-w-xl pb-16 pl-6 sm:pl-10 lg:max-w-none">
                <div
                  aria-hidden="true"
                  className="absolute -bottom-2 right-0 h-36 w-36 bg-dots opacity-80"
                />

                <figure className="relative z-10 ml-auto w-[94%] overflow-hidden rounded-2xl border-[6px] border-white bg-white shadow-lift">
                  <div className="aspect-[4/3] overflow-hidden rounded-xl">
                    <img
                      src={teamImage}
                      alt="Project team inside a finished luxury retail fit-out"
                      width="1080"
                      height="810"
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <figcaption className="flex items-center justify-between gap-3 px-2 pb-1 pt-4 sm:px-3">
                    <span className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-steel">
                      Retail fit-out
                    </span>
                    <span className="inline-flex items-center gap-2 text-[0.62rem] font-bold uppercase tracking-[0.18em] text-blue">
                      <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" />
                      Built by our team
                    </span>
                  </figcaption>
                </figure>

                <figure className="absolute bottom-0 left-0 z-20 w-[46%] overflow-hidden rounded-xl border-[6px] border-paper bg-white shadow-lift sm:w-[44%]">
                  <div className="aspect-[4/3] overflow-hidden rounded-lg">
                    <img
                      src={progressImage}
                      alt="Interior fit-out works in progress with ceiling framing and display shelving"
                      width="1080"
                      height="810"
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </div>
                </figure>
              </div>
            </Reveal>
          </div>
        </div>

        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-ink/10 bg-ink/10 sm:grid-cols-3 lg:mt-20">
          {company.stats.map((stat, index) => (
            <Reveal key={stat.id} delay={index * 0.07} className="bg-white">
              <div className="flex h-full flex-col p-6 sm:p-8">
                <StatCounter
                  value={stat.value}
                  display={stat.id === 'founded' ? '2021' : undefined}
                  animated={stat.animate}
                  className="font-display text-5xl font-extrabold leading-none text-ink sm:text-6xl"
                />
                <p className="mt-2.5 text-[0.7rem] font-bold uppercase tracking-[0.18em] text-steel">
                  {stat.label}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
