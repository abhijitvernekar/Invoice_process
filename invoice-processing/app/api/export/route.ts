import { SCHEMA } from '@/lib/constants';
import { failure, getActor } from '@/lib/server';
import { snowflake } from '@/lib/snowflake';

export const dynamic = 'force-dynamic';

type Row = Record<string, string | null>;

const COLUMNS = [
  'INVOICE_NUM',
  'INVOICE_TYPE_LOOKUP_CODE',
  'INVOICE_DATE',
  'VENDOR_NUM',
  'VENDOR_SITE_CODE',
  'INVOICE_AMOUNT',
  'INVOICE_CURRENCY_CODE',
  'PAYMENT_METHOD_CODE',
  'TERMS_DATE',
  'GL_DATE',
  'PO_NUMBER',
  'DESCRIPTION',
  'SOURCE',
];

function csvCell(value: string | null): string {
  const text = value ?? '';
  // Quote values with separators and neutralise spreadsheet formulas.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV of invoices cleared by both approvals, laid out like Oracle's AP invoices interface. */
export async function GET() {
  try {
    const actor = await getActor();
    if (actor.role !== 'AP_APPROVER') {
      return Response.json({ error: 'Only Accounts Payable approvers can export.' }, { status: 403 });
    }
    const { rows } = await snowflake.query<Row>(
      `SELECT i.INVOICE_NUMBER AS INVOICE_NUM,
              'STANDARD' AS INVOICE_TYPE_LOOKUP_CODE,
              TO_VARCHAR(i.INVOICE_DATE, 'DD-MON-YYYY') AS INVOICE_DATE,
              v.ORACLE_SUPPLIER_NUM AS VENDOR_NUM,
              v.SITE AS VENDOR_SITE_CODE,
              TO_VARCHAR(i.TOTAL_AMOUNT, 'FM999999999990.00') AS INVOICE_AMOUNT,
              i.CURRENCY AS INVOICE_CURRENCY_CODE,
              'EFT' AS PAYMENT_METHOD_CODE,
              TO_VARCHAR(i.DUE_DATE, 'DD-MON-YYYY') AS TERMS_DATE,
              TO_VARCHAR(CURRENT_DATE(), 'DD-MON-YYYY') AS GL_DATE,
              i.TRIP_REF AS PO_NUMBER,
              'Transport ' || i.TRIP_REF AS DESCRIPTION,
              'SNOWFLAKE_INVOICE_APP' AS SOURCE
       FROM ${SCHEMA}.INVOICES i JOIN ${SCHEMA}.VENDORS v ON v.VENDOR_ID = i.VENDOR_ID
       WHERE i.STATUS = 'READY_FOR_ORACLE' ORDER BY i.INVOICE_ID`,
    );
    const lines = [COLUMNS.join(',')];
    for (const r of rows) lines.push(COLUMNS.map((c) => csvCell(r[c] ?? null)).join(','));
    const day = new Date().toISOString().slice(0, 10);
    return new Response(`${lines.join('\n')}\n`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="oracle-ap-invoices-${day}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (e) {
    return failure(e, 'export invoices');
  }
}
