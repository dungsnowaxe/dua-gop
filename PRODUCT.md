# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Dưa Góp starts with Snow in Vietnam, then other invited owners who keep track of recurring subscriptions and collect contributions from friends or family. An owner may pay the provider and collect shares, join someone else’s plan and owe only their own share, or track a personal subscription.

Contributors don’t sign in. They receive a bill in a chat or open a read-only link to check what they owe and how long they’ve paid through. Only the owner records payments.

## Product Purpose

Replace the spreadsheet and the back-and-forth of asking who paid. Owners should be able to see what they pay this month, what they still need to collect, and who is overdue. The first success check is one real billing cycle without needing a spreadsheet or a second tracker for those subscriptions.

## Positioning

Dưa Góp brings a subscription list, a per-person paid-through ledger, and VietQR together. Owners can record several months in one payment, collect monthly on a yearly plan, and send the same bill as chat text or a read-only link. The transfer happens in the member’s banking app; Dưa Góp does not move money or verify transfers.

## Operating Context

- An online-first, installable PWA for phones and desktops. The interface uses Northern Vietnamese, VND-first formatting such as `52.000đ`, and dates in the account’s timezone (Asia/Saigon by default). USD plans stay in USD; a manual conversion is used only when the owner requests a VND QR for a USD amount.
- The provider’s renewal schedule and members’ collection schedule are separate. **Paid-through** is the last day of consecutive settled coverage; **next due** is the first day of the earliest unsettled period. Due today is not overdue. Prepayments clear arrears first.
- At collection time, the owner checks the periods, amount, and transfer memo, then records receipt only after the money arrives. Recording a common payment should take one or two taps from an overdue entry, a plan, or a person.

## Capabilities and Constraints

- v1 is invite-only, with one owner per private account and Google or email magic-link sign-in. No contributor accounts, automatic reminders, bank matching, or Pro checkout.
- A group plan link exposes only the details needed to reconcile the group bill; it must not expose bank details or contact notes. An individual link shows only that contributor’s dues and history and may include VietQR and bank details as a manual-transfer fallback. Both links are unlisted, read-only, and revocable.
- Owners can export their data and delete their account. Export is not paywalled. No ads, analytics pixels, or sale of personal data.
- See the [v1 product spec](docs/duagop-v1.md) for ledger rules and acceptance criteria, and the [stack spec](docs/duagop-stack.md) for implementation decisions. The bank for the real VietQR scan remains open.

## Brand Commitments

- **Dưa Góp** in Vietnamese; **Duagop** in English and URLs. The name plays on the pickled vegetable dish and _góp tiền_ (chipping in).
- Voice is friendly, playful, and natural in Vietnamese. The approved icon concept is the **Bát dưa** (bowl of pickled vegetables). Tagline: “Sub chung góp đủ, đỡ phải nhắc khéo.” v1 is light-theme only.

## Evidence on Hand

- [Mobile drafts](docs/mobile-draft-design.png) and [desktop drafts](docs/desktop-draft-design.png) illustrate sign-in, dashboard states, plans, people, recording contributions and VietQR, bills, share views, and settings. They are approved as the design direction for one responsive PWA, not pixel-perfect build comps. Missing flows are reviewed separately. Example names, amounts, and payment details are not production data.
- The repository contains an app scaffold. The drafts describe intended workflows, not evidence that they have shipped or been validated in a real billing cycle.

## Product Principles

1. Keep what the owner pays, what they owe another host, and what contributors owe them distinct.
2. Make the amount due and the periods it covers clear before a payment is recorded. A QR is a transfer instruction, not proof of receipt.
3. Let contributors understand and pay their share without creating an account or exposing other people’s private details.
