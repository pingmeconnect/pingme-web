# pingme-web
PingMe — Privacy-first QR code smart tag frontend (pingmeconnect.in)

## Developer guide

QR smart tags, scans and customer administration. Cloudflare Pages with a separate API.

Run `python3 -m http.server 8080 --bind 127.0.0.1` from the root. Inspect endpoints before opening `/` and `/admin.html`. Mock remote requests first.

Read [AGENTS.md](AGENTS.md) before editing. Use the [handover checklist](docs/HANDOVER.md) for a new contributor.

- [Architecture](docs/ARCHITECTURE.md)
- [Database](docs/DATABASE.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Backup](docs/BACKUP.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Handover](docs/HANDOVER.md)
