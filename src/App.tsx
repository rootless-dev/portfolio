import { useEffect } from 'react'
import { Hero } from './components/Hero'
import { Highlights } from './components/Highlights'
import { Nav } from './components/Nav'
import { About, Contact, Experience, Footer, Numbers, Skills } from './components/Sections'
import { LocaleProvider, useLocale } from './i18n/locale'
import { seal, task } from './loading/progress'
import { ScrollTrigger } from './motion/gsap'
import { useReveal } from './motion/useReveal'
import { useSmoothScroll } from './motion/useSmoothScroll'

/** Roughly what the web font and each project picture weigh, in bytes. */
const FONTS_WEIGHT = 50_000
const IMAGE_WEIGHT = 50_000

function Page() {
  const { t } = useLocale()
  useSmoothScroll()
  useReveal()

  useEffect(() => {
    // Line wraps move once the web font lands.
    document.fonts.ready.then(() => ScrollTrigger.refresh())
  }, [])

  // The rest of what the loading screen waits for. This effect runs after
  // every child's, so the hero has registered its scene by now and the list
  // can be closed.
  useEffect(() => {
    const fonts = task('fonts', FONTS_WEIGHT)
    document.fonts.ready.then(fonts.finish, fonts.finish)

    for (const image of Array.from(document.images)) {
      if (image.complete) continue
      const loaded = task(`image ${image.src}`, IMAGE_WEIGHT)
      image.addEventListener('load', loaded.finish, { once: true })
      image.addEventListener('error', loaded.finish, { once: true })
    }

    const documentLoad = task('document', 1)
    if (document.readyState === 'complete') documentLoad.finish()
    else window.addEventListener('load', documentLoad.finish, { once: true })

    seal()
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
