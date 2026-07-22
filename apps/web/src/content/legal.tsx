import type { LegalSection } from '@/src/components/LegalDocument';

export const LEGAL_LAST_UPDATED = 'July 21, 2026';

export const TERMS_SECTIONS: LegalSection[] = [
  {
    id: 'agreement',
    title: '1. Agreement',
    body: (
      <>
        <p>
          These Terms of Service (&quot;Terms&quot;) govern your access to and use of Wave, including
          our website, listener experience, creator studio, commissions, charts, and related services
          (collectively, the &quot;Service&quot;). By creating an account or using the Service, you agree to
          these Terms and our{' '}
          <a href="/privacy">Privacy Policy</a>.
        </p>
        <p>
          If you do not agree, do not use the Service. We may update these Terms from time to time;
          material changes will be posted on this page with an updated effective date.
        </p>
      </>
    ),
  },
  {
    id: 'eligibility',
    title: '2. Eligibility',
    body: (
      <>
        <p>
          You must be at least 13 years old (or the minimum age required in your country) to use
          Wave. If you are under 18, you represent that you have permission from a parent or legal
          guardian.
        </p>
        <p>
          You may not use disposable or fraudulent email addresses to register. We may suspend or
          terminate accounts that violate this requirement.
        </p>
      </>
    ),
  },
  {
    id: 'accounts',
    title: '3. Accounts & roles',
    body: (
      <>
        <p>
          Authentication is provided through Clerk. You are responsible for safeguarding your login
          credentials and for activity under your account.
        </p>
        <p>Wave supports multiple roles, including:</p>
        <ul>
          <li>
            <strong>Listener</strong> — save tracks, follow creators, rate playback, and participate
            in commission voting where eligible.
          </li>
          <li>
            <strong>Creator</strong> — upload your own AI music or claim partner-ingested tracks,
            publish attributed catalog, and access studio analytics and payouts.
          </li>
          <li>
            <strong>Subscriber</strong> — access paid features such as commission boosts where
            offered.
          </li>
        </ul>
        <p>
          Partner, admin, and artist portal roles are provisioned by Wave staff. You may not
          misrepresent your role or attempt to access areas you are not authorized to use.
        </p>
      </>
    ),
  },
  {
    id: 'ai-music',
    title: '4. AI-generated music',
    body: (
      <>
        <p>
          Wave is built for AI-native music. Creators may upload audio they control, or claim tracks
          ingested from partner studios. Published tracks are labeled with AI-origin disclosure where
          required.
        </p>
        <p>
          You represent that you have the rights necessary to upload, claim, publish, or promote any
          content associated with your creator profile. You may not upload or claim content you do
          not have rights to, or that infringes third-party intellectual property.
        </p>
      </>
    ),
  },
  {
    id: 'claims',
    title: '5. Upload, claims & catalog',
    body: (
      <>
        <p>
          Direct uploads enter your catalog as drafts until you complete provenance details and
          publish. You must only upload audio you have the right to distribute on Wave.
        </p>
        <p>
          Unclaimed partner tracks may appear in a creator claim inbox. Submitting a claim does not
          guarantee verification. Wave may attribute tracks to partner creators, verify your claim,
          or mark a claim as contested based on our rules and available evidence.
        </p>
        <p>
          Publishing moves a track into the listener catalog subject to platform rules. We may
          remove, unpublish, or restrict tracks that violate these Terms or applicable law.
        </p>
      </>
    ),
  },
  {
    id: 'commissions',
    title: '6. Commissions, voting & boosts',
    body: (
      <>
        <p>
          Commission campaigns allow listeners to vote on shortlists and, where enabled, purchase
          boosts that affect campaign weighting. Campaign outcomes are determined by Wave&apos;s
          published rules and admin workflows.
        </p>
        <p>
          Paid boosts are processed through our payment provider (e.g. Stripe or a development stub).
          Boost purchases are generally non-refundable except where required by law or explicitly
          stated at checkout. Chargebacks or abuse may result in account suspension.
        </p>
      </>
    ),
  },
  {
    id: 'payouts',
    title: '7. Creator payouts',
    body: (
      <>
        <p>
          Creator payout balances are shown in the studio ledger (pending, payable, paid, held, or
          refunded states). Actual payout timing and methods depend on your region, tax status, and
          Wave&apos;s payout program requirements.
        </p>
        <p>
          We may withhold or reverse payouts in cases of fraud, chargebacks, rights disputes, or
          violations of these Terms.
        </p>
      </>
    ),
  },
  {
    id: 'acceptable-use',
    title: '8. Acceptable use',
    body: (
      <>
        <p>You agree not to:</p>
        <ul>
          <li>Manipulate charts, saves, ratings, or commission votes through bots or fake accounts</li>
          <li>Scrape, reverse engineer, or overload the Service without permission</li>
          <li>Harass other users or impersonate artists, creators, or Wave staff</li>
          <li>Circumvent access controls, DRM, or playback limits</li>
          <li>Use the Service for unlawful content or activity</li>
        </ul>
      </>
    ),
  },
  {
    id: 'ip',
    title: '9. Intellectual property',
    body: (
      <>
        <p>
          Wave and its branding, software, and design are owned by us or our licensors. These Terms
          do not transfer ownership of the Service to you.
        </p>
        <p>
          You retain rights in content you lawfully control. By publishing on Wave, you grant us a
          non-exclusive license to host, stream, display, and promote that content within the Service
          and related marketing, solely to operate Wave.
        </p>
      </>
    ),
  },
  {
    id: 'disclaimers',
    title: '10. Disclaimers & liability',
    body: (
      <>
        <p>
          THE SERVICE IS PROVIDED &quot;AS IS&quot; WITHOUT WARRANTIES OF ANY KIND. WE DO NOT GUARANTEE
          UNINTERRUPTED STREAMING, CHART ACCURACY, OR CAMPAIGN OUTCOMES.
        </p>
        <p>
          TO THE MAXIMUM EXTENT PERMITTED BY LAW, WAVE WILL NOT BE LIABLE FOR INDIRECT, INCIDENTAL,
          SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES ARISING FROM YOUR USE OF THE SERVICE.
        </p>
      </>
    ),
  },
  {
    id: 'termination',
    title: '11. Termination',
    body: (
      <p>
        You may stop using Wave at any time. We may suspend or terminate access if you violate these
        Terms, create risk for other users, or where required by law. Sections that by nature should
        survive termination (including intellectual property, disclaimers, and limitations of
        liability) will survive.
      </p>
    ),
  },
  {
    id: 'contact',
    title: '12. Contact',
    body: (
      <p>
        For questions about these Terms, contact{' '}
        <a href="mailto:legal@wave.audio">legal@wave.audio</a>.
      </p>
    ),
  },
];

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: 'overview',
    title: '1. Overview',
    body: (
      <>
        <p>
          This Privacy Policy explains how Wave (&quot;we&quot;, &quot;us&quot;) collects, uses, and shares
          information when you use our listener app, creator studio, and related services.
        </p>
        <p>
          By registering or using Wave, you agree to this policy. Please also read our{' '}
          <a href="/terms">Terms of Service</a>.
        </p>
      </>
    ),
  },
  {
    id: 'data-we-collect',
    title: '2. Information we collect',
    body: (
      <>
        <p>
          <strong>Account information.</strong> When you sign up through Clerk, we receive identifiers
          such as your Clerk user ID, email address, and display name. We store a corresponding Wave
          user record in our database.
        </p>
        <p>
          <strong>Profile & creator data.</strong> If you activate a creator profile, we store bio,
          day job / headline, and role assignments (e.g. Listener, Creator).
        </p>
        <p>
          <strong>Listening activity.</strong> We collect playback session data and progress events to
          count plays, power charts, and improve recommendations. This may include track IDs, session
          IDs, timestamps, and listen progress.
        </p>
        <p>
          <strong>Library interactions.</strong> Saves, follows, and ratings you submit are stored
          and linked to your account.
        </p>
        <p>
          <strong>Commission activity.</strong> Votes, boosts, and related campaign interactions are
          logged for campaign integrity and billing.
        </p>
        <p>
          <strong>Creator, upload & claims data.</strong> Audio uploads, claim submissions,
          attributed tracks, publish actions, payout ledger entries, and studio analytics are
          processed as part of the creator program.
        </p>
        <p>
          <strong>Technical data.</strong> Our servers and providers may log IP addresses, browser
          type, device information, and error diagnostics for security and reliability.
        </p>
      </>
    ),
  },
  {
    id: 'how-we-use',
    title: '3. How we use information',
    body: (
      <>
        <p>We use information to:</p>
        <ul>
          <li>Provide authentication, profiles, and role-based access</li>
          <li>Stream audio, maintain queues, and record eligible plays</li>
          <li>Operate charts, saves, follows, and ratings</li>
          <li>Run commission campaigns, voting, and paid boosts</li>
          <li>Calculate creator payouts and prevent fraud</li>
          <li>Respond to support requests and enforce our Terms</li>
          <li>Improve and secure the Service</li>
        </ul>
      </>
    ),
  },
  {
    id: 'sharing',
    title: '4. How we share information',
    body: (
      <>
        <p>We may share information with:</p>
        <ul>
          <li>
            <strong>Service providers</strong> such as Clerk (auth), payment processors (e.g. Stripe),
            and hosting/database providers that help us operate Wave
          </li>
          <li>
            <strong>Partner studios</strong> when needed to verify claims or attribute ingested tracks
          </li>
          <li>
            <strong>Other users</strong> through public catalog, creator profiles, charts, and
            commission surfaces
          </li>
          <li>
            <strong>Authorities</strong> when required by law or to protect rights, safety, and
            security
          </li>
        </ul>
        <p>We do not sell your personal information.</p>
      </>
    ),
  },
  {
    id: 'cookies',
    title: '5. Cookies & local storage',
    body: (
      <>
        <p>
          Clerk and our web app use cookies and similar technologies for sign-in sessions, security,
          and preferences. Playback features may use browser storage for queue state.
        </p>
        <p>
          You can control cookies through your browser settings, but some features may not work
          without essential cookies.
        </p>
      </>
    ),
  },
  {
    id: 'retention',
    title: '6. Data retention',
    body: (
      <p>
        We retain account and activity data for as long as your account is active or as needed to
        provide the Service, comply with legal obligations, resolve disputes, and enforce
        agreements. Aggregated or de-identified data may be kept longer for analytics.
      </p>
    ),
  },
  {
    id: 'security',
    title: '7. Security',
    body: (
      <p>
        We use administrative, technical, and organizational measures to protect information,
        including authenticated API access and industry-standard providers. No method of transmission
        or storage is 100% secure.
      </p>
    ),
  },
  {
    id: 'your-rights',
    title: '8. Your choices & rights',
    body: (
      <>
        <p>
          You may update account details through Clerk and creator profile fields in Wave. Depending
          on your location, you may have rights to access, correct, delete, or export personal data,
          or object to certain processing.
        </p>
        <p>
          To exercise privacy rights, contact{' '}
          <a href="mailto:privacy@wave.audio">privacy@wave.audio</a>. We may need to verify your
          identity before fulfilling a request.
        </p>
      </>
    ),
  },
  {
    id: 'children',
    title: '9. Children',
    body: (
      <p>
        Wave is not directed to children under 13. We do not knowingly collect personal information
        from children under 13. If you believe a child has provided us data, contact us to request
        deletion.
      </p>
    ),
  },
  {
    id: 'international',
    title: '10. International users',
    body: (
      <p>
        If you access Wave from outside your home country, your information may be processed in
        jurisdictions where we or our providers operate. Those locations may have different data
        protection laws than your own.
      </p>
    ),
  },
  {
    id: 'changes',
    title: '11. Changes to this policy',
    body: (
      <p>
        We may update this Privacy Policy from time to time. We will post the revised version on
        this page and update the &quot;Last updated&quot; date. Continued use after changes means you accept
        the updated policy.
      </p>
    ),
  },
  {
    id: 'contact',
    title: '12. Contact',
    body: (
      <p>
        Privacy questions: <a href="mailto:privacy@wave.audio">privacy@wave.audio</a>
      </p>
    ),
  },
];
