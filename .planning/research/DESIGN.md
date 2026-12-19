---
phase: "project-wide"
slug: "kuberpay-design-system"
status: draft
shadcn_initialized: false
preset: none
created: "2026-12-19"
owner: "Samyak"
reference_url: "https://capablverse.vercel.app/"
---

# KuberPay — UI Design Contract (`DESIGN.md`)

> Canonical design system and interface contract for Samyak's KuberPay frontend build (`services/frontend/`). Grounded in the `https://capablverse.vercel.app/` aesthetic reference and exact hackathon palette.

---

## 1. Design Direction & Aesthetic Principles

- **Reference:** `https://capablverse.vercel.app/`
- **Direction:** Premium, sophisticated, minimal fintech SaaS.
- **Core Visual Tone:** Warm-neutral canvas (`#F0E4D2` Cream / `#FFFFFF` White surfaces) anchored by soft slate-steel blues (`#88A5C3` Primary, `#AACDDC` Secondary) and refined neutral borders (`#D0C4B6` Taupe). High whitespace discipline, crisp 1px borders over heavy drop-shadows, tabular monospace figures for all `INR` currency amounts, `tx_id` hashes, and latency metrics.
- **Anti-Patterns to Avoid:** Generic neon dark-mode dashboards, harsh saturated `#1D4ED8` default Tailwind blue, cluttered multi-color gradients, or unaligned non-tabular currency columns.

---

## 2. Design System Stack

| Property | Value |
|----------|-------|
| Framework | React `^18.3.1` + TypeScript `~5.7.2` + Vite `^6.0.5` |
| Styling | Tailwind CSS `^4.0.0` (`@tailwindcss/vite`) with CSS custom properties in `services/frontend/src/index.css` |
| Icon Library | `lucide-react` `^0.468.0` |
| Font Stack | Clean geometric sans (`Inter` / system-ui fallback) for UI prose + `JetBrains Mono` / `ui-monospace` (`tabular-nums`) for `INR`, `tx_id`, timestamps, and telemetry readings |

---

## 3. Exact Color Palette & Semantic Tokens

| Role | Token Name | Hex | Usage |
|------|------------|-----|-------|
| **Primary** | `--kp-primary` | `#88A5C3` | Primary CTAs, active navigation indicators, active selection borders, primary chart/accent emphasis |
| **Secondary** | `--kp-secondary` | `#AACDDC` | Soft hover states, active pills, subtle focus rings, secondary badges, chart fills |
| **Cream** | `--kp-cream` | `#F0E4D2` | App shell canvas / soft warm-neutral section backgrounds, highlight strips, summary callouts |
| **Taupe** | `--kp-taupe` | `#D0C4B6` | 1px card/table/input borders, dividers, muted metadata labels, subtle separator hairlines |
| **White** | `--kp-white` | `#FFFFFF` | Primary elevated cards, form surfaces, ledger tables, header bar |

### Derived Contrast & Status Tokens (Accessibility-Safe Pairings)

- **Ink / Foreground:** Deep charcoal-slate (`#1A2433` primary text, `#4A5568` secondary text) to preserve WCAG AA contrast on `#FFFFFF` and `#F0E4D2` surfaces.
- **Primary Hover / Text on Light:** Darkened `#6E8EAE` for hover states and crisp dark-blue text on `#AACDDC` / `#F0E4D2` badges.
- **Semantic Incident States (Fintech-Specific):**
  - *Settled / Healthy (`200 OK`):* Subtle emerald tint with legible dark green text.
  - *Silent Settlement Variance (`200 VARIANCE`):* Warm amber alert surface harmonized with `#F0E4D2` Cream.
  - *Declined / Gateway `503` / Fraud `504`:* Crisp crimson border/surface for failure isolation.

---

## 4. Spacing Scale & Layout Grid

Declared base scale (multiples of 4px):

