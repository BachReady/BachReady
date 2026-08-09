# BachReady — PM Subscription Platform Features
### Feature Specification — Draft v0.1

**Prepared for:** platform build
**Status:** Draft — for engineering scoping, not yet reviewed by legal (alcohol compliance items reference the separate Host Responsibility Policy, which remains the source of truth for that flow)

---

## Problem Statement

The PM/host subscription is priced between $100–150/month, positioned above the bare cost of holding consumables and running a readiness checklist. Two things currently only work on paper, not in practice:

1. **Admin time per property is modelled at ~1 hour/week**, but a $100/month price only works financially if that comes down toward 35–40 minutes/week. That gap only closes if software — not a person — is doing the routine consumables monitoring.
2. **The subscription price needs to be visibly earned.** Right now a PM is paying for "we hold your consumables and check readiness" — that's a cost center they're funding, not a service they'd miss. Reports, vendor performance visibility, consumables analytics, and review aggregation are what make the fee feel like value rather than a compliance tax.

This spec covers what needs to be built to make both of those true.

## Goals

- Reduce admin time per property from ~60 min/week toward 35–40 min/week by replacing manual monitoring with automated flagging and exception-only human review.
- Give every subscribed PM a monthly report they'd notice the absence of if it stopped arriving.
- Make vendor performance and consumables cost visible to PMs without BachReady staff manually compiling it.
- Support alcohol order fulfilment in compliance with the Host Responsibility Policy's custody and declaration model.

## Non-Goals

- **Guest review scraping.** Airbnb, Booking.com, and Google restrict this under their terms of service. Out of scope entirely — see Feature Area 4 for the partnership-based alternative, which is a separate, longer-timeline effort.
- **Dynamic pricing or revenue management tools.** Not part of the subscription value proposition modelled here; a different product if pursued.
- **On-demand/rapid guest delivery.** BachReady's model is scheduled, pre-arrival provisioning — not an Uber Eats-style live dispatch system. Nothing here should be built assuming real-time delivery.
- **Call-On Concierge booking/dispatch.** A real, separate idea under consideration, but not costed or specified here — treat as a future addition once the core subscription value is proven.

---

## Feature Area 1 — Automated Consumables Monitoring & Restock Triggering
*The feature that actually lets admin time drop. Build this first.*

**The problem it solves:** right now, "monitoring consumables" implicitly means a person checking on properties. That doesn't scale to 35–40 minutes/week per property. It only scales if the vendor's own visit captures the data and the system acts on it without a human in the loop for the routine case.

**What it does:**
- A short, mobile-friendly checklist for the vendor to complete during each property turnover — quick-tap stock level per category (bathroom, kitchen, laundry, welcome pantry, cleaning), not a manual count. Designed to take under a minute; if it takes longer, vendors won't complete it reliably and the whole automation collapses.
- Threshold-based auto-flagging per category, sourced from the tiered SKU list already built (Economy/Standard/Premium) — when a property reports "low" or "out" on an item, the system flags it for restock without waiting for a human to notice.
- Auto-routing: a flagged restock becomes an order routed to that vendor's *next scheduled visit* to the property, not a separate trip — consistent with the assumption already built into the cost model that restocks ride along with existing turnover visits.

### User Stories
- As a vendor, I want a one-minute checklist during each turnover so logging stock levels doesn't add meaningful time to my visit.
- As a BachReady admin, I want restocks to trigger automatically from vendor input so I'm not manually reviewing every property every week.
- As a PM, I want to trust that restocking happens without me having to ask, because the system — not a person's memory — is tracking it.

### Requirements
**P0 — Must have**
- [ ] Vendor mobile checklist, category-level (not SKU-level) stock input, completable in under 60 seconds
- [ ] Configurable low-stock threshold per category, defaulting to sensible values from the tiered SKU list
- [ ] Auto-generated restock order on threshold breach, tied to the vendor's next scheduled visit for that property
- [ ] Given a vendor submits a checklist showing "low" on a category, when the threshold is breached, then a restock order is created without admin action

