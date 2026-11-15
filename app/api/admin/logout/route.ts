import { NextResponse } from 'next/server';
import { COOKIE_NAME, revokeAdminSessions } from '@/lib/admin-auth';

export async function POST() {
  await revokeAdminSessions();
  const response = NextResponse.json({ success: true });
  response.cookies.delete(COOKIE_NAME);
  return response;
}
