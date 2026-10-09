# Clario data model

Source of truth: `supabase/migrations/20261009000001_core_schema.sql`.

## Tables

| Table | Holds |
|---|---|
| `businesses` | Name, type, country, currency (locked once money is recorded), time zone |
| `business_members` | Who belongs to which business, their role, active/revoked |
| `profiles` | Display name per user (phone/email live in Supabase Auth) |
| `products` | Name, category, SKU, selling price, optional target price, stock quantity, low-stock threshold |
| `product_costs` | Buying cost per unit — separate so it can be hidden from staff |
| `entries` | The ledger: one row per thing that happened (see kinds below) |
| `entry_lines` | Which products, how many, for how much (sales, purchases, adjustments) |
| `entry_line_costs` | Buying cost **snapshotted at the moment of sale** so later cost changes never rewrite past profit |
| `debts` | Money owed to the business: name, amount, reason, dates. No customer profile required |
| `audit_log` | Who changed what and when, for editable records (products, costs, members, debts, business) |
| `permissions`, `role_permissions` | The permission matrix |

## Ledger entry kinds

| Kind | Meaning | Counts as |
|---|---|---|
| `sale` | Goods sold, at the price actually paid | Revenue |
| `stock_purchase` | Goods bought for resale | Inventory cost — **not** an expense |
| `stock_adjustment` | Opening stock, count correction, damage, loss | No money moves |
| `expense` | Operating cost (transport, rent, …) | Expense |
| `owner_withdrawal` | Owner takes money out | **Not** an expense |
| `financing_in` | Loan / incoming financing | **Not** revenue |
| `debt_payment` | Someone pays back money they owed | Cash in, not new revenue |

Corrections: `reverse_entry()` adds an entry of the same kind with negated amounts, linked to the
original and dated the same day, so totals simply add up and both rows stay visible.

## How the figures are calculated

- **Revenue** = sum of sales.
- **Cost of goods sold** = sum of each sale line's snapshotted cost.
- **Gross profit** = revenue − cost of goods sold (only over lines whose cost is known; lines with unknown
  cost are counted and reported, never guessed).
- **Net profit** = gross profit − expenses. Withdrawals and loans are shown separately, never mixed in.
- **Product cost** = weighted average: restocking 10 at ₦700 when holding 10 at ₦500 gives ₦600.

## Permission matrix (defaults)

| Permission | Owner | Manager | Staff |
|---|:-:|:-:|:-:|
| See business, products, stock | ✓ | ✓ | ✓ |
| Record sales | ✓ | ✓ | ✓ |
| See all sales (staff: own only) | ✓ | ✓ | — |
| Record debts and payments / see debts | ✓ | ✓ | ✓ |
| Ask the assistant (limited to what the role can see) | ✓ | ✓ | ✓ |
| Create/edit products, see buying costs | ✓ | ✓ | — |
| Record and see stock purchases, adjust stock | ✓ | ✓ | — |
| See profit | ✓ | ✓ | — |
| Record and see expenses | ✓ | ✓ | — |
| Reverse (correct) entries | ✓ | ✓ | — |
| Owner withdrawals, incoming financing | ✓ | — | — |
| Business settings, staff management, subscription, audit log | ✓ | — | — |

Anyone who can see both buying costs and sale prices can work out profit, so "see costs" and
"see profit" are deliberately granted together.
