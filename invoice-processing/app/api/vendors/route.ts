import { SCHEMA } from '@/lib/constants';
import { failure } from '@/lib/server';
import { snowflake } from '@/lib/snowflake';

export const dynamic = 'force-dynamic';

type Row = Record<string, string | null>;

export async function GET() {
  try {
    const { rows } = await snowflake.query<Row>(
      `SELECT VENDOR_ID, VENDOR_NAME FROM ${SCHEMA}.VENDORS WHERE ACTIVE ORDER BY VENDOR_NAME`,
    );
    return Response.json(rows.map((r) => ({ id: Number(r.VENDOR_ID), name: r.VENDOR_NAME ?? '' })));
  } catch (e) {
    return failure(e, 'load vendors');
  }
}
