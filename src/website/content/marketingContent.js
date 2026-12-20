/** All marketing copy and CTA ids — edit here for content / SEO tweaks. */

export const MARKETING_TAGLINE = 'Simplicity. Reliability. Efficiency.'

/** Three pillars for the brand signature (CTA band + footer only). */
export function marketingTaglineParts() {
  return MARKETING_TAGLINE.replace(/\.\s*$/, '').split('. ').filter(Boolean)
}

export const MARKETING_CONTACT = {
  salesEmail: 'sales@rescopesurveys.com',
  supportEmail: 'support@rescopesurveys.com',
  bookDemoMailto:
    'mailto:sales@rescopesurveys.com?subject=Book%20a%2015-minute%20Rescope%20demo',
}

export const MARKETING_META = {
  title: 'Rescope Surveys — Turn client screeners into live fieldwork surveys',
  description:
    'Rescope gives fieldwork teams question types, logic, per-survey exclusion lists, screener import, live mid-field editing, and incremental CSV exports — built for recruitment agencies.',
}

export const MARKETING_NAV = {
  links: [
    { label: 'Features', hash: '#features' },
    { label: 'How it works', hash: '#how' },
    { label: 'Pricing', hash: '#pricing' },
    { label: 'Contact', hash: '#contact' },
  ],
  primaryCta: { label: 'Start free trial', ctaId: 'freeTrial' },
  signedInPrimaryCta: { label: 'Go to dashboard', ctaId: 'dashboard' },
  signInCta: { label: 'Log in', ctaId: 'signIn' },
}

export const MARKETING_HERO = {
  eyebrow: 'Survey building for fieldwork agencies',
  title: 'Turn client screeners into live fieldwork surveys in seconds.',
  lede:
    'Rescope gives fieldwork teams the question types, logic, and per-survey exclusion lists they need—plus instant Excel/CSV and Claude screener import, live mid-field editing, and 1-click deduplicated CSV exports.',
  primaryCta: { label: 'Start 7-day free trial', ctaId: 'freeTrial' },
  secondaryCta: { label: 'Book a 15-min demo', ctaId: 'bookDemo' },
  fine: 'No card required. 7-day free evaluation on real projects.',
  jumps: [
    { label: 'Why Rescope', hash: '#why' },
    { label: 'Features', hash: '#features' },
    { label: 'Pricing', hash: '#pricing' },
  ],
  canvas: {
    label: 'Untitled Survey — Screener',
    workflow: {
      text: 'screener_v2.xlsx / Claude MCP → Imported in 3s',
      status: 'Ready to review',
    },
    blocks: [
      {
        qtype: 'Single select',
        qtext: 'Which of the following best describes your role?',
        opts: ['Decision maker', 'Influencer', 'Not involved'],
      },
      {
        qtype: 'Exclusion list',
        qtext: "Auto-screen respondents against this survey's exclusion list",
        opts: ['1,204 records loaded', 'Active'],
        variant: 'excl',
      },
      {
        qtype: 'Piped text',
        qtext: 'How likely are you to recommend {{Q1_answer}} to a colleague?',
        pipeLine: { from: 'Q1 → Q7', note: 'logic applied' },
      },
    ],
  },
}

export const MARKETING_COMPARE = {
  id: 'why',
  eyebrow: 'The problem with general-purpose tools',
  title: 'Fieldwork agencies build the same workarounds into every project.',
  subtitle:
    'Per-seat platforms and general-purpose survey tools were not built for recruitment fieldwork. Rescope was - from day one.',
  generic: {
    title: 'General-purpose survey tools',
    items: [
      'Hours lost waiting on scripters to build messy client screeners',
      'Per-seat pricing that penalizes adding Project Managers',
      'Exclusion and Do-Not-Contact lists scrubbed manually in Excel',
      'Multi-click export menus and cluttered settings you never use',
    ],
  },
  rescope: {
    title: 'Rescope',
    items: [
      'Direct Excel/CSV and Claude MCP import turns screeners into surveys in seconds',
      'Flat team pricing—no per-seat tax for your Project Managers',
      'Per-survey exclusion lists filter out Do-Not-Contact respondents automatically',
      '1-click incremental CSV exports ("Since last export") out of the box',
    ],
  },
}

