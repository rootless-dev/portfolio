// Public profile content in Portuguese and English. Deliberately free of
// personal data: no phone, e-mail, address or city. Contact goes through
// LinkedIn and GitHub.

export type Locale = 'pt' | 'en'

export const locales: Locale[] = ['pt', 'en']

export const identity = {
  firstNames: 'Carlos Eduardo',
  lastName: 'Alves',
  githubUser: 'rootless-dev',
  githubUrl: 'https://github.com/rootless-dev',
  linkedinUrl: 'https://www.linkedin.com/in/carlos-eduardo-alves-bb22247b',
} as const

export type Job = {
  start: number
  /** Undefined while the job is current. */
  end?: number
  company: string
  role: string
  summary: string
  highlights: string[]
  result?: string
}

export type Project = {
  name: string
  repo: string
  pitch: string
  detail: string
  stack: string[]
  hasRelease: boolean
}

export type SkillGroup = {
  /** Matches a landmark building in the city. */
  id: 'languages' | 'architecture' | 'cloud' | 'data' | 'ai'
  title: string
  items: string[]
}

export type Stat = { above?: string; value: string; below?: string }

export type Copy = {
  htmlLang: string
  nav: { about: string; experience: string; projects: string; skills: string; contact: string; skip: string; role: string }
  intro: { headline: string; tagline: string; role: string; primaryCta: string; secondaryCta: string }
  about: { title: string; headline: string; body: string }
  numbers: { title: string; stats: Stat[] }
  experience: { title: string; headline: string; now: string }
  projects: {
    title: string
    headline: string
    code: string
    download: string
    technologies: string
    pause: string
    play: string
    goTo: string
  }
  skills: { title: string; headline: string }
  contact: { title: string; body: string; linkedin: string; github: string; credit: string }
  language: { label: string; switchTo: string }
  jobs: Job[]
  projectList: Project[]
  skillGroups: SkillGroup[]
}

