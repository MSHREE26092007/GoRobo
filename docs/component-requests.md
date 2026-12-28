# Component list requests

## Storefront

Choose **Send whole list** from the home page or shop menu, or visit `/send-list`. Paste one part per line or upload a UTF-8 TXT, CSV, TSV or single-sheet XLSX file. The maximum file size is 1 MiB. Text input is limited to 100,000 characters. A request can include up to 200 rows, with 1 to 9,999 units on each row.

For example, paste the following lines.

```text
2 x Arduino Uno
HC-SR04 x 3
10 x 220 ohm resistor
```

For a spreadsheet, use **Name** and **Qty** columns. Include each variant or specification in the name. The importer skips other columns when these headings are present. Put the quantity in its own cell as a whole number. Plain-text lines without a count default to one.

Review the names and quantities. Accept a catalog suggestion only if it describes the right part. Unlisted parts and repeated lines are allowed. Enter a name and a WhatsApp number or email and submit. The customer gets a reference for follow-up. The original file stays in the browser. Only the confirmed parts, quantities, contact information and request ID are submitted.

## Administrator

Sign in to the standalone Go RoBo admin app and select **Component lists**, or use `/#component-lists`. The tab shows an open count while viewing other dashboard sections. Use **Refresh** inside the inbox to check for new requests.

Set each unit price in rupees. **Save draft** stores work in progress, including blank rows. A blank price is different from zero. After every row is priced and saved, review the calculated component total and use **Copy quote**, **Open WhatsApp** or **Open email**. Long messages require copying the complete quote into the reply. Send it manually and select **Mark as replied**. The **Replied** tab lets you reopen a list.

This feature does not change catalog prices, create orders, reserve inventory, trigger fulfillment or send automatic messages.

## Release checklist

1. The feature spans the GoRobo storefront and the separate gorobo-admin project. Confirm that their server-side Neon connections point to the same database and branch. Each app uses its existing Postgres configuration. No new client credentials are needed.
2. The production Vercel build of the admin app applies its copy of `migrations/component-requests.sql` if the table is missing and checks access. For other environments, apply the SQL once on the shared database. The script creates a dedicated table and index. If the apps use different roles from the owner, grant the storefront role INSERT and SELECT on `id, customer_name, contact, items`, and the admin role SELECT on the table plus UPDATE on `prices_paise, replied, revision`. Keep access restricted to the two server applications.
3. Release the standalone admin app first, followed by the storefront. The migration is additive and is safe to leave in place if either UI is rolled back. Keep the table private and apply the shop's contact-data retention policy.
4. On an isolated test database, submit the sample list with synthetic contact details. Confirm that the reference, rows, and quantities match the admin inbox. Check that all unit prices start blank, that a saved draft survives a refresh and that a concurrent stale update returns HTTP 409. Review the generated reply without sending it.

## Automated checks

Run `pnpm exec vitest run lib/component-list.test.ts` in GoRobo and `node --experimental-strip-types tests/component-requests.test.mjs` with Node 22.6 or newer in gorobo-admin. Run each app's TypeScript checks and Next.js build separately.
