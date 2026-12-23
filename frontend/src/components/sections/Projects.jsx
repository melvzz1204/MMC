import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { projectCategories, projects } from '../../data/projects'
import { trackCtaClick } from '../../utils/analytics'
import { EASE_OUT } from '../../utils/motion'
import { cn } from '../../utils/cn'
import Button from '../ui/Button'
import ProjectCard from '../ui/ProjectCard'
import ProjectModal from '../ui/ProjectModal'
import Reveal from '../ui/Reveal'
import SectionHeading from '../ui/SectionHeading'

function countForCategory(categoryId) {
  if (categoryId === 'all') return projects.length
  return projects.filter((project) => project.category === categoryId).length
}

export default function Projects() {
  const [activeCategory, setActiveCategory] = useState('all')
  const [activeProject, setActiveProject] = useState(null)
  const reduceMotion = useReducedMotion()

  const filteredProjects =
    activeCategory === 'all'
      ? projects
      : projects.filter((project) => project.category === activeCategory)

  return (
    <section
      id="projects"
      aria-labelledby="projects-title"
      className="relative overflow-hidden bg-navy py-20 text-white sm:py-24 lg:py-32"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_12%,rgba(11,92,173,0.4),transparent_42%)]"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-blueprint opacity-55" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 top-24 hidden h-56 w-56 bg-dots-light opacity-70 lg:block"
      />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
          <div className="relative pt-7">
            <span
              aria-hidden="true"
              className="ghost-number ghost-number-dark pointer-events-none absolute -left-1 -top-4 text-[7rem] sm:-top-6 sm:text-[9rem]"
            >
              03
            </span>
            <SectionHeading
              id="projects-title"
              theme="dark"
              eyebrow="Selected Work"
              title={
                <>
                  Projects built on{' '}
                  <span className="text-gold">detail and delivery.</span>
                </>
              }
              className="relative"
            />
          </div>
          <Reveal delay={0.1} className="max-w-sm lg:pb-1.5">
            <p className="text-base leading-relaxed text-mist/70">
              A closer look at retail, residential, hospitality, and ongoing work delivered with
              our clients and project partners.
            </p>
          </Reveal>
        </div>

        <Reveal delay={0.08}>
          <div className="mt-10 flex flex-col gap-5 border-t border-white/10 pt-7 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="group"
              aria-label="Filter projects by category"
              className="flex flex-wrap gap-2"
            >
              {projectCategories.map((category) => {
                const active = activeCategory === category.id
                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={active}
                    aria-controls="projects-grid"
                    onClick={() => setActiveCategory(category.id)}
                    className={cn(
                      'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-[0.7rem] font-bold uppercase tracking-[0.13em] transition-colors duration-300',
                      active
                        ? 'border-gold bg-gold text-ink'
                        : 'border-white/15 bg-white/[0.03] text-white/75 hover:border-gold/60 hover:text-white',
                    )}
                  >
                    {category.label}
                    <span
                      className={cn(
                        'grid h-5 min-w-5 place-items-center rounded-full px-1 text-[0.62rem] font-bold tracking-normal',
                        active ? 'bg-ink/10 text-ink' : 'bg-white/10 text-white/70',
                      )}
                    >
                      {countForCategory(category.id)}
                    </span>
                  </button>
                )
              })}
            </div>
            <p
              role="status"
              aria-live="polite"
              className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-mist/55"
            >
              Showing {filteredProjects.length} of {projects.length} projects
            </p>
          </div>
        </Reveal>

        <motion.div
          id="projects-grid"
          layout
          className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3 lg:gap-6"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {filteredProjects.map((project) => (
              <motion.div
                key={project.id}
                layout
                initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.96, y: reduceMotion ? 0 : 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.96, y: reduceMotion ? 0 : 8 }}
                transition={{
                  duration: reduceMotion ? 0.01 : 0.32,
                  ease: EASE_OUT,
                  layout: { duration: reduceMotion ? 0 : 0.32, ease: EASE_OUT },
                }}
                className="h-full"
              >
                <ProjectCard
                  project={project}
                  onOpen={() => {
                    trackCtaClick(`project_card_${project.id}`)
                    setActiveProject(project)
                  }}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>

        <Reveal delay={0.1}>
          <div className="mt-10 flex flex-col items-start justify-between gap-5 border-t border-white/10 pt-8 sm:flex-row sm:items-center">
            <p className="max-w-lg text-sm leading-relaxed text-mist/65">
              Planning a retail fit-out, renovation, or structural package? Tell us what you need.
            </p>
            <Button
              href="#contact"
              variant="secondary"
              icon={ArrowRight}
              onClick={() => trackCtaClick('projects_start_conversation')}
            >
              Start a Conversation
            </Button>
          </div>
        </Reveal>
      </div>

      <ProjectModal project={activeProject} onClose={() => setActiveProject(null)} />
    </section>
  )
}
