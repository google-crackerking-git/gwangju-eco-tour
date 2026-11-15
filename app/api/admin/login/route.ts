import { NextRequest, NextResponse } from 'next/server';
import {
  verifyAdminPassword,
  createAdminToken,
  isAdminAuthConfigured,
  checkLoginRateLimit,
  recordLoginFailure,
  clearLoginFailures,
  COOKIE_NAME,
  TOKEN_MAX_AGE,
} from '@/lib/admin-auth';

function getClientKey(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const firstIp = forwarded.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  return realIp || 'unknown';
}

export async function POST(request: NextRequest) {
  if (!isAdminAuthConfigured()) {
    return NextResponse.json(
      { success: false, error: '서버에 관리자 인증 환경변수가 설정되지 않았습니다.' },
      { status: 503 }
    );
  }

  const clientKey = getClientKey(request);
  const rateCheck = checkLoginRateLimit(clientKey);
  if (!rateCheck.allowed) {
    const retryAfter = rateCheck.retryAfterSec ?? 60;
    return NextResponse.json(
      {
        success: false,
        error: `로그인 시도가 너무 많습니다. ${Math.ceil(retryAfter / 60)}분 후 다시 시도해주세요.`,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(retryAfter) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: '잘못된 요청 형식입니다.' },
      { status: 400 }
    );
  }

  const password =
    body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>).password
      : undefined;

  if (typeof password !== 'string' || !password) {
    return NextResponse.json(
      { success: false, error: '비밀번호를 입력해주세요.' },
      { status: 400 }
    );
  }

  try {
    if (!verifyAdminPassword(password)) {
      const failResult = recordLoginFailure(clientKey);
      if (failResult.locked && failResult.retryAfterSec) {
        return NextResponse.json(
          {
            success: false,
            error: `비밀번호를 여러 번 잘못 입력하여 일시적으로 제한되었습니다. ${Math.ceil(
              failResult.retryAfterSec / 60
            )}분 후 다시 시도해주세요.`,
          },
          {
            status: 429,
            headers: { 'Retry-After': String(failResult.retryAfterSec) },
          }
        );
      }

      return NextResponse.json(
        { success: false, error: '비밀번호가 일치하지 않습니다.' },
        { status: 401 }
      );
    }

    clearLoginFailures(clientKey);
    const token = createAdminToken();
    const response = NextResponse.json({ success: true });

    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: TOKEN_MAX_AGE,
    });

    return response;
  } catch (error) {
    console.error('[Admin Login Error]', error);
    return NextResponse.json(
      { success: false, error: '로그인 처리 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
