
## PingMe — Handover

## First task

Start with [the local checks](DEPLOYMENT.md) and [architecture](ARCHITECTURE.md). Protect contact details, location and tag identifiers. Preserve customer access and admin SSO.

**Acceptance example** — Scan a synthetic tag and verify the intended contact view, scan count and authorization for history.

## Transfer checklist

- [ ] Record the ticket, desired behavior, source commit and deployed version. Guide baseline `3d9d794c`.
- [ ] Grant named access only to the required repository and test services. Keep account recovery and billing details in the private register.
- [ ] Identify the Cloudflare Pages with a separate API dependencies and check [data boundaries](DATABASE.md).
- [ ] Validate [backup and restore](BACKUP.md) before migration. Test independent access before disconnecting shared services.
- [ ] Return the diff, test results, known gaps, rollback target and next owner. Remove temporary grants after acceptance.

