import { ArrowUpRight, MapPin } from 'lucide-react'

export default function ProjectCard({ project, onOpen }) {
  return (
    <article className="h-full">
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        className="group flex h-full w-full flex-col overflow-hidden rounded-xl border border-white/10 bg-ink/65 text-left transition-all duration-300 hover:-translate-y-1.5 hover:border-gold/55 hover:shadow-[0_30px_65px_-30px_rgba(0,0,0,0.85)] motion-reduce:transform-none"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-navy">
          <img
            src={project.image}
            alt={project.alt}
            width={project.imageWidth}
            height={project.imageHeight}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.045] motion-reduce:transform-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-ink/75 via-ink/5 to-transparent"
          />
          <span className="absolute left-4 top-4 rounded-full border border-white/10 bg-ink/80 px-3 py-1.5 text-[0.6rem] font-bold uppercase tracking-[0.14em] text-gold backdrop-blur-sm">
            {project.categoryLabel}
          </span>
          {project.ongoing && (
            <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-gold px-3 py-1.5 text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink">
              <span className="h-1.5 w-1.5 rounded-full bg-ink" aria-hidden="true" />
              Ongoing
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <h3 className="font-display text-[2rem] font-bold uppercase leading-[1.02] text-white">
              {project.title}
            </h3>
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/15 text-white/70 transition-colors duration-300 group-hover:border-gold group-hover:bg-gold group-hover:text-ink">
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>

          <p className="mt-2.5 flex items-start gap-2 text-[0.82rem] leading-snug text-mist/60">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
            <span>{project.location}</span>
          </p>

          <p className="mt-4 flex-1 text-sm leading-relaxed text-mist/80">{project.scopeShort}</p>

          <span className="mt-6 inline-flex items-center gap-1.5 text-[0.66rem] font-bold uppercase tracking-[0.16em] text-white/65 transition-colors duration-300 group-hover:text-gold">
            View project details
          </span>
        </div>
      </button>
    </article>
  )
}
