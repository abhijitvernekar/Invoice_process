import { SCHEMA } from '@/lib/constants';
import { INVOICE_COLUMNS, failure, mapInvoice } from '@/lib/server';
import { snowflake } from '@/lib/snowflake';
import type { InvoiceDetail } from '@/lib/status';

export const dynamic = 'force-dynamic';

type Row = Record<string, string | null>;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    if (!/^\d+$/.test(id)) return Response.json({ error: 'Invalid invoice id.' }, { status: 400 });

    const [inv, checks, timeline] = await Promise.all([
      snowflake.query<Row>(
        `SELECT ${INVOICE_COLUMNS}, i.NET_AMOUNT, i.TAX_AMOUNT, TO_VARCHAR(i.DUE_DATE, 'YYYY-MM-DD') AS DUE_DATE,
                i.REJECTED_AT_LEVEL, i.REJECTION_REASON, v.ORACLE_SUPPLIER_NUM, v.SITE
         FROM ${SCHEMA}.INVOICES i LEFT JOIN ${SCHEMA}.VENDORS v ON v.VENDOR_ID = i.VENDOR_ID
         WHERE i.INVOICE_ID = ?::NUMBER`,
        { binds: [id] },
      ),
      snowflake.query<Row>(
        `SELECT RULE_CODE, PASSED, MESSAGE FROM ${SCHEMA}.VALIDATION_RESULTS
         WHERE INVOICE_ID = ?::NUMBER ORDER BY PASSED, RULE_CODE`,
        { binds: [id] },
      ),
      snowflake.query<Row>(
        `SELECT LEVEL, ACTION, ACTED_BY, ACTED_ROLE, COMMENT, TO_VARCHAR(ACTED_AT, 'YYYY-MM-DD HH24:MI') AS ACTED_AT
         FROM ${SCHEMA}.INVOICE_APPROVALS WHERE INVOICE_ID = ?::NUMBER ORDER BY ACTED_AT, EVENT_ID`,
        { binds: [id] },
      ),
    ]);

    const r = inv.rows[0];
    if (!r) return Response.json({ error: 'Invoice not found.' }, { status: 404 });
    const body: InvoiceDetail = {
      invoice: {
        ...mapInvoice(r),
        net: Number(r.NET_AMOUNT ?? 0),
        tax: Number(r.TAX_AMOUNT ?? 0),
        dueDate: r.DUE_DATE ?? '',
        rejectedAtLevel: r.REJECTED_AT_LEVEL ?? null,
        rejectionReason: r.REJECTION_REASON ?? null,
        supplierNum: r.ORACLE_SUPPLIER_NUM ?? null,
        site: r.SITE ?? null,
      },
      checks: checks.rows.map((c) => ({
        rule: c.RULE_CODE ?? '',
        passed: String(c.PASSED).toLowerCase() === 'true',
        message: c.MESSAGE ?? '',
      })),
      timeline: timeline.rows.map((t) => ({
        level: t.LEVEL ?? '',
        action: t.ACTION ?? '',
        actedBy: t.ACTED_BY ?? '',
        actedRole: t.ACTED_ROLE ?? '',
        comment: t.COMMENT ?? null,
        actedAt: t.ACTED_AT ?? '',
      })),
    };
    return Response.json(body);
  } catch (e) {
    return failure(e, 'load the invoice');
  }
}
