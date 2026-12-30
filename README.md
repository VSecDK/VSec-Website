# VSec Website

The official website for **VSec** — a Danish non-profit information security community for professionals and enthusiasts.

> Building security together.

**Live:** [vsec.dk](https://vsec.dk) · **Discord:** [discord.gg/vsec](https://discord.gg/vsec)

---

## Tech stack

| Layer | Technology |
|---|---|
| Framework | [Astro](https://astro.build) v7 (static output) |
| Styling | [Tailwind CSS](https://tailwindcss.com) v4 with custom design tokens |
| Content | Astro Content Collections (Markdown + Zod schemas) |
| Hosting | Cloudflare Pages (auto-deploy on push to `main`) |
| Fonts | IBM Plex Mono + IBM Plex Sans (self-hosted via `@fontsource`) |

---

## Project structure

```
src/
├── content/           # All site content (Markdown files)
│   ├── posts/         # Blog posts and articles
│   ├── events/        # Meetups, CTFs, workshops, conferences
│   ├── members/       # Verified community members
│   ├── communities/   # Partner and related communities
│   ├── sponsors/      # Sponsors by tier (gold/silver/bronze)
│   ├── learning/      # Learning resources, CTF platforms, courses
│   ├── incidents/     # Danish cybersecurity incidents
│   └── jobs/          # Cyber security job listings (Denmark)
├── content.config.ts  # Zod schemas for all collections
├── assets/            # Images processed by Astro's image pipeline
├── pages/             # Astro page routes
├── layouts/           # Page layout components
├── components/        # Reusable UI components
├── lib/               # Utility functions
└── styles/            # Global CSS and design tokens
public/                # Static assets (images, favicons)
workers/
└── vsec-job-fetcher/  # Cloudflare Worker behind /jobs (self-contained)
```

---

## Content collections

| Collection | Description | Key fields |
|---|---|---|
| `posts` | Community articles and write-ups | title, author, date, tags |
| `events` | Upcoming and past events | date, location, type, link |
| `members` | Verified VSec members | handle, roles, verified, discord/github |
| `communities` | External security communities | link, tags, featured |
| `sponsors` | Financial supporters | tier (gold/silver/bronze), website |

There is no `projects` collection — `/projects` is generated from the GitHub API
at build time. Set `GITHUB_TOKEN` in the build environment to avoid the
unauthenticated 60 requests/hour limit.
| `learning` | Curated learning resources | category, link, featured |
| `incidents` | Danish cybersecurity incidents | company, sector, actor, date, type |
| `jobs` | Security job listings in Denmark | title, company, location, category, level, applyUrl, postedAt |

Job listings expire on their own: `closesAt` if the advert names one, otherwise 60 days
after `postedAt`. The listing page hides an expired role, and the fetcher Worker opens a
pull request removing the file 30 days later.

Incident `type` values currently in use: `ransomware`, `ddos`, `dataleak`, `hacking`, `supply-chain`, `ics`, `unknown`.

Incident dates default to day precision. Set `datePrecision: month` when only the
month is supported, or `datePrecision: unknown` when even the month is
unverified. The required `date` still provides a sorting placeholder; it must
not be treated as an established day in either case. Use `dateLabel` to explain
an approximate date or identify a disclosure or claim-observation date. RSS
retains these incidents but omits `pubDate` when day precision is unsupported.

---

## Getting started

**Prerequisites:** Node.js 18+

```bash
# Install dependencies
npm install

# Start dev server at http://localhost:4321
npm run dev

# Build for production
# (validates content, regenerates security.txt, caches avatars/logos, then builds)
npm run build

# Preview production build
npm run preview
```

---

## Contributing content

All content lives as Markdown files inside `src/content/`. Adding or editing content is a pull request away — no code required.

### Adding a blog post

Create `src/content/posts/YYYY-MM-DD-your-title.md`:

```markdown
---
title: "Your Post Title"
description: "A short description shown in listings."
author: "yourhandle"
date: 2026-01-15
tags: ["ctf", "web"]
readingTime: "5 min"
---

Your content here...
```

### Adding an event

Create `src/content/events/YYYY-MM-DD-event-name.md`:

```markdown
---
title: "VSec Meetup #12"
description: "Monthly meetup in Copenhagen."
date: 2026-04-01
location: "Copenhagen"
type: meetup        # meetup | ctf | workshop | conference
link: "https://..."
linkLabel: "Details" # optional; defaults to "Register"
---
```

Events remain upcoming through their listed calendar date in Europe/Copenhagen.
The browser updates existing events automatically, including in an open tab;
adding or editing event content still requires a new build. Without JavaScript,
the displayed status reflects the last build.

### Adding a job listing

Create `src/content/jobs/YYYY-MM-DD-company-role.md` — the date must match `postedAt`.
`src/content/jobs/TEMPLATE.md.example` has every field with its allowed values:

```markdown
---
title: "Senior Application Security Engineer"
company: "Example A/S"
description: "One or two sentences shown in the listing."
location: "Copenhagen"
category: appsec        # appsec | offensive | defensive | incident-response | cti | grc
                        # | iam | cloud | ot-ics | architecture | leadership | other
level: senior           # student | junior | mid | senior | lead | management
employment: full-time   # full-time | part-time | contract | internship | student-job
workMode: hybrid        # onsite | hybrid | remote
applyUrl: "https://example.dk/careers/appsec-engineer"
postedAt: 2026-09-21
closesAt: 2026-10-21    # optional
lang: en                # en | da
---
```

### Adding a member

Create `src/content/members/yourhandle.md`:

```markdown
---
name: "Your Name"
handle: "yourhandle"
bio: "Short bio."
roles: ["red team", "ctf"]
verified: true
github: "yourgithub"
---
```

---

## Companion services

The following Cloudflare Workers run as standalone services and interact with this repository via the GitHub API:

| Worker | Schedule | Description |
|---|---|---|
| `vsec-event-fetcher` | Monday 08:00 UTC | Searches for upcoming Danish security events and opens a PR |
| `vsec-newsletter-generator` | Monday 09:00 UTC | Generates a weekly newsletter post using Cloudflare AI |
| [`vsec-job-fetcher`](workers/vsec-job-fetcher) | Monday 07:00 UTC | Collects Danish security job adverts and opens a PR; also serves the Discord commands and the public submission API for `/jobs` |

`vsec-job-fetcher` lives in this repository under `workers/` and is self-contained — copy
the folder to the workers repository if you would rather keep all Workers together. See
its [README](workers/vsec-job-fetcher/README.md) for setup, the API contract and the
guardrails. Nothing it does publishes directly: every path ends in a draft pull request.

Each worker requires a GitHub fine-grained PAT with **Contents (R/W)** and **Pull requests (W)** permissions on this repository, stored as a `GITHUB_TOKEN` secret in Cloudflare.

---

## Design system

The site uses CSS custom properties for theming, exposed as Tailwind utilities:

| Token | Usage |
|---|---|
| `bg-bg-base` | Page background |
| `bg-bg-surface` | Card surfaces |
| `bg-bg-elevated` | Elevated elements |
| `text-text-primary` | Primary text |
| `text-text-secondary` | Body text |
| `text-text-muted` | Labels and metadata |
| `text-accent` | Brand accent color |
| `border-border` | Default borders |

Dark and light themes are supported via `data-theme` on `<html>`, toggled by the `ThemeToggle` component.

---

## Deployment

The site deploys automatically to **Cloudflare Pages** on every push to `main`. No manual steps required.

To deploy manually:

```bash
npm run build
# then upload dist/ to Cloudflare Pages
```

---

## Security

Content under `src/content/` arrives by pull request and is treated as untrusted input:

- Markdown is rendered with raw HTML stripped and URL schemes allowlisted (`src/lib/markdown.ts`).
- Content schemas reject non-`http(s)` URLs and constrain handles used to build paths (`src/content.config.ts`).
- The build fetchers validate filenames, content types, and response sizes before writing anything.
- `public/_headers` ships a Content-Security-Policy with no `unsafe-inline`; the build must stay free
  of inline `<script>` and `<style>` for it to hold.

Vulnerability reports: see [`/security-policy`](https://vsec.dk/security-policy) or
[`/.well-known/security.txt`](https://vsec.dk/.well-known/security.txt).

---

## License

Content contributed to this repository (posts, event listings, member profiles) is the property of their respective authors. The site source code is licensed under [MIT](LICENSE).
