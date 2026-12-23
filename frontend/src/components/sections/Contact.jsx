import { ArrowUpRight, Mail, MapPin, Phone, Smartphone } from 'lucide-react'
import { company } from '../../data/company'
import QuoteForm from '../forms/QuoteForm'
import FacebookIcon from '../ui/FacebookIcon'
import Reveal from '../ui/Reveal'
import SectionHeading from '../ui/SectionHeading'

const contactLinks = [
  {
    label: 'Landline',
    value: company.contact.landline.label,
    href: company.contact.landline.href,
    Icon: Phone,
  },
  {
    label: 'Mobile',
    value: company.contact.mobile.label,
    href: company.contact.mobile.href,
    Icon: Smartphone,
  },
  {
    label: 'Email',
    value: company.contact.email.label,
    href: company.contact.email.href,
    Icon: Mail,
    breakAll: true,
  },
]

export default function Contact({ serviceId, onServiceChange }) {
  return (
    <section
      id="contact"
      aria-labelledby="contact-title"
      className="relative isolate overflow-hidden bg-blue py-20 text-white sm:py-24 lg:py-32"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,#0a4e90_0%,#084885_52%,#0d2942_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-blueprint opacity-45"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-gold/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 right-0 hidden h-64 w-64 bg-dots-light opacity-60 lg:block"
      />

      <div className="relative mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-10 lg:px-10 xl:gap-14">
        <div className="lg:col-span-5">
          <SectionHeading
            id="contact-title"
            theme="dark"
            eyebrow="Start Your Project"
            title={
              <>
                Ready to make it real?{' '}
                <span className="text-gold">Let’s build it together.</span>
              </>
            }
            description="Share a few details about your project and our team will get back to you. Prefer to talk? Call or email us directly."
            className="max-w-2xl"
          />

          <Reveal delay={0.12}>
            <ul className="mt-9 space-y-2.5">
              {contactLinks.map(({ label, value, href, Icon, breakAll }) => (
                <li key={label}>
                  <a
                    href={href}
                    className="group flex items-start gap-4 rounded-xl border border-white/12 bg-white/[0.055] p-4 transition-colors duration-300 hover:border-gold/55 hover:bg-white/[0.09]"
                  >
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-white/10 text-gold">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[0.62rem] font-bold uppercase tracking-[0.18em] text-white/80">
                        {label}
                      </span>
                      <span
                        className={`mt-1 block text-[0.95rem] font-semibold leading-snug text-white transition-colors group-hover:text-gold ${
                          breakAll ? 'break-all' : 'break-words'
                        }`}
                      >
                        {value}
                      </span>
                    </span>
                  </a>
                </li>
              ))}

              <li>
                <div className="flex items-start gap-4 rounded-xl border border-white/12 bg-white/[0.055] p-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-white/10 text-gold">
                    <MapPin className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-white/80">
                      Office
                    </p>
                    <address className="mt-1 text-[0.95rem] font-medium not-italic leading-relaxed text-white">
                      {company.contact.address.line1}
                      <br />
                      {company.contact.address.line2}
                    </address>
                    <a
                      href={company.contact.address.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex min-h-8 items-center gap-1.5 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-gold underline-offset-4 transition hover:text-gold-soft hover:underline"
                    >
                      Get directions
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  </div>
                </div>
              </li>
            </ul>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href={company.contact.facebook.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${company.name} on Facebook (opens in a new tab)`}
                className="inline-flex min-h-11 items-center gap-2.5 rounded-lg border border-white/15 bg-white/[0.05] px-4 py-2.5 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-white transition hover:border-gold hover:text-gold"
              >
                <FacebookIcon className="h-3.5 w-3.5" />
                Facebook
              </a>
              <span className="inline-flex items-center gap-2 text-[0.68rem] font-semibold uppercase tracking-[0.13em] text-white/85">
                <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" />
                Serving {company.serviceArea}
              </span>
            </div>
          </Reveal>
        </div>

        <div className="lg:col-span-7">
          <Reveal delay={0.16} y={30}>
            <QuoteForm serviceId={serviceId} onServiceChange={onServiceChange} />
          </Reveal>
        </div>
      </div>
    </section>
  )
}
