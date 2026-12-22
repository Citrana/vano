# Assisted shops

Last updated: 2026-12-22. The rules are in CLAUDE.md "Assisted shops"; this is the walkthrough.

## Flows

1. **Create for a new seller.** Admin Shops page → "Create assisted shop". The dialog checks first
   (`admin.assistedShops.preview`) and shows the same error the creation would give. Creating makes a
   placeholder account, the shop (`assistedState: unclaimed`, public, Pro trial) and a 7-day claim link,
   emailed and shown once. The admin manages the shop in support mode until the seller claims it.
2. **Claim.** `/claim/<token>` → sign up (email code) or sign in with the same address → "Take over".
   The shop moves to that account, the trial restarts, support access ends.
3. **Create for an existing account.** Hidden draft under the account, notification + email. The owner
   reviews it at `/onboarding/offer`: accept (live, trial restarts) or decline (deleted). Nobody answers
   for 14 days → deleted.
4. **Existing shop.** The owner turns on "Let Shopvano help me" in Shop settings: 7 days, off at any time.
5. **Support mode.** Admin shop drawer → "Open in support mode" (also needs the shop to allow it). The
   seller pages show that shop with the Shopvano support banner. Exit from the banner.

## Limits and safety

- One shop owned per user; suspended / unconfirmed accounts are refused.
- Support never has plan, billing or team permissions and never changes the name, link or WhatsApp number later.
- Every support write is in the shop's Activity as "Shopvano support"; the owner is notified once a day;
  admin enter / exit / create / claim actions are in the admin audit log.
- No team seat is used.
- Trial: starts at creation, restarts when the owner claims or accepts.
