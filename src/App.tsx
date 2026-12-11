import { useEffect } from 'react'
import { Hero } from './components/Hero'
import { Highlights } from './components/Highlights'
import { Nav } from './components/Nav'
import { About, Contact, Experience, Footer, Numbers, Skills } from './components/Sections'
import { LocaleProvider, useLocale } from './i18n/locale'
import { ScrollTrigger } from './motion/gsap'
import { useReveal } from './motion/useReveal'
import { useSmoothScroll } from './motion/useSmoothScroll'

function Page() {
  const { t } = useLocale()
  useSmoothScroll()
  useReveal()

  useEffect(() => {
    // Line wraps move once the web font lands.
    document.fonts.ready.then(() => ScrollTrigger.refresh())
  }, [])

  return (
    <>
      <a className="skip-link" href="#projetos">
        {t.nav.skip}
      </a>
      <Nav />
      <Hero />
      <main>
        <Highlights />
        <About />
        <Numbers />
        <Experience />
        <Skills />
        <Contact />
      </main>
      <Footer />
    </>
  )
}

export default function App() {
  return (
    <LocaleProvider>
      <Page />
    </LocaleProvider>
  )
}
