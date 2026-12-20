# **Privacy Policy — Rescope Surveys**

Effective Date: December 2026 | Publication URL: [https://www.rescopesurveys.com/privacy](https://www.rescopesurveys.com/privacy)

This Privacy Policy explains how Imperator Consulting ("Imperator Consulting," "Rescope Surveys," "we," "us," or "our") processes personal data in connection with the Rescope Surveys software-as-a-service application, the website at [https://www.rescopesurveys.com](https://www.rescopesurveys.com), and related business operations.

We apply data minimization and logical separation between agency account data and customer fieldwork data in our application design. This policy describes our role-specific responsibilities under the EU General Data Protection Regulation ("EU GDPR"), the UK GDPR / Data Protection Act 2018, and the Serbian Law on Personal Data Protection.

**1. Data Controller Identification & Contact**

Rescope Surveys is owned and operated by:

- **Legal entity:** Imperator Consulting
- **Registered address:** Mihajla Pupina 69, 26201 Jabuka, Republic of Serbia
- **Website:** [https://www.rescopesurveys.com](https://www.rescopesurveys.com)
- **Privacy inquiries:** [support@rescopesurveys.com](mailto:support@rescopesurveys.com)

**2. Division of Roles: Data Controller vs. Data Processor**

In market research and online fieldwork, regulatory roles depend on who decides why and how respondent data is collected. Our platform separates agency workspace administration from survey respondent content at the application layer.

|                                               |                                                        |                                                                         |                                                                                                                    |
| --------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Category / data subject**                   | **Data controller**                                    | **Data processor**                                                      | **Our role**                                                                                                       |
| **Website visitors & agency account holders** | Imperator Consulting                                   | Infrastructure sub-processors (e.g. hosting, email) on our instructions | Account identity, subscription metadata, authentication, and limited operational logs.                             |
| **Survey respondents**                        | Agency Customer (research firm, brand, or consultancy) | Imperator Consulting                                                    | Host and process fieldwork only to provide the service to that Customer, with organization-scoped access controls. |

  
  


**2.1 Website visitors & agency account holders (Imperator Consulting as controller)**

When you browse [rescopesurveys.com](http://rescopesurveys.com), request workspace access, register for evaluation, or use a paid workspace, we act as Data Controller for your account and business relationship data (credentials, profile, organization metadata, subscription status, and communications with us).

Self-service signup collects: your name, business email, password, organization name, and organization website. Access may remain pending approval until we activate the workspace. We do not collect job titles or phone numbers through the standard signup form.

**2.2 Survey respondents (Agency Customer as controller; Imperator Consulting as processor)**

When an Agency Customer designs, hosts, and distributes surveys through Rescope Surveys:

- **The Agency Customer is the controller** for respondent personal data: survey content, which fields are collected, legal basis, retention instructions, and respondent communications.
- **Imperator Consulting is a processor** acting on the Customer's instructions under our terms and this Policy. We store and process fieldwork in a multi-tenant environment with organization-scoped access controls.
- **No commercial repurposing:** We do not sell respondent data, use it for our own advertising, train general-purpose AI models on Customer response databases, or merge respondent content across Customers for marketing.
- **Operational access:** Authorized Imperator Consulting personnel and subprocessors may access infrastructure or Customer content only as needed to operate, secure, and support the service (or when the Customer requests assistance). This is not anonymous or zero-knowledge hosting.
- **Direct respondent requests:** Individuals who took a study should contact the research agency or brand that ran the survey. We will assist the Customer in fulfilling requests when they instruct us.
- **Panel features:** The product supports panel-style workflows (e.g. pass-through URL parameters, optional panel login, and completion quotas). The core application stores survey responses, per-survey do-not-contact emails, and related metadata—it does not maintain a separate enterprise-wide panelist CRM beyond what the Customer loads into surveys and lists.

**3. Categories of Information We Process**

**3.1 Account, organization & commercial information (controller data)**

For workspace setup, trials, and subscriptions we process, for example:

- **Identity & profile:** full name, email address, optional display name and avatar, username (per organization), role (e.g. admin, editor), organization membership.
- **Organization:** organization name; organization website (from signup and stored in organization settings); branding and domain-verification metadata the admin configures.
- **Subscription (in the product):** plan identifier, seat limits, status (e.g. trialing, active, past due, canceled), billing period dates, product flags (e.g. builder/panel access).
- **Commercial & payment arrangements (outside the product):** fees, billing cadence, and payment method are agreed directly with Imperator Consulting (e.g. by contract or written confirmation). Payment is not processed inside the Rescope application. We do not operate an integrated card checkout or payment-gateway, and we do not store Customer payment card numbers, bank credentials, or similar payment instrument data in the application. Any payment you make is handled off-platform according to our agreement with you.
- **In-product billing notices (informational only):** the dashboard may show invoice-style records (amount, currency, status, description, service period) for transparency and internal bookkeeping. These records do not charge a card or initiate payment; they are not a substitute for invoices or receipts issued under our separate commercial arrangement.
- **Plan change requests:** administrators can submit billing requests in the product (e.g. plan upgrade or cancellation); our team fulfills them manually.
- **Communications:** emails we send (verification, invites, password reset, optional automated export notifications) and messages you send to [support@rescopesurveys.com](mailto:support@rescopesurveys.com).
- **Signup / access requests:** snapshot of signup contact details and intended plan while access is pending approval.
- **Future payment tools:** If we later integrate a third-party payment provider, we will update this Policy before collecting payment data through that channel.
- **Accounting records:** Business accounting and tax documentation for Imperator Consulting (including evidence of payments received off-platform) may be retained separately under applicable law and are processed only as needed for legal and financial compliance.

**3.2 Authentication & account security data (controller)**

To secure staff workspaces we process, for example:

- **Passwords:** stored using strong one-way hashing; we never store plain-text passwords.
- **Optional two-factor authentication (2FA):** whether 2FA is enabled; if you turn it on, we protect the authenticator secret using encryption. We do not log one-time codes or session secrets.
- **Sessions:** secure, time-limited sign-in using HttpOnly cookies and rotating session credentials; one-time links (invite, password reset, email verification) are stored only in hashed form.
- **Anti-abuse:** IP addresses may be used for short-lived rate limiting. We do not keep a long-term log of browser or operating system details for every staff login.
- **Operational audit entries:** we record selected events (e.g. successful staff sign-in; certain survey, response, and platform administration actions) with timestamps and internal identifiers—not survey answers or authentication secrets.

**3.3 Survey & respondent fieldwork data (processor - customer content)**

When a Customer runs live surveys, we store and process on their instructions, scoped to that Customer's organization:

- **Survey definition:** questions, logic, settings, media references, branding and embed configuration.
- **Responses:** answer values, completion status, timestamps, and related metadata (e.g. termination reason, progress reached, optional panel pass-through parameters).
- **Completion states:** completed, terminated, in-progress (partial), and do-not-contact (DNC). A survey may be closed to new submissions. Response caps (maximum completes) may show a quota-full message or redirect without always saving a separate status label.
- **Do-not-contact lists:** email addresses the Customer uploads for a given survey (used to block re-contact for that study).
- **Exports & imports:** export history (who exported, row counts, filters) and import logs (source, status, external reference IDs).
- **Integration keys (Agency):** labels and secure hashes of API keys the Customer creates for survey import or automation tools; not the full secret after creation.

Authorized users within the Customer's organization access this data under role-based permissions. We do not use respondent answers to build advertising profiles.

**3.4 Optional integrity signals & abuse prevention (processor)**

When a Customer enables device or browser integrity checks on a survey, and for general abuse prevention:

- **Signals from the respondent's browser (depending on Customer settings):** general browser and device characteristics, screen size, time zone, language, and similar technical fields; optionally IP address and coarse location or network information obtained via third-party lookup services called from the browser.
- **Survey session integrity:** small cookies or browser storage tokens that help tie an in-progress response to the same browser and reduce unauthorized edits.
- **Traffic limits:** temporary request limits per network or per survey to reduce automated abuse.

These are used for survey integrity, exports, and abuse prevention for that Customer's project—not for cross-customer advertising profiles.

**4. Legal Bases for Processing (GDPR / UK GDPR)**

Where Imperator Consulting is controller:

- **Contract (Art. 6(1)(b)):** providing accounts, trials, subscriptions, hosting, support, optional automated export email delivery when configured, and related service communications.
- **Legitimate interests (Art. 6(1)(f)):** securing the platform (rate limits, abuse prevention), improving reliability, and proportionate B2B communication about the service—balanced against your rights.
- **Legal obligation (Art. 6(1)(c)):** retaining accounting and tax records where Serbian or other applicable law requires.

Where we are processors, the Customer must establish an appropriate basis for respondent collection and must provide notices to respondents.

**5. Cookies & Browser Storage**

**5.1 Staff application & marketing site**

- **Strictly necessary:** session and security cookies for sign-in, session renewal, and cross-site request forgery (CSRF) protection when you use the authenticated application.
- **Local browser storage:** limited non-sensitive display preferences or session hints (not a substitute for secure server-side authentication).
- **No ad-tech:** we do not run third-party advertising pixels or behavioral ad networks on the marketing site or application shell.

**5.2 Public survey (respondent) experience**

- **Integrity cookies or storage:** used so an in-progress response can be saved reliably from the same browser.
- **Optional integrity checks:** when enabled by the Customer, the browser may contact third-party IP lookup services (see Section 6).
- **Fonts:** marketing and custom-branded surveys may load Google Fonts from Google's font servers.

You can control cookies in your browser settings; blocking strictly necessary cookies may prevent sign-in or completing a survey.

**6. Infrastructure, Hosting & Sub-Processors**

We do not currently use a payment-processor sub-processor (no Stripe, PayPal, or similar) inside Rescope Surveys. Payment stays off-platform as described in Section 3.1.

Primary production layout (as typically deployed):

|                                                                                         |                                                                                                  |                             |                                                                                                        |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------ |
| **Provider**                                                                            | **Function**                                                                                     | **Location (typical)**      | **Notes**                                                                                              |
| **Hetzner Online GmbH**                                                                 | Cloud hosting: application, database, cache, backups                                             | EU (e.g. Germany / Finland) | Core Customer and respondent data at rest                                                              |
| **SMTP/email provider (e.g. Namecheap Private Email or another configured mail relay)** | Transactional email (verification, invites, password reset, optional export notifications)       | Provider-dependent          | TLS to mail relay                                                                                      |
| **[ipapi.co](http://ipapi.co) / ipify**                                                 | Optional IP or coarse geo lookup from the respondent's browser when integrity checks are enabled | Provider-dependent          | Only when the Customer enables those features                                                          |
| **Customer-directed AI (Agency)**                                                       | Survey import or preview via Customer-issued API keys                                            | Customer's AI vendor        | Survey definitions/metadata when the Customer's tool calls our API—not bulk response export by default |

  
  


**6.1 Customer-controlled AI integrations**

If a Customer connects external AI tools (e.g. Claude via MCP) using a Rescope integration key, requests are initiated by the Customer. Imperator Consulting does not send Customer response databases to public AI models. The Customer is responsible for their AI vendor's terms and for reviewing imported content before publication.

A current sub-processor list is available on request at [support@rescopesurveys.com](mailto:support@rescopesurveys.com). We will update this Policy if we add payment processors or other materially new subprocessors.

**7. Data Retention & Deletion**

|                                     |                                                                                                                                                                                                                                                                                          |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Data type**                       | **Retention**                                                                                                                                                                                                                                                                            |
| **Account & subscription**          | For the life of the workspace and as needed for the contract.                                                                                                                                                                                                                            |
| **Commercial & accounting records** | As required for accounting and tax law (often 5–10 years where Serbian rules apply), including off-platform payment evidence. In-product invoice-style rows may be deleted when an organization is removed, but statutory accounting archives may be kept longer where the law requires. |
| **Survey & response data**          | Controlled by the Customer. Authorized users may delete individual responses or entire surveys (including related exclusion lists and export history) from the product.                                                                                                                  |
| **Organization deletion**           | Permanent deletion of organization data in the service (users, surveys, responses, integration keys, and related in-product records) when a platform operator confirms organization deletion.                                                                                            |
| **After subscription ends**         | The application does not automatically erase fieldwork after a fixed number of days; access may be restricted (e.g. canceled or expired trial). Customers should export and delete data they no longer need; contact us for organization-level deletion.                                 |

  
  


Database backups may retain deleted data until backup rotation completes; contact us if you need coordinated erasure.

**8. Technical & Organizational Security Measures**

We implement measures appropriate to a B2B SaaS platform, including:

- **Encrypted connections (HTTPS/TLS)** for web and API traffic in production.
- **Tenant separation** so each agency workspace is isolated by organization (and, where applicable, by user role).
- **Access controls:** role-based permissions, optional two-factor authentication, secure password storage, and CSRF protection for browser-based administration.
- **Network architecture:** databases and internal services are not exposed directly to the public internet; access is through controlled entry points with rate limiting.
- **Personnel access:** Imperator Consulting staff access to Customer content is limited to legitimate operations and support, not for commercial exploitation of respondent data.

Fieldwork content is not individually encrypted at the application field level; protection relies on access controls, hosting security, and transport encryption. Customers requiring a dedicated environment may use single-tenant or self-hosted deployments with an isolated database under separate agreement.

**9. Data Subject Rights & International Transfers**

**9.1 Rights (controller processing)**

Where we are controller, you may have rights of access, rectification, erasure, restriction, portability, objection, and complaint to a supervisory authority (e.g. Serbian Commissioner, or your EU/UK authority). Contact: [support@rescopesurveys.com](mailto:support@rescopesurveys.com).

**9.2 Survey respondents**

Contact the Agency that fielded the study first. Imperator Consulting will support the Agency in fulfilling access, correction, or deletion requests when they instruct us and where technically feasible.

**9.3 International transfers**

We are established in Serbia; primary hosting is in the EU (Hetzner). Transfers between the EEA/UK and Serbia or subprocessors rely on appropriate safeguards (e.g. Standard Contractual Clauses where required) and contractual measures.

**10. Updates & Contact**

We may update this Policy for product changes, new subprocessors (including any future payment provider), or legal requirements. The current version is published at [https://www.rescopesurveys.com/privacy](https://www.rescopesurveys.com/privacy) with the effective date above.

**Imperator Consulting (Rescope Surveys)**  
Mihajla Pupina 69, 26201 Jabuka, Republic of Serbia  
[support@rescopesurveys.com](mailto:support@rescopesurveys.com)