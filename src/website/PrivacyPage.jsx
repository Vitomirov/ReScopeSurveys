import privacyPolicyMarkdown from '../../docs/PRIVACY_POLICY.md?raw'
import { MARKETING_PRIVACY } from './content/marketingContent'
import { LegalDocumentPage } from './legal/LegalDocumentPage'

const PAGE_TITLE = 'Privacy Policy — Rescope Surveys'
const PAGE_DESCRIPTION =
  'How Imperator Consulting (Rescope Surveys) processes personal data for agency accounts and survey fieldwork under GDPR and applicable privacy law.'

export function PrivacyPage({ isAuthenticated = false }) {
  return (
    <LegalDocumentPage
      isAuthenticated={isAuthenticated}
      pageTitle={PAGE_TITLE}
      pageDescription={PAGE_DESCRIPTION}
      canonicalUrl={MARKETING_PRIVACY.canonicalUrl}
      markdown={privacyPolicyMarkdown}
      ariaLabel="Privacy Policy"
    />
  )
}

export default PrivacyPage