# SwiftChat — omnichannel inbox, CRM and automation

Thank you for your purchase. The full documentation is in **`docs/index.html`** — open it
in your browser. This file is the five-minute version.

## Requirements

- Node.js 20 or newer (22 LTS recommended)
- A Supabase project (free tier is fine to start)

## Quick start

```bash
npm install
npx supabase login
npx supabase link --project-ref <YOUR_PROJECT_REF>
npm run db:push            # creates every table, policy and function
cp .env.example .env       # then fill in the five Supabase values (see docs)
npm run dev                # http://localhost:5173 → the setup wizard opens
```

The setup wizard creates your Super Admin account, platform name, logo, email and
currency, then locks itself.

## Going live

`npm run build` produces the production build. The docs cover Cloudflare Workers,
Netlify, Vercel, Docker / VPS and cPanel step by step (**Set up & deploy → Hosting**),
plus the background jobs and the launch checklist.

## What is in this package

| Folder | Contents |
|---|---|
| `src/` | The web app (TanStack Start + React + Tailwind) |
| `supabase/` | Database migrations and edge functions |
| `public/` | Static assets, PWA icons and service workers |
| `docs/` | Buyer documentation (`index.html`), changelog and support |
| `qr-worker/` | Optional WhatsApp QR worker (no Cloud API needed) |
| `scripts/` | Build, deploy, database and i18n helper scripts |
| `deploy/nginx/` | Example nginx config for Docker / VPS hosting |
| `mobile/` | The native Android + iOS app (Expo / React Native) |

The native app ships inside `mobile/` as its own Expo project with its own
`package.json`: run `npm install` there, put your Supabase URL, anon key and API base
URL into `mobile/app.json` (`expo.extra`), and your own application id into
`expo.ios.bundleIdentifier` / `expo.android.package`. Build with EAS —
`npx eas build --platform android --profile preview` gives an installable test APK.
See `mobile/README.md` for the full walkthrough.

## Support

See `docs/support.html` for how to open a ticket. Please include your purchase code.
