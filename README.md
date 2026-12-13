# Subwares Solutions website (Cloudflare Worker + D1)

Public site (server-rendered, fast, SEO friendly) plus an owner dashboard at `/admin`.
Edit text, services, products, projects, courses, team, FAQs, menu, colours and images without touching code.
Changes stay as drafts until you press **Publish**. Every publish is saved and can be restored.

Database: Cloudflare D1 only. No Supabase, no R2. Email: Resend.

## Deploy (about 10 minutes)
1. `npm install`
2. `npx wrangler login`
3. `npx wrangler d1 create subwares-home` and paste the printed `database_id` into `wrangler.toml`
4. Secrets (each command asks you to paste the value):
   - `npx wrangler secret put JWT_SECRET` (any long random text)
   - `npx wrangler secret put SETUP_CODE` (a private code, used once to create the owner)
   - `npx wrangler secret put RESEND_API_KEY`
   - `npx wrangler secret put MAIL_FROM` (value: `Subwares <no-reply@subwares.com>`)
5. `npx wrangler deploy`
6. Cloudflare dashboard > Workers & Pages > subwares-home > Settings > Domains & Routes > add `subwares.com` and `www.subwares.com`.
7. Open `https://subwares.com/admin/`, enter the setup code, create the owner account.
8. Dashboard > Settings: fill email, phone, WhatsApp, "send new enquiries to".

Tables are created and filled with starter content automatically on the first visit.

## Roles
owner: everything, users, custom CSS. admin: edit and publish. editor: save drafts only.

## Tests
`npm test` (API) and `node test/e2e.mjs` (browser, needs Playwright).
# trigger rebuild 
