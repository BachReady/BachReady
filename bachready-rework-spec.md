# BachReady Build Spec (rev. 3) — The Visit Rework

**This supersedes the structure of rev. 2, not its engineering.** Nearly everything built so far stays: the database, permissions model, photo review, encrypted access info, stock tracking, cost/margin protection, packing dashboard. What changes is what the app is *organised around*.

---

## 1. What changed and why

Rev. 2 built a property operations platform with guest provisioning attached. The primary object was the property; a property manager was the primary user; readiness scoring was the core value.

That was wrong for this business. The corrected model:

> **BachReady's product is the visit.** One person arrives at the property before the guest — usually the property's existing cleaner, sometimes BachReady's own staff. They bring the guest's grocery order, the week's consumables, and any welcome items the host bought. While there, they run the readiness checks. The property is cleared as "BachReady."

Everything hangs off that visit. The app failed usability testing not because individual screens were broken, but because it made users navigate property → booking → checklist → order as separate destinations. Nobody works that way. A fulfiller thinks: *what am I doing at this house today, and what do I need to bring.*

**This is a reorganisation, not a rebuild.** The rework is navigation and screen assembly. The schema, RLS policies, triggers, encryption, and business logic underneath are sound and stay.

## 2. Business model (as it now stands)

| Who | Pays for | Gets |
|---|---|---|
| **Guest** | Their own groceries / curated package | Provisioning stocked in the home before arrival, no interaction needed |
| **Host / PM** | Monthly subscription (first 30 days free for early customers) | Readiness clearance, consumables provisioning, preferential rates on host-purchased welcome gifts |
| **Host / PM** | Nothing for guest provisioning | It's free — it's the adoption driver and the launch core |

Revenue at launch: margin on guest orders + host subscriptions + margin on consumables and welcome items.

**Positioning line to a host/PM**: reduce your workload, get control of consumables, cut opex, and unlock better reviews by delighting guests.

## 3. The primary object: `visits`

A visit is one fulfiller attendance at one property, tied to a booking. It is the thing the fulfiller opens, the thing the host checks the status of, and the thing that generates revenue.

A visit carries:
- **Collection manifest** — what to pick up from the depot: guest order lines, consumables restock, host welcome items
- **The clean** (optional, PM-scoped — see §4)
- **BachReady readiness check** — the standard, tailored per property
- **Outcome** — cleared as BachReady, or not, with reasons

Existing `bookings`, `orders`, `order_lines`, `task_runs`, `property_consumable_par` tables all feed this. The visit is largely an assembly and navigation layer over data that already exists, plus its own status.

## 4. Two scopes, kept visibly separate

This distinction is commercially important and must be visible in the UI:

**The clean** — scoped, priced, and paid by the PM/host under their existing arrangement with their cleaner. Linen, bathrooms, whatever they've agreed. **BachReady does not define this.** At most the app *hosts* the PM's own checklist so it lives in one place instead of a text message. Optional; some PMs won't use it.

**The BachReady layer** — stock the order, handle consumables, run readiness checks, confirm secure. This is what the subscription and fulfilment fee cover.

When the fulfiller is BachReady's own staff, the first section simply doesn't appear.

Blurring these in the interface would blur them in the commercial relationship. Keep them labelled distinctly.

## 5. The fulfiller screen — one sequence, not four destinations

Mobile-first. This is used on a phone, possibly in a cold house, between jobs. Everything is one downward sequence:

```
Today · Lakefront Villa · 11:00

COLLECT FROM DEPOT
  Guest order — Whitfield, 6 items          [ collected ]
  Weekly consumables — 4 items              [ collected ]
  Host welcome gift — 1 item                [ collected ]

YOUR CLEAN                        (only if PM has provided a scope)
  [PM's own checklist items]

BACHREADY
  1. Stock the guest order
  2. Readiness checks            [ the standard, see §6 ]
  3. Consumables cupboard check  [ generates next order ]
  4. Property secured
  ─────────────────────────────
  ✓ Mark property BachReady
```

Rules:
- No dead ends. Every completed step advances to the next automatically.
- Always show what's left and what's next.
- A clear finish state — the fulfiller should know unambiguously when they're done and can leave.
- Photo-required items use the existing upload → PM review → lock flow unchanged.

