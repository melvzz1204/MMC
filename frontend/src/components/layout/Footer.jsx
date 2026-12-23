import { ArrowUp, Mail, MapPin, Phone } from 'lucide-react'
import { company } from '../../data/company'
import { footerExploreLinks } from '../../data/navigation'
import { services } from '../../data/services'
import { trackOutboundClick } from '../../utils/analytics'
import FacebookIcon from '../ui/FacebookIcon'
import Logo from '../ui/Logo'

export default function Footer() {
  const year = new Date().getFullYear()

  const socialLinks = [
    {
      label: `${company.name} on Facebook (opens in a new tab)`,
      href: company.contact.facebook.url,
      Icon: FacebookIcon,
      external: true,
      trackingLabel: 'footer_facebook',
    },
    {
      label: `Email ${company.name}`,
      href: company.contact.email.href,
      Icon: Mail,
      trackingLabel: 'footer_email',
    },
    {
      label: `Call ${company.name} at ${company.contact.mobile.label}`,
      href: company.contact.mobile.href,
      Icon: Phone,
      trackingLabel: 'footer_phone',
    },
    {
      label: `Get directions to ${company.name} (opens in a new tab)`,
      href: company.contact.address.mapsUrl,
      Icon: MapPin,
      external: true,
      trackingLabel: 'footer_directions',
    },
  ]

  return (
    <footer className="relative overflow-hidden bg-ink text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-blueprint opacity-40" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-blue/20 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-5 pb-8 pt-16 sm:px-8 sm:pt-20 lg:px-10 lg:pt-24">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-4">
            <Logo />
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-mist/65">
              {company.description}
            </p>
            <p className="mt-5 inline-flex items-center gap-2.5 text-[0.68rem] font-bold uppercase tracking-[0.16em] text-gold">
              <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" />
              Established {company.foundedYear}
            </p>

            <ul className="mt-6 flex flex-wrap gap-2.5" aria-label="Social and contact links">
              {socialLinks.map(({ label, href, Icon, external, trackingLabel }) => (
                <li key={label}>
                  <a
                    href={href}
                    aria-label={label}
                    onClick={() => trackOutboundClick(trackingLabel)}
                    {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    className="grid h-11 w-11 place-items-center rounded-lg border border-white/15 bg-white/[0.04] text-white/75 transition hover:-translate-y-0.5 hover:border-gold hover:bg-gold hover:text-ink motion-reduce:transform-none"
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-8 lg:gap-10">
            <div>
              <h2 className="font-sans text-[0.68rem] font-bold uppercase tracking-[0.22em] text-gold">
                Explore
              </h2>
              <ul className="mt-5 space-y-1">
                {footerExploreLinks.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      className="inline-flex min-h-9 items-center py-1 text-sm text-mist/70 transition hover:text-white"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="font-sans text-[0.68rem] font-bold uppercase tracking-[0.22em] text-gold">
                Services
              </h2>
              <ul className="mt-5 space-y-1">
                {services.map((service) => (
                  <li key={service.id}>
                    <a
                      href="#services"
                      className="inline-flex min-h-9 items-start py-1 text-sm leading-snug text-mist/70 transition hover:text-white"
                    >
                      {service.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h2 className="font-sans text-[0.68rem] font-bold uppercase tracking-[0.22em] text-gold">
                Contact
              </h2>
              <ul className="mt-5 space-y-3.5 text-[0.82rem] leading-relaxed">
                <li>
                  <a
                    href={company.contact.landline.href}
                    className="inline-flex min-h-8 items-center gap-2 text-mist/75 transition hover:text-white"
                  >
                    <Phone className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
                    {company.contact.landline.label}
                  </a>
                </li>
                <li>
                  <a
                    href={company.contact.mobile.href}
                    className="inline-flex min-h-8 items-center gap-2 text-mist/75 transition hover:text-white"
                  >
                    <Phone className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
                    {company.contact.mobile.label}
                  </a>
                </li>
                <li>
                  <a
                    href={company.contact.email.href}
                    className="inline-flex min-h-8 items-start gap-2 break-all text-mist/75 transition hover:text-white"
                  >
                    <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
                    {company.contact.email.label}
                  </a>
                </li>
                <li className="flex items-start gap-2 text-mist/75">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
                  <address className="not-italic">
                    {company.contact.address.line1}
                    <br />
                    {company.contact.address.line2}
                  </address>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-white/10 pt-6 text-xs leading-relaxed text-mist/65 sm:mt-16 lg:flex-row lg:items-center lg:justify-between">
          <p>
            © {year} {company.name}. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p>DTI Registration · Business Permit · BIR Form 2303</p>
            <a
              href="#top"
              className="inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-[0.68rem] font-bold uppercase tracking-[0.16em] text-white/80 transition hover:text-gold"
            >
              Back to top
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
