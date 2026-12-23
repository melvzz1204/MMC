import { ArrowRight, Mail } from 'lucide-react'
import Button from '../components/ui/Button'

export default function NotFoundPage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="relative isolate flex min-h-[82svh] items-center overflow-hidden bg-ink pb-20 pt-32 text-white outline-none sm:pt-36"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_75%_20%,rgba(11,92,173,0.4),transparent_45%)]"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-blueprint opacity-60" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 bottom-0 h-64 w-64 rounded-full bg-blue/20 blur-3xl"
      />

      <div className="relative mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="max-w-3xl">
          <p className="text-[0.7rem] font-bold uppercase tracking-[0.24em] text-gold">
            Error 404
          </p>
          <p
            aria-hidden="true"
            className="mt-4 font-display text-[clamp(6.5rem,18vw,11rem)] font-extrabold leading-[0.78] tracking-[-0.02em] text-gold"
          >
            404
          </p>
          <h1 className="mt-8 font-display text-[clamp(2.8rem,5.5vw,4.8rem)] font-extrabold uppercase leading-[0.94] tracking-[-0.01em] text-white">
            This page isn’t on our plans.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-mist/75 sm:text-lg">
            The page you’re looking for doesn’t exist or has moved. Let’s get you back to the
            right place.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button to="/" size="lg" icon={ArrowRight} className="w-full sm:w-auto">
              Back to Home
            </Button>
            <Button
              to="/#contact"
              variant="secondary"
              size="lg"
              icon={Mail}
              iconPosition="left"
              className="w-full sm:w-auto"
            >
              Contact Us
            </Button>
          </div>
        </div>
      </div>
    </main>
  )
}