const pt: Copy = {
  htmlLang: 'pt-BR',
  nav: {
    about: 'Sobre',
    experience: 'Experiência',
    projects: 'Projetos',
    skills: 'Competências',
    contact: 'Contato',
    skip: 'Pular para o conteúdo',
    role: 'Engenheiro de Software Sênior',
  },
  intro: {
    headline: 'Sistemas que escalam.',
    tagline: 'Transformo complexidade em sistemas simples de operar.',
    role: 'Engenheiro de Software Sênior e Tech Lead. Backend e sistemas distribuídos.',
    primaryCta: 'Ver projetos',
    secondaryCta: 'Falar no LinkedIn',
  },
  about: {
    title: 'Sobre',
    headline: 'Do requisito de negócio ao sistema em produção.',
    body: 'Em tecnologia desde 2013. Desenho backends em Go, arquiteturas orientadas a eventos e infraestrutura em nuvem, com decisões pesadas em segurança, performance e custo de operação. Já entreguei para Claro, Globo, Record, fintechs e empresas de tecnologia.',
  },
  numbers: {
    title: 'Em números.',
    stats: [
      { value: '13 anos', below: 'em tecnologia, desde 2013' },
      { value: '6 empresas', below: 'de fintechs a telecom, mídia e SaaS' },
      { above: 'Cerca de', value: 'R$ 1 mi/mês', below: 'de receita retomada no CarInvest' },
      { above: 'Linguagem principal', value: 'Go' },
      { above: 'Experiência em nuvem', value: 'AWS + GCP + Azure' },
      { above: 'Apps de código aberto', value: '4 apps', below: 'com testes, no GitHub' },
    ],
  },
  experience: { title: 'Experiência', headline: 'Mais de uma década construindo backend.', now: 'hoje' },
  projects: {
    title: 'Projetos',
    headline: 'Comece pelos destaques.',
    code: 'Ver código',
    download: 'Baixar para macOS',
    technologies: 'Tecnologias',
    pause: 'Pausar destaques',
    play: 'Reproduzir destaques',
    goTo: 'Ir para',
  },
  skills: { title: 'Competências', headline: 'Com o que eu trabalho.' },
  contact: {
    title: 'Vamos conversar.',
    body: 'Procuro posições de engenheiro sênior ou tech lead.',
    linkedin: 'Falar no LinkedIn',
    github: 'Ver o GitHub',
    credit: 'Feito com three.js e GSAP.',
  },
  language: { label: 'Idioma', switchTo: 'Switch to English' },
  jobs: [
    {
      start: 2026,
      company: 'Auto Avaliar',
      role: 'Engenheiro de Software Sênior',
      summary: 'Recuperação e evolução de uma plataforma SaaS B2B de precificação e estoque automotivo.',
      highlights: [
        'SSO com Microsoft via OpenID Connect e autenticação multifator',
        'Pipelines de implantação por região com controles para produção',
        'Testes end-to-end, observabilidade e migração para MySQL 8.4',
      ],
      result: 'Parte da recuperação do CarInvest, que retomou cerca de R$ 1 milhão em receita mensal.',
    },
    {
      start: 2025,
      end: 2025,
      company: 'AsapTech',
      role: 'Engenheiro de Software Golang Sênior',
      summary: 'Modernização de sistemas legados e novos microsserviços em Go.',
      highlights: [
        'Comunicação entre serviços com gRPC',
        'Mensageria com RabbitMQ e captura de mudanças com Debezium',
        'Operação de clusters Kubernetes na AWS',
      ],
    },
    {
      start: 2023,
      end: 2025,
      company: 'Global Hitss',
      role: 'Engenheiro de Software Golang Sênior',
      summary: 'Microsserviços em Go para plataformas de atendimento com alto volume de mensagens.',
      highlights: [
        'Serverless com AWS Lambda, Fargate e DynamoDB',
        'IA generativa com GPT-4 e AWS Bedrock em fluxos de atendimento',
        'Análise automatizada de vídeo: logomarcas e QR codes',
      ],
    },
    {
      start: 2022,
      end: 2023,
      company: 'PlutusFi',
      role: 'Líder Técnico Sênior',
      summary: 'Arquitetura de uma plataforma de automação de investimentos em criptoativos.',
      highlights: ['Liderança técnica, onboarding e mentoria do time', 'CI/CD, revisão de código e padrões de qualidade'],
    },
    {
      start: 2022,
      end: 2022,
      company: 'Grow Group',
      role: 'Engenheiro de Software Python Pleno',
      summary: 'Integração entre provedores de IA e sistemas internos com Python e Django.',
      highlights: ['Camada única de integração com provedores de IA', 'Interfaces em Vue.js'],
    },
    {
      start: 2021,
      end: 2022,
      company: 'PlutusFi',
      role: 'Desenvolvedor Full Stack',
      summary: 'Robôs de investimento integrados às APIs de exchanges.',
      highlights: ['Processamento assíncrono de ordens com RabbitMQ', 'Painéis de estratégia em Vue.js'],
    },
    {
      start: 2021,
      company: 'Alves Solutions',
      role: 'Fundador e Engenheiro de Software',
      summary: 'Software sob demanda e consultoria técnica para diferentes segmentos.',
      highlights: [
        'Backends em Go, Python e Node.js',
        'Infraestrutura AWS e Kubernetes com Terraform',
        'LLMs com LangChain e engenharia de prompts',
      ],
    },
  ],
  projectList: [
    {
      name: 'DiffLens',
      repo: 'difflens',
      pitch: 'Revisão de código escrito por agentes de IA.',
      detail:
        'App desktop que mostra quais funções mudaram, se os testes cobrem as linhas novas e onde a complexidade subiu. Os comentários voltam para o pull request.',
      stack: ['Rust', 'TypeScript', 'Go', 'Python'],
      hasRelease: true,
    },
    {
      name: 'Orbit Downloader',
      repo: 'orbit-downloader-tribute',
      pitch: 'Um gerenciador de downloads clássico, reescrito do zero.',
      detail:
        'Reimplementação independente em C++20 e Qt 6: downloads em vários segmentos por HTTP, HTTPS e FTP, com pausa que sobrevive ao fechar o app.',
      stack: ['C++20', 'Qt 6', 'CMake'],
      hasRelease: true,
    },
    {
      name: 'MyPasteApp',
      repo: 'MyPasteApp',
      pitch: 'Histórico da área de transferência a um atalho de distância.',
      detail:
        'App nativo para macOS: ⌘⇧V abre o histórico com busca, prévias e itens fixados, e cola direto no app de origem.',
      stack: ['Swift', 'SwiftUI', 'SwiftData'],
      hasRelease: true,
    },
    {
      name: 'Rabbithole',
      repo: 'rabbithole',
      pitch: 'Backup do Mac para um bucket S3 na sua conta.',
      detail:
        'App de barra de menus com uploads multipart em paralelo, retomada de envios interrompidos e histórico conferido com o bucket.',
      stack: ['Swift', 'Go', 'AWS S3'],
      hasRelease: false,
    },
  ],
  skillGroups: [
    { id: 'languages', title: 'Linguagens', items: ['Go', 'Python', 'Node.js', 'TypeScript'] },
    { id: 'architecture', title: 'Arquitetura', items: ['Microsserviços', 'Eventos', 'CQRS', 'Event Sourcing', 'gRPC'] },
    { id: 'cloud', title: 'Nuvem e infra', items: ['AWS', 'GCP', 'Azure', 'Kubernetes', 'Docker', 'Terraform'] },
    { id: 'data', title: 'Dados e mensageria', items: ['PostgreSQL', 'MySQL', 'DynamoDB', 'RabbitMQ', 'Debezium'] },
    { id: 'ai', title: 'IA aplicada', items: ['LLMs', 'GPT-4', 'AWS Bedrock', 'LangChain'] },
  ],
}

