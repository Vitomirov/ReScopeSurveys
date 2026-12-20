import termsOfServiceMarkdown from '../../docs/TERMS_OF_SERVICE.md?raw'
import { MARKETING_TERMS } from './content/marketingContent'
import { LegalDocumentPage } from './legal/LegalDocumentPage'

const PAGE_TITLE = 'Terms of Service — Rescope Surveys'
const PAGE_DESCRIPTION =
  'Subscription terms for Rescope Surveys hosted SaaS: licensing, confidentiality, fees, data ownership, and acceptable use for agency customers.'

export function TermsPage({ isAuthenticated = false }) {
  return (
    <LegalDocumentPage
      isAuthenticated={isAuthenticated}
      pageTitle={PAGE_TITLE}
      pageDescription={PAGE_DESCRIPTION}
      canonicalUrl={MARKETING_TERMS.canonicalUrl}
      markdown={termsOfServiceMarkdown}
      ariaLabel="Terms of Service"
    />
  )
}

export default TermsPage