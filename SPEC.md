# SplitCasa

**Last updated:** 2026-05-21
**Status:** confirmed

> SPEC.md is the central source of truth for this project. It is written in plain language so a non-programmer can read, change, and approve it. Every implementation slice should trace back to a line in this file. Keep it short. Add detail only when a real decision has been made.

## 1. What the app is

SplitCasa is a web app for 4 roommates who share an apartment and want to track shared variable expenses month by month.

Each roommate can add expenses, optionally attach receipt photos, record reimbursements, and see each person's monthly balance.

## 2. Who uses it

- **Primary users:** the 4 roommates in the apartment. They open the app to add shared expenses, check what is still owed, and record reimbursements.
- **House responsible:** one roommate has extra responsibility for inviting roommates, managing the apartment members, and closing a month when the accounts are settled.

## 3. Main device and usage context

- **Device:** desktop + mobile web.
- **When it is used:** on the phone when adding expenses or receipt photos quickly, and on phone or computer when checking monthly balances.
- **Connection:** always online.

## 4. Core features (current scope)

- A user can create or access the shared apartment account.
- The house responsible can invite the other roommates by email.
- A user can log in with email and password.
- A user can see a dashboard for the current month.
- A user can add an expense with amount, title, category, date, and custom split.
- A user can optionally attach a receipt photo to an expense.
- A new expense starts split equally between roommates, then can be adjusted person by person.
- A user can record a reimbursement between roommates.
- A user can see monthly balances per person.
- The house responsible can close a month manually.
- A user can view past closed months as history.

Out of scope right now:

- Notifications and reminders.
- Automatic reading of receipt photos.
- Statistics and charts.
- Automatic reimbursement suggestions such as "Luca pays Sara".
- Real payments inside the app.
- Rent tracking.
- Multi-apartment public product features.

## 5. Key user flows

### Flow: Invite roommates

1. The house responsible creates or opens the apartment.
2. The house responsible enters the email addresses of the other roommates.
3. Each roommate receives an invitation.
4. Each roommate creates an account or logs in.
5. The roommate becomes part of the apartment and can see shared expenses.

### Flow: Add an expense

1. The user opens the current month dashboard.
2. The user chooses to add a new expense.
3. The user enters amount, title, category, date, and optional receipt photo.
4. The app proposes an equal split between roommates.
5. The user can adjust each person's share.
6. The user saves the expense.
7. The monthly dashboard and balances update.

### Flow: Record a reimbursement

1. The user opens the current month.
2. The user records who paid whom, the amount, and the date.
3. The app updates the monthly balances.
4. The reimbursement remains visible in the month's history.

### Flow: Close a month

1. The house responsible checks the current month's expenses, reimbursements, and balances.
2. The house responsible chooses to close the month.
3. The app asks for confirmation.
4. The closed month becomes historical and is not easy to change by mistake.

## 6. Data the app remembers

- **Users:** name or display name, email address, password-managed account, and apartment membership. Only apartment members can see shared apartment data.
- **Apartment:** the shared apartment group, its members, the house responsible, and the selected currency.
- **Invitations:** email invitations sent by the house responsible to roommates.
- **Monthly periods:** each month, whether it is open or closed, and its related expenses and reimbursements.
- **Expenses:** amount, title, category, date, person who added it, custom split by roommate, and optional receipt photo.
- **Receipt photos:** image files linked to expenses. These may contain personal information from shops or purchases.
- **Reimbursements:** who paid, who received, amount, date, and month.
- **Balances:** calculated monthly totals per person.

The app stores personal data such as names, emails, expense descriptions, amounts, and receipt photos.

## 7. What the app does **not** do

- It does not move real money.
- It does not read receipt photos automatically.
- It does not send notifications or reminders in the first version.
- It does not produce statistics or charts in the first version.
- It does not manage rent in the first version.
- It does not support multiple apartments or a public user base in the first version.

## 8. Look and feel

- **Tone:** friendly, clear, and practical.
- **Visual style:** dark mode, soft cards, tab bar navigation, and multiple focused pages. The app should feel modern, calm, and polished while staying simple to use.
- **Main pages:** Dashboard, Spese, Rimborsi, Saldi, and Casa.
- **Accessibility expectations:** readable on small screens, usable from phone and computer, clear form errors, sensible empty states, and enough contrast for everyday use.

