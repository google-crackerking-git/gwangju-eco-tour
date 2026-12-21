import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: '개인정보 처리방침 | 광주에코투어',
  description: '광주에코투어 개인정보 처리방침, 접속 IP 6개월 보관 및 파기 기준, GPS 비수집 원칙 안내',
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* 상단 헤더 */}
      <header
        className="sticky top-0 z-20 px-4 py-3.5 text-white shadow-sm"
        style={{
          background: 'linear-gradient(135deg, #162E6E 0%, #1E448A 58%, #216E4E 100%)',
        }}
      >
        <div className="mx-auto max-w-3xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">🔒</span>
            <div>
              <h1 className="text-base sm:text-lg font-black leading-tight">개인정보 처리방침</h1>
              <p className="text-[11px] text-blue-100/90">광주에코투어 (팀 방송대 코드아이)</p>
            </div>
          </div>
          <Link
            href="/"
            className="rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-1.5 text-xs font-bold text-white transition-colors shrink-0"
          >
            ← 지도로 돌아가기
          </Link>
        </div>
      </header>

      {/* 본문 */}
      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-8 space-y-5 text-xs sm:text-sm leading-relaxed">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-2">
          <p className="text-slate-700">
            팀 <strong>&apos;방송대 코드아이&apos;</strong>(이하 &apos;운영자&apos;)는 「개인정보 보호법」 및 관련 법령을 준수하며,
            『광주에코투어』 이용자의 개인정보를 안전하게 보호하기 위하여 다음과 같이 개인정보 처리방침을 수립·공개합니다.
          </p>
          <p className="text-[11px] text-slate-500">시행일자: 2026년 12월 21일</p>
        </div>

        {/* 제1조 */}
        <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-2.5">
          <h2 className="text-sm sm:text-base font-extrabold text-blue-950">
            제1조 (수집하는 개인정보 항목 및 수집 목적)
          </h2>
          <div className="space-y-2 text-slate-700">
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5 space-y-1">
              <p className="font-bold text-slate-900">1. 서비스 이용 과정에서 자동 수집되는 정보 (비로그인 포함)</p>
              <p>• <strong>수집 항목:</strong> 접속 IP 주소, 접속 일시, 브라우저 정보(User-Agent)</p>
              <p>
                • <strong>수집 목적:</strong> 사이버 범죄 예방, 비정상 접근·부정 이용 방지 및 보안 대응,
                일일·누적 방문자 통계 산출(동일 IP 1일 1회 중복 제거)
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5 space-y-1">
              <p className="font-bold text-slate-900">2. 소셜 로그인(카카오) 이용 시 선택 수집 정보</p>
              <p>• <strong>수집 항목:</strong> 카카오 계정 식별자, 닉네임, 프로필 이미지</p>
              <p>• <strong>수집 목적:</strong> 즐겨찾기, 방문기록, 탄소중립 에코 리포트, 미니게임 에코포인트 저장 및 조회</p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 space-y-1">
              <p className="font-bold text-emerald-950">3. GPS 위치 정보 비수집·비저장 원칙</p>
              <p className="text-emerald-900">
                지도 위 &apos;내 위치&apos; 표시 기능은 이용자 기기 브라우저 메모리에서만 일회성으로 화면에 표시되며,
                <strong> 서버로 전송하거나 데이터베이스·브라우저 저장소에 일절 저장하지 않습니다.</strong>
              </p>
            </div>
          </div>
        </section>

        {/* 제2조 */}
        <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-2.5">
          <h2 className="text-sm sm:text-base font-extrabold text-blue-950">
            제2조 (개인정보의 보유 및 이용 기간)
          </h2>
          <ul className="list-disc pl-5 space-y-1.5 text-slate-700">
            <li>
              <strong>접속 IP 주소 및 접속 로그:</strong> 사이버 범죄 예방 및 보안 대응을 위해 수집일로부터{' '}
              <strong className="text-blue-900">6개월(180일)간 보관</strong>하며, 보유 기간 경과 시 지체 없이
              자동 파기(영구 삭제)합니다.
            </li>
            <li>
              <strong>카카오 로그인 연동 데이터(즐겨찾기·방문기록·에코포인트):</strong> 이용자의 삭제 요청 또는
              서비스 종료 시 지체 없이 파기합니다.
            </li>
            <li>
              <strong>방문자 수 집계 통계(일별·누적 합계):</strong> 개인을 식별할 수 없는 비식별 숫자 합계만 유지됩니다.
            </li>
          </ul>
        </section>

        {/* 제3조 */}
        <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-2.5">
          <h2 className="text-sm sm:text-base font-extrabold text-blue-950">
            제3조 (개인정보의 파기 절차 및 방법)
          </h2>
          <p className="text-slate-700">
            운영자는 보유 기간(접속 IP 로그 6개월)이 경과하거나 처리 목적이 달성된 개인정보를 복구·재생할 수 없는
            전자적 방법(데이터베이스 만료 일괄 삭제)으로 지체 없이 파기합니다.
          </p>
        </section>

        {/* 제4조 */}
        <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-2.5">
          <h2 className="text-sm sm:text-base font-extrabold text-blue-950">
            제4조 (개인정보의 제3자 제공 및 처리 위탁)
          </h2>
          <p className="text-slate-700">
            운영자는 법령에 따른 수사기관의 적법한 요청 등 예외적인 경우를 제외하고 이용자의 개인정보를 제3자에게 제공하지 않습니다.
            원활한 서비스 운영을 위해 아래 인프라를 이용합니다.
          </p>
          <ul className="list-disc pl-5 space-y-1 text-slate-700">
            <li><strong>Google Firebase (Firestore):</strong> 방문 기록·접속 로그(6개월 만료)·즐겨찾기 저장</li>
            <li><strong>Vercel Inc.:</strong> 웹 서비스 호스팅 및 서버리스 API 운영</li>
            <li><strong>(주)카카오:</strong> 카카오 OAuth 로그인 인증 및 지도 API 제공</li>
          </ul>
        </section>

        {/* 제5조 */}
        <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-2.5">
          <h2 className="text-sm sm:text-base font-extrabold text-blue-950">
            제5조 (정보주체의 권리 및 개인정보 보호책임자)
          </h2>
          <p className="text-slate-700">
            이용자는 언제든지 자신의 개인정보 열람·정정·삭제를 요청할 수 있으며, 아래 개인정보 보호책임자에게
            문자 메시지 등으로 연락하시면 지체 없이 조치하겠습니다.
          </p>
          <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3.5 text-slate-800 space-y-1">
            <p><strong>개인정보 보호책임자:</strong> 박승재 (팀 방송대 코드아이 대표자)</p>
            <p><strong>연락처:</strong> 010-6460-0003 (문자 메시지 문의 권장)</p>
          </div>
        </section>

        <div className="pt-2 text-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#1E3A8A] hover:bg-blue-900 px-6 py-3 text-sm font-bold text-white shadow-md transition-colors"
          >
            <span>🗺️</span> 광주에코투어 지도로 돌아가기
          </Link>
        </div>
      </main>
    </div>
  );
}