const en: Copy = {
  htmlLang: 'en',
  nav: {
    about: 'About',
    experience: 'Experience',
    projects: 'Projects',
    skills: 'Skills',
    contact: 'Contact',
    skip: 'Skip to content',
    role: 'Senior Software Engineer',
  },
  intro: {
    headline: 'Systems that scale.',
    tagline: 'Engineering complexity into systems that are simple to run.',
    role: 'Senior Software Engineer and Tech Lead. Backend and distributed systems.',
    primaryCta: 'See projects',
    secondaryCta: 'Message on LinkedIn',
  },
  about: {
    title: 'About',
    headline: 'From business requirement to system in production.',
    body: 'In technology since 2013. I design Go backends, event-driven architectures and cloud infrastructure, with decisions weighed on security, performance and running cost. I have delivered for Claro, Globo, Record, fintechs and technology companies.',
  },
  numbers: {
    title: 'By the numbers.',
    stats: [
      { value: '13 years', below: 'in technology, since 2013' },
      { value: '6 companies', below: 'from fintech to telecom, media and SaaS' },
      { above: 'About', value: 'R$ 1M/month', below: 'in revenue recovered at CarInvest' },
      { above: 'Main language', value: 'Go' },
      { above: 'Cloud experience', value: 'AWS + GCP + Azure' },
      { above: 'Open source apps', value: '4 apps', below: 'with tests, on GitHub' },
    ],
  },
  experience: { title: 'Experience', headline: 'Over a decade building backends.', now: 'now' },
  projects: {
    title: 'Projects',
    headline: 'Start with the highlights.',
    code: 'View code',
    download: 'Download for macOS',
    technologies: 'Technologies',
    pause: 'Pause highlights',
    play: 'Play highlights',
    goTo: 'Go to',
  },
  skills: { title: 'Skills', headline: 'What I work with.' },
  contact: {
    title: "Let's talk.",
    body: 'Open to senior engineer and tech lead roles.',
    linkedin: 'Message on LinkedIn',
    github: 'See GitHub',
    credit: 'Built with three.js and GSAP.',
  },
  language: { label: 'Language', switchTo: 'Mudar para português' },
  jobs: [
    {
      start: 2026,
      company: 'Auto Avaliar',
      role: 'Senior Software Engineer',
      summary: 'Recovery and growth of a B2B SaaS platform for automotive pricing and inventory.',
      highlights: [
        'Microsoft SSO over OpenID Connect and multi-factor authentication',
        'Per-region deployment pipelines with production safeguards',
        'End-to-end tests, observability and the move to MySQL 8.4',
      ],
      result: 'Part of the CarInvest recovery, which brought back about R$ 1 million in monthly revenue.',
    },
    {
      start: 2025,
      end: 2025,
      company: 'AsapTech',
      role: 'Senior Golang Software Engineer',
      summary: 'Modernising legacy systems and building new Go microservices.',
      highlights: [
        'Service-to-service communication over gRPC',
        'Messaging with RabbitMQ and change data capture with Debezium',
        'Running Kubernetes clusters on AWS',
      ],
    },
    {
      start: 2023,
      end: 2025,
      company: 'Global Hitss',
      role: 'Senior Golang Software Engineer',
      summary: 'Go microservices for customer service platforms with high message volume.',
      highlights: [
        'Serverless with AWS Lambda, Fargate and DynamoDB',
        'Generative AI with GPT-4 and AWS Bedrock in service flows',
        'Automated video analysis: logos and QR codes',
      ],
    },
    {
      start: 2022,
      end: 2023,
      company: 'PlutusFi',
      role: 'Senior Tech Lead',
      summary: 'Architecture of a crypto-asset investment automation platform.',
      highlights: ['Technical leadership, onboarding and mentoring', 'CI/CD, code review and quality standards'],
    },
    {
      start: 2022,
      end: 2022,
      company: 'Grow Group',
      role: 'Python Software Engineer',
      summary: 'Integrating AI providers with internal systems in Python and Django.',
      highlights: ['A single integration layer for AI providers', 'Interfaces in Vue.js'],
    },
    {
      start: 2021,
      end: 2022,
      company: 'PlutusFi',
      role: 'Full Stack Developer',
      summary: 'Investment bots integrated with exchange APIs.',
      highlights: ['Asynchronous order processing with RabbitMQ', 'Strategy dashboards in Vue.js'],
    },
    {
      start: 2021,
      company: 'Alves Solutions',
      role: 'Founder and Software Engineer',
      summary: 'Custom software and technical consulting across industries.',
      highlights: [
        'Backends in Go, Python and Node.js',
        'AWS and Kubernetes infrastructure with Terraform',
        'LLMs with LangChain and prompt engineering',
      ],
    },
  ],
  projectList: [
    {
      name: 'DiffLens',
      repo: 'difflens',
      pitch: 'Reviewing code written by AI agents.',
      detail:
        'A desktop app that shows which functions changed, whether tests cover the new lines and where complexity went up. Comments go back to the pull request.',
      stack: ['Rust', 'TypeScript', 'Go', 'Python'],
      hasRelease: true,
    },
    {
      name: 'Orbit Downloader',
      repo: 'orbit-downloader-tribute',
      pitch: 'A classic download manager, rewritten from scratch.',
      detail:
        'An independent reimplementation in C++20 and Qt 6: multi-segment HTTP, HTTPS and FTP downloads, with pauses that survive quitting the app.',
      stack: ['C++20', 'Qt 6', 'CMake'],
      hasRelease: true,
    },
    {
      name: 'MyPasteApp',
      repo: 'MyPasteApp',
      pitch: 'Clipboard history one shortcut away.',
      detail:
        'A native macOS app: ⌘⇧V opens the history with search, previews and pinned items, and pastes straight into the source app.',
      stack: ['Swift', 'SwiftUI', 'SwiftData'],
      hasRelease: true,
    },
    {
      name: 'Rabbithole',
      repo: 'rabbithole',
      pitch: 'Mac backups to an S3 bucket in your own account.',
      detail:
        'A menu bar app with parallel multipart uploads, resumable transfers and a history checked against the bucket.',
      stack: ['Swift', 'Go', 'AWS S3'],
      hasRelease: false,
    },
  ],
  skillGroups: [
    { id: 'languages', title: 'Languages', items: ['Go', 'Python', 'Node.js', 'TypeScript'] },
    { id: 'architecture', title: 'Architecture', items: ['Microservices', 'Events', 'CQRS', 'Event Sourcing', 'gRPC'] },
    { id: 'cloud', title: 'Cloud and infra', items: ['AWS', 'GCP', 'Azure', 'Kubernetes', 'Docker', 'Terraform'] },
    { id: 'data', title: 'Data and messaging', items: ['PostgreSQL', 'MySQL', 'DynamoDB', 'RabbitMQ', 'Debezium'] },
    { id: 'ai', title: 'Applied AI', items: ['LLMs', 'GPT-4', 'AWS Bedrock', 'LangChain'] },
  ],
}

export const copy: Record<Locale, Copy> = { pt, en }

export const repoUrl = (repo: string) => `https://github.com/${identity.githubUser}/${repo}`
export const releaseUrl = (repo: string) => `${repoUrl(repo)}/releases/latest`

export function formatPeriod(job: Pick<Job, 'start' | 'end'>, now: string): string {
  if (job.end === undefined) return `${job.start}–${now}`
  if (job.end === job.start) return String(job.start)
  return `${job.start}–${job.end}`
}
