
## PingMe — Architecture

Start at `index.html` for the public flow and `admin.html` for administration. Inspect assets under `assets/`. Trace requests to the separately deployed API before changing response handling.

## Change boundaries

Protect contact details, location and tag identifiers. Preserve customer access and admin SSO. For an API change record the request fields, authorization check and response expected by both old and new clients.
