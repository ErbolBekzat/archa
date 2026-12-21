# Archa Phase 1 private test

Only the authenticated owner's Cloud preview runs this build with
`ARCHA_PRIVATE_PREVIEW=1`. Open `/admin/phase-one` on that preview.
The server checks the opt-in and Cloud runtime on both page and API requests.
Keep this server behind the owner-only portal. The portal provides access control.
There are no per-user permissions inside the sandbox. Do not expose the preview
process publicly or use it with real customer data.

The server keeps one synthetic store in the ignored file `.phase-one-data.json`.
Changes survive reloads. The reset arrow replaces test data with the sample shop.
Favourites are stored separately in browser local storage. Tabs share a revision
check to prevent stale saves. The single-process store and file writes are for
private testing only. This branch does not add production database tables or
change the public catalog, merchant application or real checkout.

## Test the pricing rules

- Add one pair of Sprint shoes to the storefront basket. The City collection
  promotion saves 720 сом. Placing the order reserves the selected colour and
  size. Complete or cancel the order from the reports tab.
- At the register add three Basic T-shirts. The cheapest of the three is free.
  A manual percentage replaces automatic offers on that line.
- Try fixed amounts per unit, second-item discounts, free gifts and minimum
  spend in the promotions editor. Times are local to Bishkek, inclusive to
  the minute. Minimum spend counts eligible pre-discount lines excluding
  manual overrides. Each gift campaign can add one available variant per ticket.
- The engine maximizes savings including the retail value of gifts. Items
  participating in a group cannot be reused for another discount. Large
  baskets with group offers above 100 units or excessive search complexity
  prompt a split. Pending orders count toward usage limits until cancelled.
- Completed sales retain prices and costs. Gift costs already reduce gross
  profit. Reported savings are reductions from list price, not an estimate of
  sales lost without a campaign.

## Regression checks

```sh
node_modules/.bin/tsc tests/phase-one.test.ts --target es2020 --module commonjs --skipLibCheck --outDir /tmp/archa-phase-tests
node --test /tmp/archa-phase-tests/tests/phase-one.test.js
```