## 9. Security and access control

- **Authentication:** email + password. Account recovery is expected. Two-factor authentication is not required for the first version.
- **Who sees what:** only the 4 roommates in the apartment can see the apartment's expenses, receipts, reimbursements, and balances.
- **Roles:** one house responsible can invite roommates, manage apartment members, and close months. Other roommates can add expenses, attach receipts, record reimbursements, and view balances.
- **Sensitive data categories:** personal data, expense amounts, purchase descriptions, and receipt photos. The app does not store payment card details, health data, government documents, or real payment instructions.
- **External services and credentials:** the app uses a dedicated Supabase project named SplitCasa for accounts, shared data, and receipt photo storage. Email invitations may require an email service or backend email feature.
- **Destructive actions:** closing a month and removing members or expenses should require confirmation. Closed months should not be changed accidentally.

## 10. Quality bar

- Forms validate input and explain errors clearly.
- Expense amounts and reimbursement amounts must be valid positive numbers.
- Required expense fields are amount, title, category, date, and split.
- Receipt photos are optional.
- The app shows useful empty states when there are no expenses or reimbursements yet.
- The app shows loading states when saving, uploading, or fetching data.
- Destructive or important actions ask for confirmation.
- The dashboard stays readable and usable on mobile and desktop.
- The app never uses fake data as if it were real during implementation.

## 11. Risks and expert review

- Authentication and account recovery should be reviewed before use with real users outside the original apartment.
- Personal data and receipt photo handling should be reviewed before storing sensitive or large amounts of real data.
- Production deployment and backend security should be reviewed before opening access beyond the initial 4 roommates.
- Email invitations should be reviewed if the app sends real emails from a production service.

This can be prototyped, but it has security, privacy, and production implications. Before using it with real users beyond the apartment, real personal data at scale, or public access, consult an experienced developer.

## 12. Pending external review

A persistent, growing list. The agent adds a row every time a slice touches sensitive scope (authentication, authorization, payments, personal data, production deployment, legal or compliance, security-critical behavior). Rows stay here until the user manually changes the Status field after a real external review has happened. Before talking about "going live" or "real users", the agent reminds you of any row still marked `pending`.

| Feature / decision | Why it is sensitive | Type of expert needed | Status |
|---|---|---|---|
| Email and password login | Accounts and account recovery affect who can access apartment data. | Experienced web developer / security-aware developer | pending |
| Apartment-only access | The app must prevent people outside the apartment from seeing expenses and receipts. | Experienced web developer / security-aware developer | pending |
| Receipt photo storage | Receipt images may contain personal purchase information. | Experienced web developer / privacy-aware developer | pending |
| Production backend and deployment | Real online data needs secure configuration before broader use. | Experienced web developer | pending |
| Invitations via shareable link | The link acts as a bearer token: anyone who receives the link and signs in with the matching email can join the apartment. Acceptable for the original 4-roommate scope, not for public sharing. | Experienced web developer / security-aware developer | pending |
| Leaked-password protection (HaveIBeenPwned check) | Disabled on the Supabase free plan; only available on Pro. Without it, users can pick a password that already appears in public breaches. App-level password min length is 10. | Experienced web developer; product decision on Supabase paid plan | pending |

## 13. Open questions

- Which hosting setup will be used when the app is ready to publish?

## 14. Change log

- 2026-05-21 - created dedicated Supabase project for SplitCasa.
- 2026-05-21 - approved dark mode, tab bar, and multi-page visual direction.
- 2026-05-21 - first confirmed specification.
- 2026-05-21 - added invitation-by-link flow with email-match check on accept.
- 2026-05-21 - added expense, reimbursement, balances and settle-up suggestions.
- 2026-05-21 - added edit/delete, custom split and receipt photo upload (private storage).
- 2026-05-21 - first internal security review pass: hardened invitation flow (no email leak, 7-day expiration, race-safe accept, rate limit, generic enumeration message), tightened password rules (min 10, leaked-password protection still requires dashboard toggle), moved invite token to sessionStorage, scoped email redirects via VITE_PUBLIC_SITE_URL, capped invitation email length.
