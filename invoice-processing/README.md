# Invoice Ledger

Two-level invoice approval on Snowflake App Runtime (Next.js, serverless). Invoices are validated, approved by **Transport**, then by **Accounts Payable**, and then exported for payment upload to **Oracle**. A rejection at either level sets the status to `REJECTED`.

## Design brief

- **Who and when:** Transport and Accounts Payable approvers clearing a queue between other work, plus an auditor checking where an invoice stands, most intensely around month-end close.
- **The one question:** what is waiting on me, and how much money is stuck in each stage?
- **Focal element:** the pipeline rail across the top. Four stages as huge Fraunces numerals, each with its amount and a proportional bar, plus two off-ramps (failed validation, rejected). The viewer's own queue is flagged "Your queue".
- **Direction:** ledger paper. Warm paper (`#f3eee3`), ink-green text, a vermilion stamp accent for rejections, verdigris for approvals and ochre for waiting; dark mode is a near-black green with paper-coloured text. Fraunces for display and numerals, system sans for body. Not doing: blue SaaS cards, purple gradients, a row of identical stat tiles.
- **Signature detail:** rubber-stamp status marks (outlined, slightly rotated), on every row and in the detail drawer, and a ruled-ledger texture behind the pipeline only.
- **Next step:** open an invoice, read its validation checks and approval trail, then approve or reject in place. The Oracle-ready stage has Export CSV and Mark all uploaded.
- **Trust:** every figure is a live query on `INVOICE_APP_DB.INVOICE_APP`. Amounts are INR with Indian grouping (lakh and crore). Counts are as of page load; approval-trail times are recorded server time.

## How the workflow works

```
SUBMITTED -> validation -> PENDING_TRANSPORT -> PENDING_AP -> READY_FOR_ORACLE -> UPLOADED_TO_ORACLE
                 |                 |                |
        VALIDATION_FAILED       REJECTED         REJECTED
```

- **Validation** (`VALIDATE_INVOICES()`): required fields, amount greater than zero, net plus tax equals total, no duplicate invoice number for the vendor, active vendor, existing trip reference, and a date not in the future.
- **Who may act** is decided in the `ACT_ON_INVOICE()` procedure, not in the browser:
  - by **role** (`APP_USERS.APP_ROLE`): `TRANSPORT_APPROVER` for Transport, `AP_APPROVER` for Accounts Payable and the Oracle step;
  - by **user**: if an invoice has `ASSIGNED_TRANSPORT_USER` or `ASSIGNED_AP_USER`, only that user may act at that level.
- A level cannot be skipped: the procedure only moves an invoice out of the exact stage that level owns, and every decision is written to `INVOICE_APPROVALS`.
- Rejecting requires a comment.

## Data

Schema `INVOICE_APP_DB.INVOICE_APP`: `INVOICES`, `VENDORS`, `TRANSPORT_TRIPS`, `APP_USERS`, `INVOICE_APPROVALS`, `VALIDATION_RESULTS`, and the procedures `VALIDATE_INVOICES` and `ACT_ON_INVOICE`. The data is dummy data generated for the demo.

## Identity

In production the signed-in Snowflake user (caller's rights) is matched to `APP_USERS.USER_NAME`. For the demo, `ALLOW_ACT_AS=true` in `app.yml` shows a "Acting as" switcher so one login can try both approval levels. **Set it to `false` before real use.**

## Oracle export

`Export CSV` writes the invoices in `READY_FOR_ORACLE` using columns modelled on Oracle's AP invoices interface (`INVOICE_NUM`, `VENDOR_NUM`, `INVOICE_AMOUNT`, ...). The app does not connect to Oracle; "Mark all uploaded" records that the file was loaded.

## Develop and deploy

- Preview and deploy from the Snowsight workspace (`sar_action` preview and deploy). Do not run `npm` against the workspace mount.
- `app.yml` has an `install` phase (`npm install --include=dev`) because the font dependency was added without regenerating the lockfile.
- CI/CD: deploy with `snow app deploy` from the project root.

## Notes

- `components/welcome/` and `app/api/inventory/` come from the starter template and are unused.
- `app/api/query/` and `app/status/` are kept (`/status` is the serverless health check).
