import { ACT_AS_COOKIE, actAsAllowed, failure, getActor } from '@/lib/server';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return Response.json(await getActor());
  } catch (e) {
    return failure(e, 'load your profile');
  }
}

/** Demo switcher: choose which registered approver to act as. */
export async function POST(request: Request) {
  try {
    if (!actAsAllowed()) return Response.json({ error: 'Switching users is disabled.' }, { status: 403 });
    const body = (await request.json()) as { userName?: string };
    const actor = await getActor();
    if (!actor.users.some((u) => u.userName === body.userName)) {
      return Response.json({ error: 'Unknown user.' }, { status: 400 });
    }
    (await cookies()).set(ACT_AS_COOKIE, body.userName as string, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 12,
    });
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e, 'switch user');
  }
}