| Token | Value | Usage |
|-------|-------|-------|
| `xs` | `4px` | Icon-to-label gaps, compact badge padding |
| `sm` | `8px` | Input vertical rhythm, table cell gaps |
| `md` | `16px` | Card internal spacing, grid gutters |
| `lg` | `24px` | Section padding, two-column workspace gaps |
| `xl` | `32px` | Page-level vertical rhythm |
| `2xl` | `48px` | Major view transitions |

- **Shell Architecture:** Top service health & telemetry bar + clean `#FFFFFF` KuberPay navigation header + tabbed/routed workspace (`Payments`, `Transactions`, `Fraud Detection`, `Settlements`, `Observability / Grafana`).

---

## 5. Typography Contract

| Role | Size | Weight | Tracking / Notes |
|------|------|--------|------------------|
| Display / Page Title | `20px–24px` | `600` | Tight tracking (`-0.02em`), paired with `IN-PROD · INR` pill |
| Section Heading | `14px–16px` | `600` | Card headers with subtle `#D0C4B6` bottom border |
| Body / Control Label | `13px–14px` | `400–500` | High legibility on `#FFFFFF` and `#F0E4D2` |
| Micro / Table Header | `11px–12px` | `500–600` | Uppercase tracked labels (`0.05em`) |
| Financial / Telemetry Values | `13px–16px` | `600` | `font-mono tabular-nums` for `₹` amounts, `ms` latencies, and `tx_id` |

---

## 6. Required Frontend Interfaces (Samyak's Scope)

1. **Payments Interface:**
   - Merchant invoice selector (`INV-2041`..`INV-2044` + custom input), payment rail tiles (`UPI Collect`, `UPI QR`, `IMPS Transfer`, `Card 3DS`), merchant tier (`retail`, `enterprise`, `smb`), customer metadata, single authorization CTA (`POST /api/pay`), and 5-tx settlement batch runner.
2. **Transactions Interface:**
   - Unified transaction explorer with search (`tx_id`, `user_id`), filters (`status`, `corridor`, `merchant_tier`), latency badges, copyable `tx_id`, and clearing outcome tags (`200 OK`, `200 VARIANCE`, `5xx FAIL`).
3. **Fraud Detection Interface:**
   - Live `fraud-check` (`:8013`) health indicator, risk-evaluation pipeline visualization (`Gateway -> Fraud Check -> Ledger`), high-value (`>= ₹5,000`) transaction spotlight, and timeout/decline (`502`/`504`) anomaly breakdown.
4. **Settlements Interface:**
   - Double-entry reconciliation summary (`Authorized` vs `Settled` vs `Clearing Delta`), dedicated variance alert banner for silent HTTP `200` mismatches (`charged_inr != settled_inr`), and settlement journal table with Loki/Tempo correlation callout (`tx_id`).
5. **Grafana Dashboard Integration:**
   - Dedicated Observability tab/section inside KuberPay embedding Sanshrey's provisioned Grafana panels (Cost-of-Noise Savings + Fintech Golden Signals) plus direct external links to Grafana (`:3000`), Explore, and Alerting, with clean fallback UI when Grafana embedding is offline or blocked.

---

## 7. Copywriting & State Coverage Contract

| Element | Copy / Behavior |
|---------|-----------------|
| Primary CTA | `Authorize & Pay ₹{amount}` |
| Batch CTA | `Run 5-Tx Settlement Batch` |
| Empty State (Transactions / Settlements) | `Awaiting Transactions` — `Authorize an invoice or monitor live traffic-gen flow to inspect clearing and telemetry correlation.` |
| Silent Variance Alert | `Settlement Mismatch Detected: Gateway returned HTTP 200 while Ledger settled {settled} vs {charged} charged. Inspect tx_id in Loki & Tempo.` |
| Error / Decline State | Surface exact gateway/fraud error detail (`502`/`503`/`504`) with attempted amount and corridor |
| Boundary Safety | Never expose `/admin/*` or `/metrics` in `services/frontend/nginx.conf` |

---
*Design contract created: 2026-12-19*
