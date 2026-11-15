---
title: "Login: unregistered-email prompt"
status: shipped
created: 2026-09-07
updated: 2026-11-15
branch: –
commits: [cd7d38d]
migrations: ["008"]
---

# Login: unregistered-email prompt

> Backfilled 2026-11-15 from the session of 2026-09-13. Less detail survives for this one than for the others.

## Summary
Many customers tried to log in without having created an account. When a login
fails and the email doesn't exist, the login page and the inline `AuthGateStep` in
the booking wizard now show a "create account" prompt instead of the generic
"wrong email or password" error.

## Data / SQL
- **008:** `email_exists` RPC (returns a boolean only), called from
  `actions/auth/checkEmailExists.ts` **after** a failed login.

## Affected code
`components/login-form.tsx`, `components/booking/AuthGateStep.tsx`,
`components/booking/GuestBookingSummary.tsx`, `components/sign-up-form.tsx`,
`app/(auth)/registrering/page.tsx`.

## Decisions
- 2026-09-13 – After creating an account inline, the user ends up logged in on Min side
  and must complete their profile and add cats before booking. The booking itself then starts from the authed flow.

## Known issues
- 2026-09-13 – Reported: the correct email with the wrong password showed the
  "account not found" popup. Check that this is fixed before relying on the prompt.

## Changelog
- 2026-09-13 – shipped (`cd7d38d`)
