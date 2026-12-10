<script lang="ts">
  import "./styles/Terms.css";
</script>

<svelte:head>
  <title>Terms and Conditions | Freebin and CBT</title>
  <meta
    name="description"
    content="Terms and Conditions for Freebin and Cross Browser Test (CBT): fair use, authorized testing, prohibited activity, and responsibility for your data."
  />
</svelte:head>
<div data-view="Terms">
  <main class="terms">
    <header>
      <p class="eyebrow">EFFECTIVE DECEMBER 10, 2026</p>
      <h1>Terms and Conditions</h1>
      <p>
        These terms apply to Freebin and Cross Browser Test (CBT), operated by
        Corridora, including their hosted websites, APIs, request capture,
        browser testing, reports, and related services (the “services”). By using
        either service, you agree to these terms. If you act for an organization,
        you must have authority to accept these terms on its behalf.
      </p>
    </header>

    <section>
      <h2>1. Use the services responsibly</h2>
      <p>
        Freebin helps you inspect HTTP requests and debug webhooks and integrations.
        CBT helps you test browser behavior and website performance. Use them for
        lawful development, debugging, testing, and learning, with systems and data
        you own or have permission to use. You must have authorization for the
        targets, accounts, credentials, requests, and test actions you submit.
        A publicly accessible URL does not by itself grant permission to probe,
        attack, or overload a system.
      </p>
      <p>
        You are responsible for activity under your account and API keys, including
        automated clients and agents acting for you. Protect your credentials and
        do not use another person’s account, bins, reports, or data without permission.
      </p>
    </section>

    <section>
      <h2>2. Fair use and shared resources</h2>
      <p>
        Keep request volume, test frequency, concurrency, storage, and browser
        execution reasonable for your plan and the shared service. Follow published
        quotas, rate limits, retention limits, and operational restrictions. Free
        access does not mean unlimited use. Automation is welcome within these rules.
      </p>
      <ul>
        <li>Do not bypass limits, queues, access controls, or abuse protections, including by rotating accounts, keys, or addresses.</li>
        <li>Do not generate excessive or sustained traffic that degrades the services or another user’s access.</li>
        <li>Do not use the services for load testing or stress testing without Corridora’s prior written permission and authorization from the target operator.</li>
        <li>Do not use the services as a general-purpose proxy, bulk traffic relay, file host, cryptocurrency miner, or unrelated computing service.</li>
      </ul>
      <p>
        We may adjust limits or throttle workloads to protect availability and keep
        access fair. Current product documentation and plan information describe
        the applicable allowances; features and allowances may change.
      </p>
    </section>

    <section>
      <h2>3. No harmful, illegal, or illicit activity</h2>
      <p>
        You must not use either service to carry out, facilitate, promote, or
        conceal illegal or illicit activity, or to harm people, organizations,
        systems, or data. Prohibited uses include:
      </p>
      <ul>
        <li>Unauthorized access, vulnerability exploitation, credential theft, data exfiltration, or testing outside the permission you have been given.</li>
        <li>Malware distribution, phishing, fraud, scams, spam, or impersonation.</li>
        <li>Denial-of-service attacks, destructive requests or scripts, interference with infrastructure, or deliberate disruption of another service.</li>
        <li>Harassment, threats, stalking, exploitation, or other abuse of people.</li>
        <li>Collecting, transmitting, or sharing data without permission, or violating privacy, intellectual-property rights, or applicable law.</li>
        <li>Hosting or sharing unlawful content, stolen credentials, or material that enables abuse.</li>
      </ul>
      <p>
        These rules apply to captured requests, replay and forwarding destinations,
        test URLs, scripts, headers, cookies, uploaded artifacts, and shared reports.
        Stop activity that causes unexpected harm or exposes data you are not
        authorized to access.
      </p>
    </section>

    <section>
      <h2>4. Your data and public sharing</h2>
      <p>
        Use synthetic or non-sensitive test data whenever possible. Do not submit
        passwords, production secrets, payment details, health information,
        government identifiers, or other sensitive or regulated data. These
        services are not a secret manager, production data store, evidence archive,
        or safety-critical system. Redaction is best-effort and may miss secrets
        or personal information.
      </p>
      <p>
        Freebin’s canonical demo bin is public. Retained demo requests, including
        paths, query parameters, headers after redaction, bodies, timestamps, and
        bin names, may appear in its shared public history. Source IP addresses
        are not shown publicly. Registered bins are private by default, subject to
        workspace permissions and any sharing you enable.
      </p>
      <p>
        CBT artifacts can contain URLs, page content, screenshots, recordings,
        network requests, headers, cookies, and console output. Review captures
        before sharing. Public demo content and reports you make public can be
        viewed by others; anyone with a public sharing link may access its content.
        Revoking a link or deleting an item cannot recall copies already downloaded.
      </p>
    </section>

    <section>
      <h2>5. Ownership and permission to operate</h2>
      <p>
        You retain ownership of your content and must have the rights and permissions
        needed to submit it. You give Corridora the limited permission needed to
        receive, process, execute authorized tests, store, redact, display, export,
        and delete your content to operate the services. This includes displaying
        public demo content and content you choose to share to its intended audience.
      </p>
    </section>

    <section>
      <h2>6. Retention and availability</h2>
      <p>
        Keep your own copies of anything you need. Captures and reports are subject
        to retention and storage limits; older data may be evicted when limits are
        reached. Deleted or evicted data may not be recoverable. Features may be
        changed, paused, or discontinued. The services are provided “as is” and
        “as available,” without guarantees of uptime, durability, support, or
        complete or accurate test results.
      </p>
    </section>

    <section>
      <h2>7. Enforcement</h2>
      <p>
        We may investigate suspected misuse, block requests or test destinations,
        cancel jobs, remove content, revoke keys or sharing links, and limit,
        suspend, or terminate access when reasonably necessary to enforce these
        terms, respond to legal obligations, or protect users, third parties, and
        infrastructure. Serious abuse or urgent risks may require action without
        prior notice. Do not evade a restriction or suspension.
      </p>
    </section>

    <section>
      <h2>8. Disclaimers and liability</h2>
      <p>
        To the extent permitted by applicable law, Corridora disclaims warranties
        of merchantability, fitness for a particular purpose, non-infringement,
        security, and data preservation. To that extent, Corridora is not liable
        for indirect or consequential loss, lost profits, lost data, service
        interruption, or disclosure resulting from content you submit to public
        demos or choose to share. Nothing in these terms excludes liability or
        rights that cannot lawfully be excluded.
      </p>
    </section>

    <section>
      <h2>9. Changes to these terms</h2>
      <p>
        We may update these terms as the services evolve. The effective date above
        identifies the current version. We will post updates here and provide any
        additional notice required by applicable law. Continuing to use the services
        after updated terms take effect means you accept them. Stop using the
        services if you do not agree.
      </p>
    </section>

    <section>
      <h2>10. Questions and abuse reports</h2>
      <p>
        For questions or abuse reports about either service, use the contact and
        reporting options in the
        <a href="https://github.com/corridora/freebin">Freebin source repository</a>.
        Do not include credentials, private captures, or personal information in
        public issues. Send sensitive security reports privately to
        <a href="mailto:security@corridora.com">security@corridora.com</a>.
      </p>
    </section>

    <p class="closing">
      Use Freebin and CBT fairly, test only with permission, and do no harm.
      Illegal, illicit, and abusive activity is prohibited.
    </p>
  </main>
</div>
