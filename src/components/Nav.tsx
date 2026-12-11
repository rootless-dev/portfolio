import { identity } from '../content/profile'
import { useLocale } from '../i18n/locale'
import './Nav.css'

const sections = [
  { id: 'projetos', key: 'projects' },
  { id: 'sobre', key: 'about' },
  { id: 'experiencia', key: 'experience' },
  { id: 'competencias', key: 'skills' },
  { id: 'contato', key: 'contact' },
] as const

/** Apple's local nav: product name on the left, sections and one action on the right. */
export function Nav() {
  const { t, locale, toggle } = useLocale()

  return (
    <header className="nav">
      <nav className="nav__bar" aria-label={locale === 'pt' ? 'Principal' : 'Main'}>
        <a className="nav__title" href="#inicio">
          <span className="nav__name">
            {identity.firstNames} {identity.lastName}
          </span>
          <span className="nav__role">{t.nav.role}</span>
        </a>
        <ul className="nav__links">
          {sections.map((section) => (
            <li key={section.id}>
              <a href={`#${section.id}`}>{t.nav[section.key]}</a>
            </li>
          ))}
        </ul>
        <button className="nav__lang" type="button" onClick={toggle} aria-label={t.language.switchTo}>
          {locale === 'pt' ? 'EN' : 'PT'}
        </button>
        <a className="nav__cta" href={identity.linkedinUrl} target="_blank" rel="noreferrer">
          {t.contact.linkedin}
        </a>
      </nav>
    </header>
  )
}
