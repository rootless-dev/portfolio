import type { CSSProperties } from 'react'
import { formatPeriod, identity } from '../content/profile'
import { useLocale } from '../i18n/locale'
import { GitHubIcon } from './GitHubIcon'
import { LinkedInIcon } from './LinkedInIcon'
import './Sections.css'

/** Position in a staggered reveal cascade. */
const cascade = (i: number) => ({ '--i': i }) as CSSProperties

export function About() {
  const { t } = useLocale()
  return (
    <section className="section about" id="sobre" aria-label={t.about.title}>
      <div className="section__inner section__inner--center">
        <h2 className="headline-section" data-reveal>
          {t.about.headline}
        </h2>
        <p className="lead-gray about__body" data-reveal style={cascade(1)}>
          {t.about.body}
        </p>
      </div>
    </section>
  )
}

/** The pro-page numbers grid: label above, figure, caption below. */
export function Numbers() {
  const { t } = useLocale()
  return (
    <section className="section numbers" aria-labelledby="numbers-title">
      <div className="section__inner">
        <h2 id="numbers-title" className="headline-section numbers__title" data-reveal>
          {t.numbers.title}
        </h2>
        <ul className="numbers__grid">
          {t.numbers.stats.map((stat, i) => (
            // Keyed by position: the list is fixed and its text changes with the
            // locale, so a text key would remount the row on every toggle.
            <li className="stat" key={i} data-reveal style={cascade(i)}>
              {/* Both captions always take their line, so figures align across a row. */}
              <span className="stat__above">{stat.above}</span>
              <span className="stat__value">{stat.value}</span>
              <span className="stat__below">{stat.below}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** The title holds still on the left while the roles scroll past it. */
export function Experience() {
  const { t } = useLocale()
  return (
    <section className="section experience" id="experiencia" aria-labelledby="experience-title">
      <div className="section__inner experience__grid">
        <header className="experience__head">
          <p className="experience__name">{t.experience.title}</p>
          <h2 id="experience-title" className="headline-section">
            {t.experience.headline}
          </h2>
        </header>
        <ol className="jobs">
          {t.jobs.map((job) => (
            <li className="job" key={`${job.company}-${job.start}`} data-reveal>
              <p className="job__period">{formatPeriod(job, t.experience.now)}</p>
              <h3 className="job__role">{job.role}</h3>
              <p className="job__company">{job.company}</p>
              <p className="job__summary">{job.summary}</p>
              <ul className="job__highlights">
                {job.highlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              {job.result && <p className="job__result">{job.result}</p>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export function Skills() {
  const { t } = useLocale()
  return (
    <section className="section" id="competencias" aria-labelledby="skills-title">
      <div className="section__inner">
        <header className="section__head--center">
          <p className="experience__name">{t.skills.title}</p>
          <h2 id="skills-title" className="headline-section" data-reveal>
            {t.skills.headline}
          </h2>
        </header>
        <ul className="skills">
          {t.skillGroups.map((group, i) => (
            <li className="skill-card" key={group.id} data-reveal style={cascade(i)}>
              <h3 className="skill-card__title">{group.title}</h3>
              <ul className="skill-card__items">
                {group.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** The page's one light moment, as on Apple's pro pages: the close. */
export function Contact() {
  const { t } = useLocale()
  return (
    <section className="section section--light contact" id="contato" aria-labelledby="contact-title">
      <div className="section__inner section__inner--center">
        <h2 id="contact-title" className="headline-xl" data-reveal>
          {t.contact.title}
        </h2>
        <p className="contact__body" data-reveal style={cascade(1)}>
          {t.contact.body}
        </p>
        <div className="pill-row" data-reveal style={cascade(2)}>
          <a className="pill pill--primary" href={identity.linkedinUrl} target="_blank" rel="noreferrer">
            <LinkedInIcon size={16} />
            {t.contact.linkedin}
          </a>
          <a className="pill pill--ghost" href={identity.githubUrl} target="_blank" rel="noreferrer">
            <GitHubIcon size={16} />
            {t.contact.github}
          </a>
        </div>
      </div>
    </section>
  )
}

export function Footer() {
  const { t } = useLocale()
  return (
    <footer className="footer">
      <div className="footer__inner fine-print">
        <p>
          © {new Date().getFullYear()} {identity.firstNames} {identity.lastName}. {t.contact.credit}
        </p>
        <p className="footer__links">
          <a className="text-link" href={identity.linkedinUrl} target="_blank" rel="noreferrer">
            LinkedIn
          </a>
          <a className="text-link" href={identity.githubUrl} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </p>
      </div>
    </footer>
  )
}