**P1 — Should have**
- [ ] Photo capture option on the checklist (evidence for disputes, and a data source for Feature Area 3's waste analytics)
- [ ] Auto-reminder to vendor if a scheduled checklist wasn't submitted within X hours of a turnover

### Open Questions
- **[Engineering]** Can the checklist genuinely be completed in under a minute without SKU-level detail, or does restock accuracy suffer? This is the assumption the whole admin-time reduction depends on — worth a small pilot before committing the subscription price to it.
- **[Business]** What's the fallback when a vendor skips the checklist — does the property default to "assume fully stocked" (risk: guest arrives to bare shelves) or "assume needs restock" (risk: wasted trips)?

### Vendor Compensation — Resolved
The checklist is scoped into the vendor's existing cleaning contract with the PM, billed as an addition to their cleaning rate — not a cost BachReady bears, and not part of BachReady's own separate delivery/dispatch arrangement with that vendor. Keep these two vendor relationships (PM-paid cleaning-plus-checklist vs. BachReady-paid delivery) contractually distinct — the same vendor may hold both, but they should be billed and scoped separately to avoid double-billing or BachReady absorbing a cost that belongs to the PM.

**Why this is a net saving for the PM, not just a new line item.** Before this system, if a vendor is the one informally keeping a property stocked between guests, that vendor is sourcing supplies from a supplier themselves, holding stock, and almost certainly building their own time and margin into the cleaning rate they charge the PM — invisibly, not itemised. The checklist replaces that: the vendor's consumables workload shrinks from "source and hold stock yourself" to "answer a one-minute checklist on a visit you're already making," and BachReady's wholesale procurement replaces whatever ad hoc retail-plus-markup the vendor was charging. The PM isn't paying a new cost on top of the old one — they're very likely paying less than an informal arrangement was already costing them, with the difference now visible instead of buried in the cleaning invoice. Worth using this framing directly in PM-facing sales material, not just internally.

---

## Feature Area 2 — Vendor Dispatch & Performance Tracking

**The problem it solves:** the subscription promises PMs visibility into vendor reliability. That data has to be captured as a byproduct of normal operations, not compiled separately.

**What it does:**
- Tracks, per vendor, per property: checklist completion rate, restock turnaround time (flag raised → restock delivered), and readiness pass/fail rate at guest check-in.
- Surfaces this as a scorecard, not raw logs — a PM should be able to see "this vendor is reliable" at a glance, not read a table of timestamps.

### User Stories
- As a PM, I want to see how reliably my cleaning vendor completes restocks so I know whether to trust the readiness system for that property.
- As a BachReady admin, I want vendor performance data captured automatically from the checklist and dispatch system so I'm not compiling it by hand.

### Requirements
**P1 — Should have**
- [ ] Per-vendor scorecard: checklist completion %, average restock turnaround, readiness pass rate
- [ ] PM-visible summary (not raw data) on the subscription dashboard
- [ ] Given a restock order is marked complete, when the readiness check runs before the next guest check-in, then the outcome (pass/fail) is attributed to that vendor's record

### Open Questions
- **[Business]** Should vendors see their own scorecard? Visibility could improve performance, or could create friction with contractors who don't expect to be rated. Worth deciding before this ships, not after.

---

## Feature Area 3 — PM Subscription Dashboard & Reporting
*This is the subscription's shop window — the thing a PM actually opens.*

**What it does:**
- **Monthly report**, delivered automatically (email + in-dashboard): consumables spend per property, restock frequency, cost trend over time.
- **Consumables analytics**: which SKUs deplete fastest per property (useful for a PM deciding on tier — Economy/Standard/Premium), waste flags (frequent early restocks may indicate over-ordering or guest overuse worth investigating), cost per stay.
- **Vendor performance** (from Feature Area 2), surfaced here as part of the same monthly view rather than a separate place to check.

### User Stories
- As a PM, I want a monthly report showing what my subscription is actually doing so the fee feels earned, not just charged.
- As a PM, I want to see which consumables run out fastest at my property so I can make an informed call on whether to upgrade or downgrade the tier.
- As a PM managing several properties, I want to compare cost-per-stay across them so I can spot the outlier that's costing more than the others.

### Requirements
**P0 — Must have**
- [ ] Monthly automated report per property: consumables spend, restock count, trend vs. prior month
- [ ] Delivered via email and viewable in-dashboard — don't make the PM have to remember to log in

**P1 — Should have**
- [ ] SKU-level depletion analytics (fastest-depleting items per property)
- [ ] Cost-per-stay metric, comparable across a PM's properties
- [ ] Waste flag: an alert when a property's restock frequency is a statistical outlier vs. similar properties

### Success Metrics
- **Leading:** % of PMs who open the monthly report within 7 days of it landing (target: 60%+ by month 3)
- **Leading:** % of subscribed properties with at least one dashboard login per month
- **Lagging:** subscription churn rate at 6 and 12 months — the real test of whether this is felt as value
- **Lagging:** % of PMs who upgrade consumables tier after viewing analytics (signals the data is actionable, not just decorative)

---

## Feature Area 4 — Guest Review Aggregation
*The highest-value idea to a PM, and the one with the longest real timeline. Don't commit a launch date to this until the partnership question is answered.*

**What it does:** pulls guest reviews and ratings from Airbnb, Bookabach/Vrbo, Google, and Booking.com into a single view per property, so a PM isn't checking four platforms separately.

**Why it's flagged separately:** Airbnb, Booking.com, and Google restrict scraping under their terms of service. Google offers a Places API with limited review access — the most likely first foothold. Airbnb and Booking.com generally only expose review data through formal channel-manager partnerships, which take real time to establish and may have volume or integration prerequisites BachReady doesn't yet meet at 6–15 properties.

### Requirements
**P2 — Future, partnership-dependent**
- [ ] Google Places API integration — ratings and review text, likely the fastest path
- [ ] Airbnb/Bookabach/Booking.com — contingent on formal partnership or channel-manager relationship; not a near-term engineering task, a business-development one first

### Open Questions
- **[Business]** Who owns pursuing the Airbnb/Booking.com partnership conversation, and what's the realistic timeline? This determines whether Feature Area 4 is a 2027 feature or later.
- **[Engineering]** Once Google's API is in, is a single-platform review dashboard worth shipping on its own, or does it need at least two platforms to feel like the promised value?

---

## Feature Area 5 — Guest Order Alcohol Compliance Flow

**Status:** the *policy* for this is already fully specified in the Host Responsibility Policy document (custody chain, declaration wording, incident procedure). This section is the translation of that policy into platform requirements — the policy remains the source of truth if the two ever disagree.

### Requirements
**P0 — Must have** (alcohol is already assumed live in guest provisioning margins, so this isn't optional)
- [ ] Two-point age declaration at checkout: on adding an alcohol item, and again at final payment — matching the exact wording in Host Responsibility Policy Appendix A
- [ ] Order record retains both declaration timestamps, tied to order ID
- [ ] Custody status tracking: depot → vendor collection → property placement confirmed → property locked → guest check-in access — matching Policy Section 4.1
- [ ] Property access code issued exclusively through the existing booking check-in flow — no separate alcohol-specific access mechanism
- [ ] Incident logging, matching the template in Policy Appendix C

### Open Questions
- **[Legal]** Any platform-specific logging requirements the eventual off-licence conditions impose — flagged in Policy Appendix D, still pending legal review.

---

## Timeline Considerations

**Phase 1 — before subscription price changes are relied upon:**
Feature Area 1 (consumables automation) and Feature Area 5 (alcohol compliance) are the floor. Without Feature Area 1, the admin-hour assumption behind the subscription price doesn't hold. Without Feature Area 5, alcohol can't be sold at all, and it's already priced into guest provisioning margins.

**Phase 2 — fast follow, strengthens the price:**
Feature Area 2 (vendor performance) and Feature Area 3 (PM dashboard/reporting) — these are what make $100–150/month feel earned rather than merely charged. Ship within the first few months of subscribers being live, not year two.

**Phase 3 — longer horizon, partnership-gated:**
Feature Area 4 (review aggregation). Don't promise this to early subscribers on a specific timeline until the Airbnb/Booking.com partnership question has an answer.
