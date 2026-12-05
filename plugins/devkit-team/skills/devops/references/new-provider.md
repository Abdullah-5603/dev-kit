# Onboarding a new third-party provider

Auth/identity, file storage, AI/LLM, payments, messaging (email, SMS, push), analytics — anything
that receives data from the app or that the app depends on at run time.

**Never fast-track or express-lane it.** Full lifecycle, including architecture review.

## Checklist (all in the issue or its ADR before development starts)

- [ ] **Architecture review** by the solutions architect; alternatives considered
- [ ] **ADR** when the provider receives user data (what data, why, where it is processed and stored)
- [ ] **Data processing note:** fields sent, retention at the provider, region, sub-processors,
      deletion on account erasure, terms/DPA reviewed by the owner
- [ ] **Feature flag / kill-switch:** the integration can be turned off without a deploy, and the app
      degrades gracefully (clear message, no crash) when it is off
- [ ] **Secrets:** keys server-side only; env var four-place rule; least-privilege key scopes;
      rotation procedure written down
- [ ] **Rate limits and cost:** provider limits known; our own limit or quota in front of any call a
      user can trigger repeatedly; cost alarm if usage is billed
- [ ] **Failure mode:** timeouts on every call, retries with backoff only for idempotent calls,
      what the user sees when the provider is down
- [ ] **Webhooks/callbacks:** signature verified, replay-protected, idempotent handling
- [ ] **Tests:** the provider is faked in unit/integration tests; one documented manual or sandbox check
- [ ] **Operator steps:** account creation, domain verification, keys per environment — recorded in
      `## Operator actions` and the release ops ledger
- [ ] **Docs:** env reference, the integration's own page (purpose, owner, kill-switch, contacts)

## Kill-switch test
Turn the flag off in a non-production environment and confirm: no calls leave the app, the UI
explains the feature is unavailable, and nothing else breaks.
