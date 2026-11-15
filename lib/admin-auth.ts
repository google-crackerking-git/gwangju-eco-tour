import crypto from 'crypto';
import { cookies } from 'next/headers';
import { getFirebaseAdmin } from '@/lib/firebase-admin';

const COOKIE_NAME = 'ecotour_admin_session';
const TOKEN_MAX_AGE = 60 * 60 * 24; // 24시간 (초 단위)

// 로그인 브루트포스 방어용 메모리 기반 레이트 리미터 (15분 내 5회 실패 시 15분 차단)
const MAX_LOGIN_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;

interface LoginAttemptState {
  count: number;
  firstAttemptAt: number;
  lockedUntil: number;
}

const loginAttempts = new Map<string, LoginAttemptState>();

function cleanupExpiredAttempts(now: number) {
  if (loginAttempts.size < 500) return;
  for (const [key, state] of loginAttempts.entries()) {
    const expiredWindow = now - state.firstAttemptAt > ATTEMPT_WINDOW_MS;
    const expiredLock = state.lockedUntil === 0 || now > state.lockedUntil;
    if (expiredWindow && expiredLock) {
      loginAttempts.delete(key);
    }
  }
}

export function checkLoginRateLimit(clientKey: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  cleanupExpiredAttempts(now);

  const state = loginAttempts.get(clientKey);
  if (!state) return { allowed: true };

  if (state.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((state.lockedUntil - now) / 1000),
    };
  }

  if (now - state.firstAttemptAt > ATTEMPT_WINDOW_MS) {
    loginAttempts.delete(clientKey);
  }

  return { allowed: true };
}

export function recordLoginFailure(clientKey: string): { locked: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const prev = loginAttempts.get(clientKey);

  if (!prev || now - prev.firstAttemptAt > ATTEMPT_WINDOW_MS) {
    loginAttempts.set(clientKey, {
      count: 1,
      firstAttemptAt: now,
      lockedUntil: 0,
    });
    return { locked: false };
  }

  const nextCount = prev.count + 1;
  if (nextCount >= MAX_LOGIN_ATTEMPTS) {
    const lockedUntil = now + LOCKOUT_MS;
    loginAttempts.set(clientKey, {
      count: nextCount,
      firstAttemptAt: prev.firstAttemptAt,
      lockedUntil,
    });
    return {
      locked: true,
      retryAfterSec: Math.ceil(LOCKOUT_MS / 1000),
    };
  }

  loginAttempts.set(clientKey, {
    ...prev,
    count: nextCount,
  });
  return { locked: false };
}

export function clearLoginFailures(clientKey: string): void {
  loginAttempts.delete(clientKey);
}

function getSigningKey(): Buffer | null {
  const baseSecret =
    process.env.ADMIN_SESSION_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET;

  if (!baseSecret) return null;

  // 도메인 분리된 파생 서명 키 사용
  return crypto
    .createHmac('sha256', baseSecret)
    .update('ecotour-admin-session-v1')
    .digest();
}

export function isAdminAuthConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && getSigningKey());
}

export function verifyAdminPassword(input: unknown): boolean {
  if (typeof input !== 'string' || !input) return false;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword) return false;

  // 고정 길이 SHA-256 해시 비교로 비밀번호 길이 추론까지 차단
  const inputDigest = crypto.createHash('sha256').update(input, 'utf8').digest();
  const passDigest = crypto.createHash('sha256').update(adminPassword, 'utf8').digest();
  return crypto.timingSafeEqual(inputDigest, passDigest);
}

export function createAdminToken(): string {
  const key = getSigningKey();
  if (!key) {
    throw new Error('관리자 세션 서명 키가 설정되지 않았습니다.');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const expires = nowSec + TOKEN_MAX_AGE;
  const payload = `admin:${nowSec}:${expires}`;
  const sig = crypto.createHmac('sha256', key).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyAdminToken(token: string): { valid: boolean; iat?: number } {
  if (!token || typeof token !== 'string') return { valid: false };
  const key = getSigningKey();
  if (!key) return { valid: false };

  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payload, sig] = parts;

  const payloadParts = payload.split(':');
  if (payloadParts.length !== 3) return { valid: false };
  const [role, iatStr, expStr] = payloadParts;

  if (role !== 'admin') return { valid: false };
  const iat = parseInt(iatStr, 10);
  const expires = parseInt(expStr, 10);
  const nowSec = Math.floor(Date.now() / 1000);
  if (Number.isNaN(iat) || Number.isNaN(expires) || nowSec > expires) {
    return { valid: false };
  }

  const expectedSig = crypto.createHmac('sha256', key).update(payload).digest('hex');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) return { valid: false };
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return { valid: false };

  return { valid: true, iat };
}

const REVOCATION_DOC_PATH = { collection: 'admin_security', doc: 'session_policy' };

/**
 * 로그아웃 시 현재 시각 기준 이전 발급 토큰을 서버 측에서도 무효화합니다.
 */
export async function revokeAdminSessions(): Promise<void> {
  try {
    const { db } = getFirebaseAdmin();
    const revokedBeforeSec = Math.floor(Date.now() / 1000);
    await db
      .collection(REVOCATION_DOC_PATH.collection)
      .doc(REVOCATION_DOC_PATH.doc)
      .set({ revokedBeforeSec, updatedAt: new Date().toISOString() }, { merge: true });
  } catch (error) {
    console.error('[Admin Session Revoke Error]', error);
  }
}

export async function getAdminSession(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return false;

    const verified = verifyAdminToken(token);
    if (!verified.valid || verified.iat === undefined) return false;

    // 서버 측 토큰 무효화 타임스탬프 확인
    try {
      const { db } = getFirebaseAdmin();
      const doc = await db
        .collection(REVOCATION_DOC_PATH.collection)
        .doc(REVOCATION_DOC_PATH.doc)
        .get();
      const revokedBeforeSec = doc.data()?.revokedBeforeSec;
      if (typeof revokedBeforeSec === 'number' && verified.iat <= revokedBeforeSec) {
        return false;
      }
    } catch {
      // Firestore 일시 오류 시에는 서명/만료 검증 결과만 유지
    }

    return true;
  } catch {
    return false;
  }
}

export { COOKIE_NAME, TOKEN_MAX_AGE };
