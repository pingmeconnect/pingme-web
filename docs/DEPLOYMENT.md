
## PingMe — Deployment

## Local checks

Run `python3 -m http.server 8080 --bind 127.0.0.1` from the root. Inspect endpoints before opening `/` and `/admin.html`. Mock remote requests first.

## Release

Verify the Pages production branch, output directory and API compatibility. Record the previous Pages deployment and API version. Roll back the changed component separately.

1. Record the source SHA, destination and last working release. Check automatic build triggers before pushing.
2. In a test environment, run this acceptance check. Scan a synthetic tag and verify the intended contact view, scan count and authorization for history.
3. Check direct access, SSO and logout with isolated test sessions. Keep live sessions untouched.
4. If checks regress, restore the last compatible release. Handle data changes separately using [recovery guidance](BACKUP.md).
