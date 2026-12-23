# Deploying Shopvano to production

Production = **Convex** (backend, its own `prod` deployment) + **Vercel** (the Next.js site)
+ **Namecheap** (DNS for `shopvano.com`) + **Resend** (email, domain verified).

Never put secret values in this file, in chat or in git. Type them yourself in your terminal
or in the Vercel / Convex dashboards. Use **Node 22+** for every `npx convex` command.

## 1. Convex production env vars

Convex functions read their own deployment's env vars, never `.env.local`. Dev and prod are
separate: prod starts empty.

| Variable | Value on prod | Notes |
|---|---|---|
| `JWT_PRIVATE_KEY`, `JWKS` | generated | Convex Auth signing keys, set by `npx @convex-dev/auth --prod` |
| `SITE_URL` | `https://shopvano.com` | links in emails; asked by the same command |
| `RESEND_API_KEY` | your production key | `npx convex env set --prod RESEND_API_KEY` |
| `EMAIL_FROM` | `Shopvano <hello@shopvano.com>` | domain verified in Resend |
| `UNSUBSCRIBE_SECRET` | a random string of 32+ characters | signs the unsubscribe links of marketing / tips emails (`openssl rand -hex 32`); without it (or `SITE_URL`) those campaigns cannot be sent. Never change it once emails went out: old links stop working |
| `EMAIL_REPLY_TO` | an inbox you read | optional |
| `CONTACT_EMAIL` | support address in email footers | optional, default `support@shopvano.com`; keep equal to `NEXT_PUBLIC_CONTACT_EMAIL` |

`CONVEX_SITE_URL` is set by Convex itself.

**Never set on prod:** `PAYMENTS_MOCK_ENABLED`, `VERIFICATION_TEST_MODE`, `PAYMENTS_PROVIDER=mock`
(unset provider = payments off, the billing page says "Talk to us").

```
npx @convex-dev/auth --prod
npx convex env set --prod RESEND_API_KEY <your production key>
npx convex env set --prod EMAIL_FROM "Shopvano <hello@shopvano.com>"
npx convex env set --prod EMAIL_REPLY_TO <your inbox>        # optional
npx convex env list --prod                                   # names only: check them
```

## 2. Vercel

- Import the GitHub repo. **Production Branch** (Settings → Git): `develop` for now, `main` later.
- **Node.js Version**: 22.x. **Build Command**: `npx convex deploy --cmd 'pnpm build'`.
- Environment variables (Production):
  - `CONVEX_DEPLOY_KEY`: the **production** deploy key (Convex dashboard → Settings → URL & Deploy Key)
  - `NEXT_PUBLIC_SITE_URL` = `https://shopvano.com`
  - `NEXT_PUBLIC_CONTACT_WHATSAPP`, `NEXT_PUBLIC_CONTACT_EMAIL`: optional
- `NEXT_PUBLIC_CONVEX_URL` is set automatically by `convex deploy` during the build.
- `CONVEX_STORAGE_ORIGIN` only if photos are served from a custom domain.

## 3. Domain (Namecheap → Vercel)

1. Vercel → Settings → Domains: add `shopvano.com` and `www.shopvano.com`; make one redirect to the other.
2. Namecheap → Domain List → Manage → Advanced DNS: add the records exactly as Vercel shows them
   (usually an `A` record for `@` and a `CNAME` for `www`). Delete Namecheap's default parking records.
3. Leave the Resend records (DKIM, `send`, `rsend`, DMARC) alone.
4. Wait for the green check in Vercel (minutes to hours). HTTPS is automatic.

## 4. Check it works

- `https://shopvano.com` loads over HTTPS.
- Sign up with an email that is not yours: the code arrives from `hello@shopvano.com`.
- Create a shop and open `shopvano.com/<slug>`; the share link and preview use `shopvano.com`.
- After the rename, run `npx convex run --prod migrations:brandRenameV1` once (renames stored plan texts) and check `EMAIL_FROM` reads `Shopvano <hello@shopvano.com>`.
- Convex dashboard → Logs (prod): no errors.

## Backups

`pnpm backup` saves the production data and files; see `docs/backup.md` (also how to restore).

## Localhost

The only non-test fallback is `src/lib/site.ts`, used when `NEXT_PUBLIC_SITE_URL` is unset.
Setting it in Vercel covers metadata, the sitemap, share links and the Open Graph image.
