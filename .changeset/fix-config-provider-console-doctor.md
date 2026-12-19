---
"@adonis-agora/media": patch
---

Resolve configProviders in console/doctor reads: `config/media.ts`, `config/media_dashboard.ts` and `config/drive.ts` exported as a `configProvider` are resolved before the console service builds its settings and before the doctor checks run.
