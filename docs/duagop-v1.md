# Dưa Góp (Duagop) — v1 product spec (build-ready)

**Product name:** **Dưa Góp** in Vietnamese, **Duagop** in English and in the URL. One brand, two spellings.  
**Repo / slug:** `duagop`  
**Domain:** `duagop.lavenxsnow.com` for v1. `duagop.app` and other brand domains are not required for launch.
**Date:** 2026-12-07 (Asia/Saigon)  
**Audience:** Snow is the first owner, in Vietnam. VND-first, dates in Asia/Saigon. Built as a multi-tenant product from day one; v1 stays invite-only. Members do not log in in v1.  
**Source memo:** `/workspace/research/shared-subscription-tracker.md`  
**Supersedes:** drafts named “Sổ Góp” and “Gói Chung”. Name chosen by Snow 2026-12-07: a pun on dưa góp (the pickled veggie side dish) and góp tiền.  
**Status:** This document governs v1 product behavior. [Stack spec](duagop-stack.md) and [ADR 0001](adr/0001-monorepo-workspace-layout.md) govern implementation. Open product behavior is tracked in §14.

The app exists because nothing on the market is a subscription list, a per-member paid-through ledger, and VietQR in one place. [Calends](https://docs.calends.date/en/people/carpool/) is the reference for the shared-plan model (host/joined, seats, exempt, join/leave, paid-through from consecutive settled periods). We are not forking Calends. We add VietQR, “paid N months” as a first-class action, monthly collection of a yearly plan, and a copyable bill plus a read-only link.

**Brand:** playful and friendly. App icon is a bowl/jar of dưa góp (Snow's call); the mixed slices read as everyone's shares going in together.  
**Tagline:** Pixie writes it. It should be playful and natural Vietnamese and lean on the dưa góp pun, e.g. along the lines of *“Sub chung, góp đủ, ai trả rồi biết liền.”*  
EN: *Shared plans, clearly paid.*

---

## 1. Goal & non-goals

**Goal:** A small, mobile-first PWA (also good on desktop) where an account owner can:

1. Track every subscription they pay for — personal and shared — with price, cycle, renewal date, payment method, and who pays the provider.
2. On a shared plan (e.g. Netflix, 5 people), see each member’s paid-through date, next due date, whether this cycle is paid, and a payment history, with overdue people clearly flagged.
3. Record “paid N months” in one or two taps (members often prepay several months).
4. Show a VietQR for the exact amount due, with a short memo code, against the owner’s bank account, then mark them paid. No bank API.
5. Copy a text summary, or share a read-only link, per plan or per member.

v1 ships with only Snow’s account (signups off). The data model, auth, and entitlements must already support many owners and a later paid Pro plan, so turning on public signup needs a flag, not a rewrite.

**Non-goals (v1):** Member logins or “claim my share” (path is noted, not built); sending Messenger / Telegram / Zalo notifications; auto-matching bank transfers; checkout or payment for Pro (schema hooks only); public signup; FX auto-fetch; calendars / ICS; importing from Calends / Splitz / CSV; marketplace or “find a spare seat”; ads, analytics pixels, public SEO. Those sit in §10.

---

## 2. Who uses it

**Accounts, not Cloudflare Access.** Every login is a real user. Every business row belongs to an **account** (a workspace). v1 creates one account per user, with that user as owner.

**v1 launch is invite-only.** A `public_signup` flag stays **off**. Only invited emails (and Snow’s seeded account) can sign in. Flipping the flag on is what opens signup — no schema change.

**Members of a shared plan still do not need an account in v1.** They only open a read-only link the owner sends, or read a text summary pasted into a chat. They cannot mark themselves paid.

**Later (not v1):** a member can optionally create or sign in to their own account and **claim** the Person record(s) an owner tagged with their email. They then get a read-only “shares with me” view across owners, without becoming a co-owner of someone else’s workspace. Schema leaves a nullable `claimed_user_id` on Person for this.

Two plan roles (from Calends, kept):

- **I host:** the owner pays the provider the full price and collects shares from members. Their own seat is included in the headcount but is not a receivable — it is already settled because they paid the vendor.
- **I joined:** someone else hosts; the owner records only their share and who they pay. This feeds “what I owe,” not “what I’m owed.” Track the scheduled amount, due dates and who receives it; v1 does not record outbound payment or settlement history for joined plans.

A plan with no collecting members is a normal personal subscription. Same object, no special type.

---

## 3. Multi-tenant data model

Civil dates only (`YYYY-MM-DD` in the account’s timezone; v1 is Asia/Saigon). Never store a “date” as a UTC timestamp that can roll to the previous day. VND is integer đồng. USD is minor units (cents).

**Every business table has `account_id`, required and indexed. Every query is scoped to the current account.** No shared global list of people or payments.

### User

A login identity, managed by Better Auth (email, Google id, sessions, passkeys). A user can later belong to more than one account; v1 is one user, one account.

### Account (workspace)

The tenant and the billing customer. Fields include: name, timezone (default Asia/Saigon), locale, `public` nothing — accounts are private; `plan` (`free` | `pro`); `plan_status` (`active` | `past_due` | `canceled` | `comped`); entitlements snapshot (see §7); billing provider hooks (`billing_provider`, `billing_customer_id`, both nullable). Snow’s account is **comped Pro** so dogfood is never capped.

### Account member

`user_id`, `account_id`, `role` = `owner` | `co_owner`. v1 only ever writes `owner`. Co-owners are a Pro entitlement later; the table exists now.

### Person (contact)

A real person in **this** account, reused across that account’s plans. Fields: name; optional contact note (phone, Telegram, email — for the owner’s eyes, and for later notifications); optional `claimed_user_id` (null in v1). No login in v1.

The owner is also a Person, so they can sit on plans they host.

### Subscription

| Field | Rule |
| --- | --- |
| Name | Required (e.g. Netflix, YouTube Premium Family, Cursor). |
| Price | Amount in the plan currency. |
| Currency | Free accounts: `VND` (default) or `USD`. Amounts stay in that currency. The dashboard does not force a converted grand total. A manual VND rate in Settings is only used when generating a VietQR for a USD amount, and is editable at that moment. Extra currencies are a Pro entitlement later. |
| Billing cycle | `monthly`, `yearly`, or `every N months` (N ≥ 2). No daily or weekly cycle in v1. |
| Next renewal | Next date the *provider* charges the payer. |
| Payment method | Chips: card, bank, MoMo, Apple, Google, other + short note. |
| Role | `I host` or `I joined` or `personal` (personal = I host, zero collecting members). |
| Payer | Owner (default when hosting/personal) or a Person (the host, when joined). |
| Status | `active`, `paused`, `cancelled`. Paused or cancelled plans stop generating new member dues from the pause/cancel date. Past dues remain. |
| Collection cadence | `match billing` or `monthly`. Default: `monthly` when the billing cycle is yearly, otherwise `match billing`. This is how often members pay the owner, which may be more often than the owner pays the provider. |
| Collection day | Day of month members are due (1–31, or `end of month`). Defaults to the day-of-month of the next renewal. Provider renewal and collection have independent anchors. Each schedule clamps short months without changing its original anchor (31 Jan → 28 Feb → 31 Mar). |
| Notes | Free text. |

**Price history:** each price has an `effective from` date. A billing period uses the price in effect on that period’s start date. Changing the price does not rewrite recorded payments. A period that spans a price change is **not** split. Price effective dates are compared to provider-cycle starts; split effective dates are compared to collection-period starts. Earlier periods retain their earlier rules, even if unpaid. Fully settled fees are locked.

### Share (membership)

A Person on a Subscription, with a seat, always under the same `account_id`.

| Field | Rule |
| --- | --- |
| Person | Required. The owner’s seat is created automatically when hosting. |
| Share | `equal`, `custom` (fixed amount per collection period), or `exempt` (sits on the plan, pays nothing — family, a second account). |
| Joined / left | Join defaults to today. After the leave date they take no seat and owe no new periods. History stays. |
| Paid-through | Derived, not typed in. See below. |

**Split when hosting:** deduct fixed contributions first, then divide the remainder among equal seats, including the host. Exempt seats are excluded. The host covers their share plus any rounding remainder; the host’s portion is not a receivable.

If collection is monthly on an N-month provider cycle (including N=12 for yearly), fixed shares are per collection period; multiply each fixed share by N for the provider-cycle split. Divide each equal member’s resulting provider-cycle share into N monthly dues. Put their division remainder in the last collection period of that provider cycle. A collection period belongs to the provider cycle containing its start date. Example: for the provider cycle starting 31/01 and a collection day of 15, the first monthly period at that cycle’s price starts 15/02 and the last starts 15/01 of the next year.

**VND rounding:** never show fractional đồng. Each equal non-host seat gets `floor((price - fixed_total) / equal_seat_count)`. The leftover đồng are absorbed by the host. Custom shares are whole đồng (or cents, if USD). Block a split if fixed contributions exceed the available price and show the difference. Example for one aligned billing and collection period: on a 250.000đ plan, a fixed contribution of 50.000đ leaves 200.000đ for two equal contributors and the host: 66.666đ, 66.666đ, and 66.668đ respectively.

**USD rounding:** same rule, in cents.

**Join mid-period:** no proration in v1 (proration makes messy đồng amounts). The first period owed is the first collection period whose start date is on or after the join date. If they should pay the current period, the owner sets the join date to that period’s start. Leave: they do not owe periods that start after the leave date. Show unused prepaid coverage. Suggest a refund based on actual funds allocated to those periods plus unused credit, not the fee multiplied by the number of unused periods. Flag unused opening-position coverage separately; it has no recorded receipt amount to refund automatically. Record a refund only when the owner confirms the money was returned.

Equal shares are recomputed for periods that start after a join, leave, or exempt change. Already-settled periods are not recomputed.

### Payment

A receipt against one membership, scoped to the account.

| Field | Rule |
| --- | --- |
| Amount | Actual money received. |
| Currency | Same as the plan, except a USD plan may be settled in VND at the rate the owner confirms when recording. |
| Allocation | Amount applied to each selected collection period, which may partially or fully settle it. The UI counts selected periods as “N months” when the cadence is monthly. |
| Paid date | Defaults to today. |
| Method | VietQR, bank transfer, cash, other. |
| Memo code | The VietQR `addInfo` used, if any. |
| Note | Optional. |

Owners can correct payments by voiding and, if needed, entering a replacement. Preserve the voided entry. Voiding reopens affected balances, including later allocations sourced from that receipt’s credit, but does not move independent receipts to different periods. Preview the affected periods before confirming. Recompute paid-through.

**Paid-through and next due** (Calends rule, kept simple):

- Periods for a member are consecutive collection periods from their first owed period onward.
- Allocate the actual receipt to the *earliest unsettled* periods first (arrears, then the current period, then selected future periods). A period is not settled until its balance is covered or waived. Example: 80.000đ allocated to two 52.000đ periods settles the first and leaves 24.000đ due on the second. Excess beyond the selected periods stays as credit on that membership. Apply credit automatically to the oldest outstanding periods once due (not to future periods), without counting it as new money received. Owners cannot skip open periods when recording a new receipt. An older void can reopen a gap without undoing independently paid later periods.
- **Paid-through** = the end date of the last consecutive settled period from the start of their ledger. It is “how long they have paid.”
- **Next due** = the start date of the first unsettled period.
- **This cycle is paid** when paid-through covers today, or when the first unsettled period starts after today.
- **Overdue** when the first unsettled period started *before* today. Due today is not overdue. Overdue days = today minus that start date.
- Prepaid months that cross a scheduled price change: the suggested payment for N periods is the *sum of their outstanding balances*, which may not equal N × the current share. Show that breakdown before confirm. Already-paid periods are never topped up or refunded when the price later changes; the owner can add a manual adjustment payment if they want to.

### Share link

Unlisted token, `account_id`, type (`plan` | `person`), target id, revoked_at. Tokens are secrets, revocable, not guessable.

---

## 4. Auth (v1)

**Better Auth** on Cloudflare Workers, sessions and users in the same **D1** database. Near-zero cost, no Clerk/Auth0 bill, official D1 support.

**Sign-in methods in v1:**

- **Google sign-in**
- **Email magic link** (send via Resend’s free tier, or an equivalent cheap provider)

**Passkeys** use Better Auth’s passkey plugin on the same install. Enable after M0, not in M0.

**Invite-only:** if `public_signup` is off, Google / magic-link succeeds only when the email is already a user or is on the invite list. Invites are a simple table (email, created_by, redeemed_at). Snow is seeded. There is no “request access” flow in v1. A magic-link request gets the same response whether or not the email is eligible: “Nếu email này có quyền truy cập, bạn sẽ nhận được liên kết đăng nhập.” Google may report access denied after authentication.

Share routes (`/s/:token`) stay public and must never accept a session cookie as a way to jump into the owner workspace.

Logout is obvious. A user can sign in on phone and laptop at once.

---

## 5. Main screens

Mobile-first. Bottom nav on a phone, side nav on a wide screen: **Home · Plans · People · Settings**. Vietnamese UI; Pixie owns the final copy. Labels below are intent, not locked wording.

A signed-out landing is minimal in v1 (product name, one-line tagline, Google + magic-link). No marketing site required to ship.

### 5.1 Home (dashboard)

Monthly totals and the overdue list:

- **I pay this month** — provider charges falling in the current calendar month (hosted and personal renewals, plus any “I joined” dues due this month), by currency.
- **I’m owed this month** — outstanding balances on collection periods starting this calendar month, plus older arrears, by currency. Do not include future months.
- **Collected this month** — actual money received by paid date, including prepayments and excess receipts, by currency received. Do not count opening positions or later credit applications as receipts. Show refunds separately. This cash figure does not add to the outstanding figure to produce a monthly total.
- **Overdue** — members past their next due, with name, plan, amount, days overdue. Tapping one opens Add payment. This list must be impossible to miss.

Also: a short upcoming-30-days strip, and every plan as a row (name, next renewal, “2/4 collected” or “personal”). Primary actions: add a plan, record a payment.

### 5.2 Plan list + plan detail

List all subscriptions, filterable by active / overdue collection / personal / paused.

Detail shows price, cycle, next renewal, method, payer, collection cadence, and the member table: name, share, paid-through, next due, status (paid / due soon / overdue / exempt / host). Actions: add member, edit split, record payment, show VietQR for a member, copy plan summary, copy/refresh the read-only plan link, edit price (with effective date), pause or cancel. A payment log for this plan sits under the table.

### 5.3 Person detail

The person, their contact note, every plan they sit on (with per-plan paid-through and amount due), the combined outstanding total by currency, the full payment history, and a read-only person link. From here the owner can record a payment on a specific plan, or copy one text bill for everything they owe.

### 5.4 Add payment

Reachable from the overdue list, a plan, or a person, in **one or two taps** for the common case.

1. Member and plan are already known from the screen they came from (if not, pick them).
2. Chips: **1 / 2 / 3 / 6 / 12 months**, plus custom N. Default is the number of unpaid periods through the current one (so one tap often clears arrears plus this month).
3. Amount is computed and shown with a per-period breakdown. The owner records the actual amount received. If it falls short, the unpaid balance remains due; an underpayment does not settle the period. See §14 for remaining allocation rules.
4. Date defaults to today; method defaults to VietQR when a bank account is saved.
5. If VietQR applies (VND, or USD after they confirm a VND conversion), show the QR, the amount, and the memo, plus a copy button.
6. Confirm **Đã nhận**. Paid-through and next due update immediately.

A “waive this period” action exists for a gifted month; it settles the period with amount 0 and is visible in history. It is not the default.

### 5.5 Settings

- Profile and sign-out; invite a new owner (only useful once signup policy allows it — hidden or disabled while invite-only and single-account).
- Bank for VietQR: bank (BIN or short name, e.g. VCB, MB, TCB), account number, account holder name. Required before a QR can be shown. Per account, visible only to that account’s members, never in logs.
- Optional manual USD→VND rate, used only when they ask for a QR on a USD due.
- Display name and timezone (v1 default Asia/Saigon).
- Export all this account’s data as JSON (and a simple CSV of plans and payments). Always available on Free — this is a privacy right, not a Pro feature. Import is not in v1.
- Rotate or revoke share links (per plan, per person, or all).
- Delete account (see §8).
- **Plan** row: shows Free or Pro (Snow: Pro / comped). No checkout UI in v1. Entitlements are already read from the account row, behind a feature flag, so a later billing screen only flips `plan` / `plan_status`.

### 5.6 Read-only share views (no login)

Unlisted URLs with a long random token (`/s/:token`). Not guessable, not indexed, revocable. No phone numbers, contact notes, or other members’ personal details beyond first name + status on a plan link.

- **Plan link** — plan name, price, cycle, and each member’s first name + status + paid-through + amount due. Meant for a group chat. Do **not** show the owner’s bank account number here.
- **Person link** — their name, each plan they owe on, paid-through, next due, amount, payment history (theirs only), and a VietQR for the VND total currently due (one memo covering that total), plus account name and number as a type-in fallback. Meant for a 1:1 chat.

The person link reflects current debt. Each transfer memo identifies the exact quoted amount and collection periods; when either changes, issue a new memo rather than reassigning the older one. Both pages offer a copyable text summary of the same view.

**Copyable text** (Pixie will finalise the wording) should be enough to forward in Messenger or Telegram, for example:

```
Netflix — kỳ 15/12/2026
An: đã trả đến 14/03/2027
Bình: còn 52.000đ, hạn 15/12/2026
Chi: quá hạn 16 ngày, 52.000đ
Chuyển khoản: [memo] — hoặc mở link: https://duagop.lavenxsnow.com/s/…
```

---

## 6. VietQR

Nice-to-have in the original request, in scope for v1 because it makes “mark paid” faster. Included on **Free**.

- Generate the NAPAS EMVCo payload in-app and render the QR locally. `img.vietqr.io` is an opt-in deployment fallback only (see [stack spec §6](duagop-stack.md#6-vietqr)). No bank API, no VietQR business account, no webhook.
- Amount is integer VND. Account name is URL-encoded.
- **Memo** is required, unique per open due (reused until that due is marked paid, so the owner can recognise the transfer), ASCII, **max 25 characters**. Pattern (Snow, 2026-12-07): `<Ten> <Goi> <so thang>`, e.g. `CHI NETFLIX 6` — no diacritics, uppercase, person short name + plan short name + months paid; truncate plan name to fit 25 chars; if two open dues would collide, append a 2-char code. Show it large next to the QR, and store it on the payment.
- Payment still happens in the banking app. The owner marks paid after they see the money. There is no automatic match in v1.
- **Next after v1 (Pro):** auto-match via bank-feed webhook, see §10 roadmap. Do not build it in v1.

---

## 7. Free vs Pro, and how we will charge

Entitlements live on the account and are checked behind a single helper (e.g. `can(account, "member_notifications")`). v1 enforces the Free caps (except Snow’s comped Pro account). **No checkout, invoices, or customer portal in v1** — only the `plan` / `plan_status` / entitlements columns and nullable billing-provider ids.

### Entitlements

| | Free | Pro |
| --- | --- | --- |
| Subscriptions | 20 | Unlimited |
| People in the roster | 30 | Unlimited |
| Active share links | 20 | Unlimited |
| Payment history | Unlimited | Unlimited |
| Currencies | VND + USD | Those, plus more later |
| VietQR, copyable bills, read-only links | Yes | Yes |
| Data export | Yes (always) | Yes |
| Member notifications (Telegram, then Messenger / Zalo) | No | Yes (v2 feature) |
| Bank auto-match | No | Yes (later) |
| Household co-owners | No (1 owner) | Yes, up to 5 including the owner |
| “Claim my share” across owners | No | Later, can be Free or Pro — decide when it is built |

Hitting a Free cap shows a clear, calm upgrade message. In v1 that message can say Pro is not for sale yet, or be hidden except as a disabled hint — but the cap check itself is real.

**Price sketch** (not charged in v1): **49.000đ / month or 399.000đ / year** in Vietnam; **$4.99 / month or $39 / year** internationally. Pixie can tidy how this is written later.

### Payment rails (build later, decide now)

Stripe is not a seller option: Vietnam is not a Stripe-supported business country. Lemon Squeezy is closed to new stores (and shuts processing on 2027-03-31).

- **Vietnam:** **PayOS** (VietQR / bank transfer, VND, webhook, money to the seller’s bank). Recurring Pro is “send a renewal link, extend after a paid webhook,” with a short grace period — PayOS does not reliably auto-debit. MoMo is not a separate rail; if PayOS already offers it as a method, fine.
- **International:** **Polar** as Merchant of Record (tax/VAT handled, Vietnam is on Polar’s payout list via Stripe Connect Express). Handles card billing and tax so we do not become a tax collector abroad. If Polar signup fails for this account, **Paddle** is the fallback MoR (also usable by VN software sellers; no non-US card surcharge).

Do not use one rail for both. Polar/Paddle will not replace VietQR for local buyers; PayOS will not handle international VAT. The billing hook is `billing_provider` = `payos` | `polar` | `paddle`, plus their customer id. Country of the account picks the default rail later.

---

## 8. Privacy and data

This app holds other people’s names, optional contact notes, and payment history, plus the owner’s bank details. Keep it small and deletable.

- **Minimum PII.** A member is a display name and an optional note (phone, Telegram, email). No ID numbers, no member bank accounts, no contacts upload. Owner bank details exist only to generate VietQR, are visible only inside that account, and appear on a **person** share link as a payment fallback, not on the group plan link.
- **Share links** are unlisted secrets. They never show contact notes or phone numbers. The owner can revoke them in one tap.
- **Export** is always available to the owner (JSON + CSV), on Free, for this account only.
- **Delete account** (Settings, double confirm) immediately revokes all share links, signs out all sessions, and deletes the account’s subscriptions, people, payments, bank details, and invites. There is no user-facing recovery window. Disclose that D1 backups expire within 7 days. When co-owners exist later, deletion must transfer or require a transfer first — not designed now.
- **No ads, no analytics pixels, no selling data.** Server logs must not record full bank account numbers or share tokens in plain text.
- A short privacy note on the sign-in page and share pages is enough for v1 (Pixie + Steve). A fuller policy before public signup.

---

## 9. Stack, hosting

Fits the same setup as [Bé Chơi](https://kids.lavenxsnow.com/). Steve may change libraries, not the product rules, the tenant model, or the cost target.

| Rule | Decision |
| --- | --- |
| Form factor | One responsive PWA, installable, `display: standalone`, usable on phone and desktop. No native app in v1. |
| Online | Online-first: data lives on the server. A stale cached dashboard when offline is nice-to-have, not required. |
| Stack | **Cloudflare Workers** + **D1** + **Hono** API + **Better Auth**. Frontend **Vite + TypeScript + Solid 2 + Panda CSS + Park UI recipes**. `vite-plugin-pwa`. |
| Hosting | **duagop.lavenxsnow.com** for v1. Workers Builds deploys on merge to `main`. Repo **`duagop`**, private, under Dũng’s GitHub. |
| Auth | Better Auth, §4. Not Cloudflare Access. |
| Locale | UI in Northern Vietnamese. Pixie owns the copy table. Asia/Saigon dates by default. VND formatting with `.` thousands (e.g. `52.000đ`). |
| Cost | Stay near the Cloudflare + Resend free tiers until Pro actually sells. No third-party paid auth or analytics. |
| Privacy | §8. Share tokens are secrets. |

---

## 10. v1 vs later

**v1 (this spec):** invite-only multi-tenant app, real auth, subscription list, shared ledger, VietQR, copy/share, PWA, entitlements hooks, privacy export/delete. Public signup off. No Pro checkout.

**v2:** public signup (flag on), sell Pro (PayOS + Polar), member notifications (Telegram first, then a Messenger-friendly flow if there is a simple path; Zalo if a simple path exists) with the same detailed bill as the text summary, plus a link. Remind 3 days before, on the due day, and once a week when overdue. Still no required member login.

**Roadmap — next after v1 (Snow, 2026-12-07):** bank auto-match (Pro). A bank-feed service (SePay/Casso style webhook on Snow's account) pushes incoming transfers; the app matches the fixed memo `CHI NETFLIX 6` + amount to the open due and marks N months paid; unmatched or partial transfers go to a review list for the owner. MoMo personal has no API for this, so MoMo stays manual.

**Later, not scheduled:** household co-owners (Pro); member “claim my share” across owners; extra currencies (Pro); MoMo as a distinct rail if needed; CSV/Calends import; ICS/calendar; member self-serve “I have paid” on the read-only link (would still need the owner to confirm).

---

## 11. Milestones

Snow approved the [mobile](mobile-draft-design.png) and [desktop](desktop-draft-design.png) drafts as the design direction, not pixel-perfect build comps. The phone layout uses bottom navigation and sheets; the desktop layout uses side navigation and dialogs. Review flows missing from the drafts (e.g. add/edit plan) separately before building those screens.

| ID | Deliverable | Owner emphasis | Exit criteria |
| --- | --- | --- | --- |
| **M0** | Pixie mockups approved by Snow. Repo `duagop`, Worker, D1 with `account_id` on every business table, Better Auth (Google + magic link, invite-only flag), Snow seeded as comped Pro, CI on `main`. | Pixie first; Steve foundation | Snow has signed off the look. He can sign in with Google or a magic link. A second email is refused while signups are off. A dummy `/s/…` URL loads without auth. |
| **M1** | Personal + hosted/joined subscriptions (no members yet). Dashboard “I pay this month.” Plan CRUD, all scoped to the account. | Steve data; Justin UI | Snow can enter Cursor, ChatGPT, YouTube, etc. and see this month’s provider charges. A leftover query without `account_id` is a failing test, not a judgement call. |
| **M2** | People, shares (equal / custom / exempt), payments, paid-through, next due, overdue list, Add payment with 1/2/3/6/12-month chips, waive, refund on leave. All §3 edge cases. Free caps hooked. | Steve ledger; Justin flows | A 5-person Netflix plan shows each member’s paid-through and next due. “An paid 3 months” (including one month overdue) lands on the correct paid-through date. Rounding and price-change cases have tests. |
| **M3** | VietQR, copyable text, plan + person read-only links, PWA install, JSON/CSV export, delete-account, entitlements flags visible in Settings (no checkout). | Justin + Steve | QR shows the exact VND amount and memo. Links work logged-out. Export and delete work. Privacy note is on sign-in and share pages. |
| **M4** | Snow uses it for **one real billing cycle**. | Snow; Pete logs issues | He no longer needs a spreadsheet or a second app for these plans. Bugs filed; no scope added mid-cycle unless a ledger or a tenant boundary is wrong. |

---

## 12. Role split

| Role | Owns |
| --- | --- |
| **Pixie** | Visual design and final Vietnamese copy (including the tagline). Mockups to Snow first. Design QA on the built screens before merge. |
| **Steve** | Architecture, repo, D1 tenant schema, Better Auth + invites, paid-through logic, VietQR URL + memo, share-token API, entitlements helper, CI, hosting. |
| **Justin** | All screens, sign-in, PWA shell, add-payment flow, share views, wiring to the API. Starts after Snow approves Pixie’s mockups. |
| **Pete** | Spec hygiene, acceptance, milestone calls, dogfood notes. |
| **Snow** | Approves mockups, enters real bank details in Settings, merges PRs, dogfoods one billing cycle, go/no-go. Buys duagop.app (and .com / .vn if cheap) when convenient. |

---

## 13. Acceptance checklist (v1 ship)

- [ ] Sign-in is Better Auth (Google + magic link). Cloudflare Access is not in front of the app. Invite-only: an unknown email cannot create an account.
- [ ] Every subscription, person, payment, and share link is scoped to an `account_id`. The owner only ever sees their account.
- [ ] Share links open logged-out and show no contact notes and no bank number on the plan link.
- [ ] Personal and shared plans both live in one list, with name, price, cycle, renewal, method, and payer.
- [ ] On a hosted 5-seat plan, each non-host member shows: paid this cycle or not, paid-through date, next due, history. Overdue members are flagged on Home and on the plan.
- [ ] “Paid N months” from an overdue state fills arrears first, then prepaid time; paid-through and next due match §3.
- [ ] Partial receipts leave a balance; excess credit stays on the same membership. Voiding one receipt reverses allocations from that receipt only. Opening positions and credit applications do not count as new receipts.
- [ ] Card-debit-based plans collect against actual VND debits, not estimates.
- [ ] Price change, join, leave, yearly-collected-monthly, and VND rounding follow §3. Splits add up; leftover đồng go to the host.
- [ ] VietQR is generated in-app by default, uses exact integer VND, ≤25-char memo (`CHI NETFLIX 6` style), the account’s Settings bank. Marking paid is manual.
- [ ] Copyable text and revocable read-only links exist per plan and per person.
- [ ] Export and delete-account work. Entitlements live on the account (Snow is comped Pro). No checkout.
- [ ] UI is Northern Vietnamese (Pixie’s copy), Asia/Saigon dates, `52.000đ`.
- [ ] Installable PWA, usable on a phone and a laptop. No ads, no analytics, no bank login.

---

## 14. Open questions

- **Existing plans at setup:** v1 supports bringing over old arrears and prepaid coverage without re-entering all transactions. Record this as an **opening position**, not as a receipt for money received in Dưa Góp. Example: An starts paid through 14/03; Chi starts with the period beginning 15/11 unpaid. For each membership, choose the first period to track and optionally the last consecutive period already settled. The opening position does not count as cash collected on Home. It does not recreate past receipts, partial amounts, or isolated settled periods. The owner can correct both markers until the first financial entry on that membership, after which the markers are locked. This is manual setup, not CSV or third-party import.
- **Partial payments and credit:** Apply receipts oldest-first and retain excess as credit. Recompute fees on periods that are still open, including partially paid periods, when a change applies to them. Fully settled fees stay locked. If a valid fee reduction drops an open period below funds already allocated, settle at the new fee and turn the difference into credit; do not record a refund. Credit is tied to the membership and automatically applies to due periods only. A void reverses downstream credit allocations from that same receipt. The full-period-only assumption in the stack draft must be revised before implementing the ledger.
- **Collection calendar:** Assign each collection period to the provider cycle that contains its start date. When monthly collection differs from an N-month provider cycle, budget each fixed monthly share over N months before splitting the remainder. Once a collection schedule has ledger data, do not edit its cadence or anchor in place. End the old schedule and set up a successor plan to change the collection schedule. The provider renewal date can be edited separately without changing historical collection-period identities.
- **USD card charges:** For plans charged in VND to the card even when the provider lists USD, the actual card debit is the VND split basis; the USD list price is a reference. This is distinct from a plan whose member dues are denominated in USD. Before the actual debit is entered, a converted estimate is informational only: do not generate a QR or record a payment against those periods. When the debit is recorded, keep the original due date.
- **Launch:** Snow is the only enabled owner at launch; `public_signup` is off. The email invitation mechanism remains available for later invited owners. Magic-link requests use the generic response in §4.
- Bank details are entered by Snow in Settings during M3. Google OAuth and Resend are deployment setup, not product choices.

## Design-review decisions (Pete, 2026-12-07)
- VietQR memo is `<Ten> <Goi> <so thang>` (Snow), e.g. `CHI NETFLIX 6`; no GOP prefix. Designed so a later bank-feed webhook (SePay/Casso style, Pro) can auto-match payments.
- Paid-through date shows the last day of the period (e.g. 14/03), in the bill too.
- "Sắp đến hạn" (due soon) = due within 7 days.
- Magic link is valid for 15 minutes.
- Group bill and group share link never show the bank account; only the per-person bill/link shows bank + memo + QR.
- People list is in v1 (a nav tab).
- Light theme only in v1. Icon: B "Bát dưa". Tagline: "Sub chung góp đủ, đỡ phải nhắc khéo." Design: /workspace/duagop/.
