import { SCHEMA } from '@/lib/constants';
import { INVOICE_COLUMNS, failure, getActor, mapInvoice } from '@/lib/server';
import { snowflake } from '@/lib/snowflake';
import { STAGES, type InvoiceList } from '@/lib/status';

export const dynamic = 'force-dynamic';

type Row = Record<string, string | null>;

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const stage = params.get('stage');
    const q = params.get('q')?.trim();
    const limit = Math.min(Math.max(Number.parseInt(params.get('limit') ?? '25', 10) || 25, 1), 100);
    const offset = Math.max(Number.parseInt(params.get('offset') ?? '0', 10) || 0, 0);

    const where: string[] = [];
    const binds: string[] = [];
    if (stage && (STAGES as string[]).includes(stage)) {
      where.push('i.STATUS = ?');
      binds.push(stage);
    }
    if (q) {
      where.push('(i.INVOICE_NUMBER ILIKE ? OR v.VENDOR_NAME ILIKE ? OR i.TRIP_REF ILIKE ?)');
      const like = `%${q.replace(/[%_]/g, '')}%`;
      binds.push(like, like, like);
    }

    const { rows } = await snowflake.query<Row>(
      `SELECT ${INVOICE_COLUMNS}, COUNT(*) OVER () AS TOTAL_ROWS
       FROM ${SCHEMA}.INVOICES i LEFT JOIN ${SCHEMA}.VENDORS v ON v.VENDOR_ID = i.VENDOR_ID
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY i.UPDATED_AT DESC, i.INVOICE_ID DESC
       LIMIT ${limit} OFFSET ${offset}`,
      { binds },
    );
    const body: InvoiceList = { rows: rows.map(mapInvoice), total: Number(rows[0]?.TOTAL_ROWS ?? 0) };
    return Response.json(body);
  } catch (e) {
    return failure(e, 'load invoices');
  }
}

interface NewInvoice {
  invoiceNumber?: string;
  vendorId?: number | string;
  tripRef?: string;
  invoiceDate?: string;
  net?: number | string;
  tax?: number | string;
  total?: number | string;
}

/** Submit an invoice, then run the validation checks on it. */
export async function POST(request: Request) {
  try {
    const actor = await getActor();
    if (actor.role === 'VIEWER' || actor.role === 'NONE') {
      return Response.json({ error: 'Your role cannot submit invoices.' }, { status: 403 });
    }
    const b = (await request.json()) as NewInvoice;
    const number = String(b.invoiceNumber ?? '').trim();
    if (!number || !b.vendorId || !b.invoiceDate) {
      return Response.json({ error: 'Invoice number, vendor and date are required.' }, { status: 400 });
    }

    await snowflake.query(
      `INSERT INTO ${SCHEMA}.INVOICES
         (INVOICE_NUMBER, VENDOR_ID, TRIP_REF, INVOICE_DATE, DUE_DATE, NET_AMOUNT, TAX_AMOUNT, TOTAL_AMOUNT, STATUS)
       SELECT ?, ?::NUMBER, NULLIF(?, ''), TO_DATE(?), DATEADD(day, 30, TO_DATE(?)),
              ?::NUMBER(14,2), ?::NUMBER(14,2), ?::NUMBER(14,2), 'SUBMITTED'`,
      {
        binds: [
          number,
          String(b.vendorId),
          String(b.tripRef ?? '').trim(),
          b.invoiceDate,
          b.invoiceDate,
          String(b.net ?? 0),
          String(b.tax ?? 0),
          String(b.total ?? 0),
        ],
      },
    );
    const created = await snowflake.query<Row>(
      `SELECT MAX(INVOICE_ID) AS ID FROM ${SCHEMA}.INVOICES WHERE INVOICE_NUMBER = ? AND VENDOR_ID = ?::NUMBER`,
      { binds: [number, String(b.vendorId)] },
    );
    const id = Number(created.rows[0]?.ID);

    await snowflake.query(`CALL ${SCHEMA}.VALIDATE_INVOICES()`);
    const after = await snowflake.query<Row>(`SELECT STATUS FROM ${SCHEMA}.INVOICES WHERE INVOICE_ID = ?::NUMBER`, {
      binds: [String(id)],
    });
    const status = after.rows[0]?.STATUS ?? 'VALIDATION_FAILED';
    await snowflake.query(
      `INSERT INTO ${SCHEMA}.INVOICE_APPROVALS (INVOICE_ID, LEVEL, ACTION, ACTED_BY, ACTED_ROLE, COMMENT)
       VALUES (?::NUMBER, 'VALIDATION', ?, ?, ?, ?)`,
      {
        binds: [
          String(id),
          status === 'VALIDATION_FAILED' ? 'FAILED' : 'PASSED',
          actor.userName.toUpperCase(),
          actor.role,
          status === 'VALIDATION_FAILED' ? 'One or more checks failed' : 'All checks passed',
        ],
      },
    );
    return Response.json({ id, status });
  } catch (e) {
    return failure(e, 'submit the invoice');
  }
}