export const MARKETING_FEATURES = {
  id: 'features',
  eyebrow: 'Features',
  title: "Everything a fieldwork survey needs, nothing it doesn't.",
  subtitle:
    'Purpose-built for recruitment and fieldwork teams — from screener import through live edits and clean exports.',
  items: [
    {
      tag: 'Automation / agency',
      title: 'Screener & AI Import',
      body: 'Import structured Excel/CSV screeners or connect your own Claude account via MCP to build surveys in seconds, with human review before going live.',
    },
    {
      tag: 'Differentiator',
      highlight: true,
      title: 'Per-Survey Exclusion Lists',
      body: 'Upload exclusion or Do-Not-Contact CSVs per survey with automatic screening built into the flow—not a separate spreadsheet cleanup pass.',
    },
    {
      tag: 'Question types',
      title: '20 Fieldwork Question Types',
      body: 'Single/multi-select, 3-level cascading dropdowns, matrix grids, Semantic Differential, MaxDiff, Card Sort, and NPS in a builder that takes minutes to learn.',
    },
    {
      tag: 'Logic',
      title: 'Screen-Out & Branch Logic',
      body: 'Set per-option instant termination, AND/OR branching rules, answer piping, dwell locks, and test every path with the built-in branch test runner.',
    },
    {
      tag: 'Agility',
      title: 'Live Mid-Field Editing',
      body: 'Edit questions and options while a survey is Live without taking links offline or duplicating projects.',
    },
    {
      tag: 'Data quality & export',
      title: 'Incremental CSV Exports & Fingerprinting',
      body: 'Automate new complete and/or terminated exports incrementally or configure email exports for each team member included in the project process.',
    },
  ],
}

export const MARKETING_STEPS = {
  id: 'how',
  dimBackground: true,
  eyebrow: 'How it works',
  title: 'From blank canvas to live fieldwork survey.',
  subtitle: 'Three steps your project managers already follow — without the scripter queue.',
  steps: [
    {
      num: '01',
      title: 'Import or build your survey',
      body: 'Upload a structured Excel/CSV screener, generate via Claude MCP, or build manually in minutes.',
    },
    {
      num: '02',
      title: 'Load your exclusion list',
      body: 'Attach a DNC (Do Not Contact) or exclusion CSV to the survey so ineligible respondents are screened out automatically.',
    },
    {
      num: '03',
      title: 'Launch, edit live, and export',
      body: 'Go live immediately, adjust questions mid-field if client specs change, and download clean incremental CSVs.',
    },
  ],
}

export const MARKETING_TRUST = {
  eyebrow: 'Trust & privacy',
  title: 'Built by fieldwork practitioners. Your data stays yours.',
  items: [
    {
      title: 'Built from 8+ years in fieldwork',
      body:
        'Created by a survey programmer who built recruitment screeners for UK and US fieldwork agencies—removing every unnecessary click and bottleneck that slows project managers down.',
    },
    {
      title: 'Strict zero-access privacy',
      body:
        'Rescope never views, accesses, or touches your surveys or respondent data. You remain the sole Data Controller with full export and permanent delete control.',
    },
  ],
}

/** Privacy policy — in-app route on marketing host; canonical URL matches docs/PRIVACY_POLICY.md */
export const MARKETING_PRIVACY = {
  label: 'Privacy Policy',
  routeHash: '#/privacy',
  canonicalUrl: 'https://www.rescopesurveys.com/privacy',
}

/** Terms of service — in-app route on marketing host; canonical URL matches docs/TERMS_OF_SERVICE.md */
export const MARKETING_TERMS = {
  label: 'Terms of Service',
  routeHash: '#/terms',
  canonicalUrl: 'https://www.rescopesurveys.com/terms',
}

export const MARKETING_FINAL_CTA = {
  id: 'trial',
  title: 'Get your first screener live this week.',
  body: 'Test Rescope free for 7 days on a real project. No credit card required.',
  primaryCta: { label: 'Start 7-day trial', ctaId: 'freeTrial' },
  secondaryCta: {
    label: `Contact ${MARKETING_CONTACT.salesEmail}`,
    ctaId: 'salesEmail',
  },
}

export const MARKETING_FOOTER = {
  id: 'contact',
  line1: 'Rescope Surveys • Operated by Imperator Consulting',
  links: [
    { label: MARKETING_PRIVACY.label, href: MARKETING_PRIVACY.routeHash },
    { label: MARKETING_TERMS.label, href: MARKETING_TERMS.routeHash },
  ],
}