## 6. The BachReady standard (default readiness checklist)

Every property starts with this. The PM/host can add, remove, or adjust items — but the default exists so onboarding is one click, not a writing exercise, and so the badge means something consistent across properties.

Note that these are **presentation and assurance** items, deliberately distinct from cleaning scope. A clean property and a property that feels welcoming are different things, and the second is what generates reviews.

1. **Temperature set** — winter 23°C heat mode, summer 20°C cool mode
2. **Dining table set**
3. **Kitchen clean and nicely presented**
4. **Lounge dressed** — cushions placed, room vacuumed
5. **Bathrooms spotless** — soaps, papers and cosmetics topped up
6. **Beds made and looking cozy**
7. **Consumables cupboard checked** — products ordered as required (see §7)
8. **Property secured** — existing security checklist section

Per-property additions are expected (fresh flowers on the entry table, log burner laid, etc.) and should be easy to add.

## 7. Consumables reorder lives inside the readiness check

Item 7 above is not a separate workflow. Counting the cupboard against the property's par levels **is** a readiness step, and anything below par automatically generates the restock order for the fulfiller's next visit.

This replaces the earlier flag-and-approve design. It's better because:
- Every visit generates the next order automatically — recurring revenue by default, not by someone remembering
- Restocking happens because the check requires it, not because a vendor chose to raise a flag
- Consumables are typically ordered on an off-peak day and collected from the depot in exact quantities, often alongside a guest order for the same property

Approval/budget settings per property remain as previously specified.

## 8. The host / PM view

One question answered on arrival, not a portfolio dashboard with tabs:

> **Is my property BachReady for the next guest — and what has it cost me this month?**

Per property: next arrival, visit status, readiness state, any photos awaiting review, consumables spend to date. Everything else (catalogue, settings, par levels, access info) sits behind that, not in front of it.

## 9. Catalogue overhaul — no code required

**This is urgent and independent of the rework.** The current catalogue reads like a supermarket line item list. The brand *is* the product selection.

Replace generic entries with real, named NZ producers — Lewis Road Creamery milk, handmade truffles, named bakeries, regional wine (when licensing permits). The `origin_story` field should be the main event in the guest UI, not a badge bolted onto a commodity name. `is_local_nz` stays, but provenance should be the default presentation, not an exception.

This is a content task — you sitting down with a list of suppliers, not Claude Code writing anything. Do it in parallel with the rework.

## 10. Distribution (unchanged constraints, restated)

- **PMS automated pre-arrival messaging** is the primary route — set a template once, every guest receives the link. Works cleanly for direct bookings, Bookabach/Vrbo, and Booking.com.
- **Airbnb remains constrained.** A PMS sending through Airbnb's messaging channel is still subject to Airbnb's off-platform policy — the tool doesn't change the content rules. Don't assume coverage; check the pilot property's booking mix.
- **In-property "Powered by BachReady"** cards or signage sidestep the policy entirely and build brand with every guest. Misses the pre-arrival window on first stay; works for mid-stay and repeat.
- **Provide comms templates** to hosts/PMs so distribution is a one-time setup, not per-booking effort.

## 11. Build order for the rework

1. **`visits` table and the fulfiller sequence screen** — the single highest-value change. Assembles existing checklist, order, consumables and security data into one flow.
2. **Default BachReady standard checklist**, seeded to every property on creation, editable per property.
3. **Consumables check as a readiness step**, generating the next restock order.
4. **Host/PM home view** — the "is my property ready + what did it cost" screen.
5. **Milestone 4 (Stripe)** — still outstanding, still needed before real orders can be taken.
6. Catalogue content overhaul (parallel, no code).

## 12. Unchanged and still deferred

Alcohol (blocked on legal advice). Notification infrastructure (build when the restock approval flow needs it). Special-request/concierge button (post-pilot). Contractor sourcing marketplace (separate strategy conversation). Live supplier SKU integration (needs commercial agreements, not code). Holding guest grocery stock (per-item `stocked` flag exists; consumables first). Hotel expansion, GSAssets, driver marketplace.
