# PingMe contributor instructions

- Read README.md and docs/ARCHITECTURE.md. Check the current branch, local changes and release target before editing.
- Protect contact details, location and tag identifiers. Preserve customer access and admin SSO.
- Limit edits to this task. Use synthetic fixtures and sandbox endpoints. Never commit credentials, production exports or personal details.
- Scan a synthetic tag and verify the intended contact view, scan count and authorization for history.
- Report changed paths, checks run and skipped, risks and rollback. Treat publishing, DNS changes and database writes as separate operations requiring explicit scope.
