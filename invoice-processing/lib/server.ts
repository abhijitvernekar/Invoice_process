/**
 * Server-only helpers shared by the API routes: who is acting, row mapping, error responses.
 * Never import this from a "use client" component.
 */

import { SCHEMA } from '@/lib/constants';
import { asCaller, snowflake } from '@/lib/snowflake';
import type { Actor, AppRole, InvoiceRow, Stage } from '@/lib/status';
import { isSarError } from '@snowflake/sar-sdk';
import { cookies } from 'next/headers';

export const ACT_AS_COOKIE = 'invoice_act_as';

/** Demo switcher: on in `next dev` and when app.yml sets ALLOW_ACT_AS=true. */
export function actAsAllowed(): boolean {
  return process.env.NODE_ENV === 'development' || process.env.ALLOW_ACT_AS === 'true';
}

type Row = Record<string, string | null>;

/** The Snowflake user who opened the app (caller's rights); the developer under `next dev`. */
async function snowflakeUser(): Promise<string> {
  const caller = await asCaller();
  const { rows } = await caller.query<Row>('SELECT CURRENT_USER() AS U');
  return rows[0]?.U ?? '';
}

export async function getActor(): Promise<Actor> {
  const { rows } = await snowflake.query<Row>(
    `SELECT USER_NAME, DISPLAY_NAME, APP_ROLE FROM ${SCHEMA}.APP_USERS WHERE ACTIVE ORDER BY APP_ROLE, USER_NAME`,
  );
  const users = rows.map((r) => ({
    userName: r.USER_NAME ?? '',
    displayName: r.DISPLAY_NAME ?? r.USER_NAME ?? '',
    role: (r.APP_ROLE ?? 'NONE') as AppRole,
  }));
  const canSwitch = actAsAllowed();

  let who = '';
  if (canSwitch) {
    const picked = (await cookies()).get(ACT_AS_COOKIE)?.value;
    if (picked && users.some((u) => u.userName === picked)) who = picked;
  }
  if (!who) {
    try {
      who = await snowflakeUser();
    } catch (e) {
      console.error('Could not resolve the signed-in user', e);
    }
  }

  const me = users.find((u) => u.userName.toUpperCase() === who.toUpperCase());
  return {
    userName: me?.userName ?? (who || 'unknown'),
    displayName: me?.displayName ?? (who || 'Unknown user'),
    role: me?.role ?? 'NONE',
    canSwitch,
    users: canSwitch ? users : [],
  };
}

export function mapInvoice(r: Row): InvoiceRow {
  return {
    id: Number(r.INVOICE_ID),
    invoiceNumber: r.INVOICE_NUMBER ?? '',
    vendor: r.VENDOR ?? 'Unknown vendor',
    tripRef: r.TRIP_REF ?? '',
    invoiceDate: r.INVOICE_DATE ?? '',
    total: Number(r.TOTAL_AMOUNT ?? 0),
    currency: r.CURRENCY ?? 'INR',
    status: (r.STATUS ?? 'VALIDATION_FAILED') as Stage,
    assignedTransport: r.ASSIGNED_TRANSPORT_USER ?? null,
    assignedAp: r.ASSIGNED_AP_USER ?? null,
  };
}

export const INVOICE_COLUMNS = `i.INVOICE_ID, i.INVOICE_NUMBER, COALESCE(v.VENDOR_NAME, 'Unknown vendor') AS VENDOR,
  i.TRIP_REF, TO_VARCHAR(i.INVOICE_DATE, 'YYYY-MM-DD') AS INVOICE_DATE, i.TOTAL_AMOUNT, i.CURRENCY, i.STATUS,
  i.ASSIGNED_TRANSPORT_USER, i.ASSIGNED_AP_USER`;

export function failure(e: unknown, what: string): Response {
  console.error(new Date().toISOString(), what, e);
  const code = isSarError(e) ? e.details?.errorCode : undefined;
  const message =
    code === '002003'
      ? 'A required table or procedure does not exist or is not visible to the app.'
      : code === '003001'
        ? 'The app does not have the privileges it needs on the invoice schema.'
        : `Could not ${what}. Check the server log for details.`;
  return Response.json({ error: message }, { status: 500 });
}

/** Parses the 'OK|STATUS' / 'ERROR|message' string the ACT_ON_INVOICE procedure returns. */
export function parseActResult(row: Row | undefined): { ok: boolean; message: string } {
  const text = Object.values(row ?? {})[0] ?? 'ERROR|No response from the approval procedure.';
  const [kind, ...rest] = text.split('|');
  return { ok: kind === 'OK', message: rest.join('|') };
}
