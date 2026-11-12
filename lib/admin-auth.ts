import { cookies } from 'next/headers';
import crypto from 'crypto';

const SECRET_KEY = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || 'ecotour-gwangju-secret-key-2026';
const COOKIE_NAME = 'ecotour_admin_session';
const TOKEN_MAX_AGE = 60 * 60 * 24; // 24시간 (초 단위)

export function verifyAdminPassword(input: string): boolean {
  const adminPassword = process.env.ADMIN_PASSWORD || 'ecotour2026!';
  if (!input || !adminPassword) return false;

  const inputBuf = Buffer.from(input);
  const passBuf = Buffer.from(adminPassword);
  if (inputBuf.length !== passBuf.length) return false;
  return crypto.timingSafeEqual(inputBuf, passBuf);
}

export function createAdminToken(): string {
  const now = Math.floor(Date.now() / 1000);
  const expires = now + TOKEN_MAX_AGE;
  const payload = `admin:${expires}`;
  const hmac = crypto.createHmac('sha256', SECRET_KEY).update(payload).digest('hex');
  return `${payload}.${hmac}`;
}

export function verifyAdminToken(token: string): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const [role, expStr] = payload.split(':');
  if (role !== 'admin') return false;
  const expires = parseInt(expStr, 10);
  if (isNaN(expires) || Math.floor(Date.now() / 1000) > expires) return false;

  const expectedSig = crypto.createHmac('sha256', SECRET_KEY).update(payload).digest('hex');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function getAdminSession(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return false;
    return verifyAdminToken(token);
  } catch {
    return false;
  }
}

export { COOKIE_NAME, TOKEN_MAX_AGE };
