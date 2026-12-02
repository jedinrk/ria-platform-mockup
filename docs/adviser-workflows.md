# Adviser workflows: action-first trades, bulk model actions, risk profiling

Status: built in the prototype in November 2026 from the notes of an adviser
review meeting. This file records what each note became, what was decided
along the way and what was deliberately left open. The product
(`ria-platform`) has not implemented any of it yet; its gap list is in that
repository's handoff document.

## The meeting notes and what they became

| Note | Prototype behaviour | Where |
|---|---|---|
| 1a Action first, gap summary follows it | Gap summary & trades runs **1 · Choose action → Why this proposal → 2 · Gap summary (proposed trades) → Post-trade allocation**, recalculated on every change | `planning.js` `planningArea` |
| 1b Gap summary is the proposed trades, with the reasoning first | "Why this proposal" sits above the trades: the key message plus every constraint note | `recommendationNotes` |
| 1c Waive trades below an amount or a percent; minimum turnover | `waveoffMode` (amount in ₹ L, or % of the portfolio), `minTurnover` (%). A proposal under the turnover floor is waived whole, with a note | `planningMinimumTrade`, `applyTurnoverFloor` |
| 1d Long-term and short-term capital-gain budgets | Two amounts. Gain-realising sells are scaled down to fit, then buys are scaled to the remaining sells | `applyGainBudgets` |
| 1e Recommendations card redundant; export as CSV | The separate generate / preview cards are gone. **Export CSV** writes one row per trade with the key message, for execution later | `scenarioCsv` |
| 1f Actions, default Align with model | Align with model, Generate fund, Invest fund, SIP, SWP, Book losses, Book gains. The last two are also add-ons to any other action | `PLANNING_ACTIONS`, `scenarioForAction` |
| 2 Post allocation after the trades | "Allocation after the proposed trades" | `impactPanel` |
| 3 Persist the key rebalancing message | Editable, defaulted from the action and the drift; saved on the proposal as `keyMessage` and shown in the audit log and the CSV | `makeScenario` |
| 3 Non-tradeable removed from the gap | Locked holdings never enter a proposal. The "Skip locked assets" switch is gone because it is no longer optional | `scenarioForAction` (`skipLocked:true`) |
| 4a Bulk action from a model across households | Model page → "Rebalance multiple portfolios": replace holding X with Y in selected portfolios using that model; one draft proposal per portfolio | `adviser-workflows.js` |
| 4b Audit log for it | One "Model bulk action created" event per batch, plus one "Trade proposal saved" per portfolio, linked by `batchId` | `activityEvents` |
| 5 Risk profiling tab, admin mapping | **Risk profiles** in the main menu: profile cards and an admin table of score band → default model | `riskProfilePage` |
| Run as a container | `Dockerfile` (JDK `jwebserver` on 8080) and a Conductor run script in `.conductor/settings.toml` | — |

## Decisions

- **Tab 4 no longer generates cash events.** Generate fund, Invest fund, SIP
  and SWP are actions on tab 3, so the same waivers, budgets, rationale and
  export apply to them. Tab 4 keeps the cash-event history and the household
  plan, and its buttons open tab 3 with the action chosen. Two generators for
  the same thing would drift apart.
- **SIP and SWP amounts are a 12-month total**, staged monthly. The label says
  so; an earlier draft labelled it "monthly" while the engine treated it as the
  total.
- **When nothing can be traded, the default message says so** rather than
  claiming the trades reduce drift from 8.7 to 8.7 pp.
- **Risk score bands are illustrative.** 0–39 / 40–69 / 70–100 come from no
  source. The mapping never reassigns a portfolio; the approved target stays
  the source of truth.

## Left open, and why

- **The bulk action changes portfolios, not the model.** The note reads as
  "change it on the model and every portfolio follows". That is a model
  revision with a rollout, which the Models area already has; replacing a
  constituent there would need equivalence groups (which security replaces
  which) that no source supplies. Needs a product decision before building.
- **Invest fund can increase class drift.** It buys by holding-level gap, so
  on Mehta Joint ₹20 L goes partly to Silver ETF and Bitcoin although
  Alternatives is already over target (drift 8.7 → 9.8 pp). This is the same on
  `main` before this work. Not changed here because the product's
  `RebalanceEngine` is tested against golden fixtures generated from this
  prototype; a behaviour change belongs in both places at once, deliberately.
- **Locked holdings still count in drift.** They are out of the trades but in
  the post-trade allocation, which is correct (they are still owned) but means
  a portfolio can stay over threshold with nothing to trade. The notes explain
  which class cannot be closed by trading.

## Storage

New keys, additive: `portfolio-risk-profile-mapping-v1` and
`portfolio-bulk-rebalance-events-v1`. Saved scenarios gain `action`,
`keyMessage`, `label` and `batchId`; older scenarios without them still render,
so the client storage key was not bumped.
