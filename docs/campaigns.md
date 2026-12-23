# Campaign emails (admin "Send email")

Last updated: 2026-12-22

How admins email sellers, and how it stays inside the sending limit.

## Flow
1. **Audience**: one person, hand-picked people (up to 200), or a segment (plan, trial status, shops with no products, no sign-in for N days, country, city, shop language). Only verified, active accounts; a segment targets shop owners.
2. **Message**: subject + blocks (text, image, button), English required and French optional.
3. **Preview** (phone / computer width, per language) and **Send a test to me** (own address only, `[Test]` prefix).
4. **Send now** (confirm with the exact count) or **Schedule** (up to 60 days ahead).

## Types
| Type | Unsubscribe link | Skips unsubscribed people |
|---|---|---|
| `marketing` (offers and news) | yes | yes |
| `tips` | yes | yes |
| `notice` (service notice) | no | no |

Account emails are separate and never affected.

## Sending
- Audience is frozen into `campaignRecipients` at start; each recipient is re-checked at send time (suspended, unsubscribed, unverified are skipped, with a reason).
- `campaignJobs.tick`: 5 emails a minute, from 08:00 UTC. Budget per UTC day = daily limit (admin-set, default 100, Resend free) − 15 (codes / welcome emails) − trial reminders sent today − campaign emails sent today. When it is used up the next tick waits for the next 08:00 UTC window, so a big audience takes several days.
- Hourly `campaignJobs.sweep`: starts due scheduled campaigns, restarts a chain with no tick for 10 minutes.
- Status: `queued` → `sent` (handed to the provider, which retries) → `failed` (gave up). `skipped` / `cancelled` have no email. Opens and inbox delivery need Resend webhooks: not built.

## Unsubscribe
`/unsubscribe/<userId>.<type>.<hmac>` signed with `UNSUBSCRIBE_SECRET`; opening it changes nothing, the button does. Sellers can also switch each type in Settings → "Emails from Shopvano". Once emails went out, never change the secret.

## Limits
`convex/lib/campaigns/rules.ts`: subject 150, text block 4000, 12 blocks, 200 picked people, 1000 recipients per campaign, 60 days to schedule.

## Change log
- 2026-12-22: first version (admin campaigns, opt-out, daily budget).
