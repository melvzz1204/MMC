import { useCallback, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import About from '../components/sections/About'
import Contact from '../components/sections/Contact'
import Hero from '../components/sections/Hero'
import Projects from '../components/sections/Projects'
import Services from '../components/sections/Services'
import Trust from '../components/sections/Trust'
import WhyChooseUs from '../components/sections/WhyChooseUs'

export default function HomePage() {
  const [serviceId, setServiceId] = useState('')
  const reduceMotion = useReducedMotion()

  const handleSelectService = useCallback(
    (id) => {
      setServiceId(id)
      requestAnimationFrame(() => {
        document.getElementById('contact')?.scrollIntoView({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'start',
        })
      })
    },
    [reduceMotion],
  )

  return (
    <main id="main-content" tabIndex={-1} className="scroll-mt-[5.25rem] outline-none">
      <Hero />
      <About />
      <Services onSelectService={handleSelectService} />
      <Projects />
      <WhyChooseUs />
      <Trust />
      <Contact serviceId={serviceId} onServiceChange={setServiceId} />
    </main>
  )
}
