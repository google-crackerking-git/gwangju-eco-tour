'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import type { PopupItem, PopupBadge } from '@/types/popup';
import { BADGE_COLOR_MAP } from '@/types/popup';

const BADGE_OPTIONS: PopupBadge[] = ['안내', '공지', '업데이트', '중요', '이벤트', '점검'];

export default function AdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // 팝업 목록 및 상태
  const [popups, setPopups] = useState<PopupItem[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);

  // 등록/수정 모달 상태
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPopup, setEditingPopup] = useState<PopupItem | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    badge: '안내' as PopupBadge,
    content: '',
    imageUrl: '',
    imageAlt: '',
    linkUrl: '',
    linkLabel: '자세히 보기',
    startDate: '',
    endDate: '',
    isActive: true,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 미리보기 모달 상태
  const [previewPopup, setPreviewPopup] = useState<PopupItem | null>(null);

  // 인증 상태 확인
  const checkAuth = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/check');
      const data = await res.json();
      setIsAuthenticated(Boolean(data.authenticated));
      if (data.authenticated) {
        fetchPopups();
      }
    } catch {
      setIsAuthenticated(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  // 팝업 목록 가져오기
  const fetchPopups = async () => {
    setIsLoadingList(true);
    try {
      const res = await fetch('/api/admin/popups');
      const data = await res.json();
      if (data.success) {
        setPopups(data.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingList(false);
    }
  };

  // 로그인 처리
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;

    setIsLoggingIn(true);
    setLoginError('');

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();

      if (data.success) {
        setIsAuthenticated(true);
        setPassword('');
        fetchPopups();
      } else {
        setLoginError(data.error || '비밀번호가 일치하지 않습니다.');
      }
    } catch {
      setLoginError('로그인 요청 중 네트워크 오류가 발생했습니다.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // 로그아웃 처리
  const handleLogout = async () => {
    try {
      await fetch('/api/admin/logout', { method: 'POST' });
    } finally {
      setIsAuthenticated(false);
      setPopups([]);
    }
  };

  // 팝업 활성화/비활성화 즉시 토글
  const handleToggleActive = async (popup: PopupItem) => {
    const updatedStatus = !popup.isActive;
    try {
      const res = await fetch(`/api/admin/popups/${popup.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: updatedStatus }),
      });
      if (res.ok) {
        setPopups((prev) =>
          prev.map((p) => (p.id === popup.id ? { ...p, isActive: updatedStatus } : p))
        );
      } else {
        alert('상태 변경에 실패했습니다.');
      }
    } catch {
      alert('오류가 발생했습니다.');
    }
  };

  // 팝업 삭제
  const handleDelete = async (id: string, title: string) => {
    if (!confirm(`'${title}' 팝업을 정말 삭제하시겠습니까?`)) return;

    try {
      const res = await fetch(`/api/admin/popups/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setPopups((prev) => prev.filter((p) => p.id !== id));
      } else {
        alert('삭제에 실패했습니다.');
      }
    } catch {
      alert('오류가 발생했습니다.');
    }
  };

  // 등록/수정 폼 열기
  const openForm = (popup?: PopupItem) => {
    if (popup) {
      setEditingPopup(popup);
      setFormData({
        title: popup.title,
        badge: popup.badge,
        content: popup.content.join('\n'),
        imageUrl: popup.imageUrl || '',
        imageAlt: popup.imageAlt || '',
        linkUrl: popup.linkUrl || '',
        linkLabel: popup.linkLabel || '자세히 보기',
        startDate: popup.startDate ? popup.startDate.slice(0, 16) : '',
        endDate: popup.endDate ? popup.endDate.slice(0, 16) : '',
        isActive: popup.isActive,
      });
    } else {
      setEditingPopup(null);
      setFormData({
        title: '',
        badge: '안내',
        content: '',
        imageUrl: '',
        imageAlt: '',
        linkUrl: '',
        linkLabel: '자세히 보기',
        startDate: '',
        endDate: '',
        isActive: true,
      });
    }
    setIsFormOpen(true);
  };

  // 폼 제출 (등록 또는 수정)
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      alert('팝업 제목을 입력해주세요.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        title: formData.title,
        badge: formData.badge,
        content: formData.content.split('\n').filter((l) => l.trim()),
        imageUrl: formData.imageUrl,
        imageAlt: formData.imageAlt || `${formData.title} 포스터`,
        linkUrl: formData.linkUrl,
        linkLabel: formData.linkLabel,
        startDate: formData.startDate ? new Date(formData.startDate).toISOString() : '',
        endDate: formData.endDate ? new Date(formData.endDate).toISOString() : '',
        isActive: formData.isActive,
      };

      const url = editingPopup ? `/api/admin/popups/${editingPopup.id}` : '/api/admin/popups';
      const method = editingPopup ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsFormOpen(false);
        fetchPopups();
      } else {
        const err = await res.json();
        alert(err.error || '저장에 실패했습니다.');
      }
    } catch {
      alert('요청 처리 중 오류가 발생했습니다.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 로딩 상태 표시
  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 1. 비로그인 화면: 비밀번호 입력창
  // ─────────────────────────────────────────────────────────────
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-900 to-slate-800 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-2xl p-8 w-full max-w-md border border-slate-700/20">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 text-2xl mb-3 shadow-inner">
              🔒
            </div>
            <h1 className="text-xl font-black text-gray-900 tracking-tight">광주에코투어 관리자</h1>
            <p className="text-xs text-gray-500 mt-1">팝업 관리를 위한 인증 비밀번호를 입력해주세요</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">
                관리자 비밀번호
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="비밀번호 입력"
                className="w-full px-4 py-3 rounded-xl border border-gray-300 text-sm focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition-all"
                autoFocus
                required
              />
            </div>

            {loginError && (
              <p className="text-xs text-red-600 font-medium bg-red-50 p-2.5 rounded-lg border border-red-100 flex items-center gap-1.5">
                <span>⚠️</span> {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-md transition-all text-sm disabled:opacity-50"
            >
              {isLoggingIn ? '인증 확인 중...' : '관리자 로그인'}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-gray-100 text-center">
            <p className="text-[11px] text-gray-400">
              ※ 본 페이지는 허가된 운영 관리자 전용 보안 시스템입니다.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 2. 인증 완료 화면: 팝업 관리 대시보드
  // ─────────────────────────────────────────────────────────────
  const now = new Date();
  const activeCount = popups.filter((p) => {
    if (!p.isActive) return false;
    if (p.startDate && new Date(p.startDate) > now) return false;
    if (p.endDate && new Date(p.endDate) < now) return false;
    return true;
  }).length;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* ── 관리자 헤더 ── */}
      <header className="bg-slate-900 text-white px-6 py-4 shadow-md flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <span className="text-2xl">🛡️</span>
          <div>
            <h1 className="font-black text-base md:text-lg leading-tight">광주에코투어 팝업 관리자</h1>
            <p className="text-slate-400 text-xs">공지 및 프로모션 팝업 실시간 관리 시스템</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors flex items-center gap-1"
          >
            <span>🏠</span> <span className="hidden sm:inline">메인 사이트</span>
          </a>
          <button
            onClick={handleLogout}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-600/80 hover:bg-red-600 text-white transition-colors"
          >
            로그아웃
          </button>
        </div>
      </header>

      {/* ── 본문 컨텐츠 ── */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-6 space-y-6">
        {/* 상단 통계 & 액션 바 */}
        <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-6">
            <div>
              <p className="text-xs text-slate-500 font-medium">전체 등록 팝업</p>
              <p className="text-2xl font-black text-slate-900">{popups.length}개</p>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div>
              <p className="text-xs text-slate-500 font-medium">현재 노출 중(ON)</p>
              <p className="text-2xl font-black text-emerald-600">{activeCount}개</p>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div>
              <p className="text-xs text-slate-500 font-medium">비활성(OFF)</p>
              <p className="text-2xl font-black text-slate-400">{popups.length - activeCount}개</p>
            </div>
          </div>

          <button
            onClick={() => openForm()}
            className="w-full sm:w-auto px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5"
          >
            <span>➕</span> 새 팝업 등록
          </button>
        </div>

        {/* 팝업 목록 테이블 */}
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-bold text-sm text-slate-800">등록된 팝업 목록</h2>
            <button
              onClick={fetchPopups}
              className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1"
            >
              <span>🔄</span> 새로고침
            </button>
          </div>

          {isLoadingList ? (
            <div className="p-12 text-center text-slate-400 text-sm">목록을 불러오는 중...</div>
          ) : popups.length === 0 ? (
            <div className="p-16 text-center text-slate-400 space-y-2">
              <span className="text-4xl block">📭</span>
              <p className="font-medium text-slate-600">등록된 팝업이 없습니다.</p>
              <p className="text-xs text-slate-400">
                &apos;새 팝업 등록&apos; 버튼을 눌러 이용자들에게 안내할 공지 팝업을 만들어보세요.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase border-b border-slate-100">
                  <tr>
                    <th className="px-5 py-3">노출 상태</th>
                    <th className="px-3 py-3">구분</th>
                    <th className="px-4 py-3">제목 및 본문 요약</th>
                    <th className="px-3 py-3">게시 기간</th>
                    <th className="px-3 py-3">첨부</th>
                    <th className="px-5 py-3 text-right">관리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {popups.map((popup) => {
                    const isPeriodValid =
                      (!popup.startDate || new Date(popup.startDate) <= now) &&
                      (!popup.endDate || new Date(popup.endDate) >= now);
                    const isCurrentlyShowing = popup.isActive && isPeriodValid;

                    return (
                      <tr key={popup.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* 상태 스위치 */}
                        <td className="px-5 py-4 whitespace-nowrap">
                          <button
                            onClick={() => handleToggleActive(popup)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all shadow-xs flex items-center gap-1.5 ${
                              isCurrentlyShowing
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : popup.isActive && !isPeriodValid
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : 'bg-slate-100 text-slate-500 border border-slate-300'
                            }`}
                            title="클릭하여 노출 활성/비활성화 전환"
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                isCurrentlyShowing
                                  ? 'bg-emerald-500 animate-pulse'
                                  : popup.isActive
                                  ? 'bg-amber-500'
                                  : 'bg-slate-400'
                              }`}
                            />
                            {isCurrentlyShowing
                              ? '노출 중 (ON)'
                              : popup.isActive
                              ? '기간 외 대기'
                              : '비활성 (OFF)'}
                          </button>
                        </td>

                        {/* 구분 뱃지 */}
                        <td className="px-3 py-4 whitespace-nowrap">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              popup.badgeColor || 'bg-blue-600 text-white'
                            }`}
                          >
                            {popup.badge}
                          </span>
                        </td>

                        {/* 제목 및 내용 */}
                        <td className="px-4 py-4 max-w-xs">
                          <p className="font-bold text-slate-900 truncate">{popup.title}</p>
                          <p className="text-slate-400 text-[11px] truncate mt-0.5">
                            {popup.content?.join(' ') || '본문 없음'}
                          </p>
                        </td>

                        {/* 게시 기간 */}
                        <td className="px-3 py-4 whitespace-nowrap text-[11px] text-slate-500">
                          {popup.startDate || popup.endDate ? (
                            <div>
                              <p>{popup.startDate ? popup.startDate.slice(0, 10) : '즉시'}</p>
                              <p>~ {popup.endDate ? popup.endDate.slice(0, 10) : '종료 시까지'}</p>
                            </div>
                          ) : (
                            <span className="text-slate-400">상시 노출</span>
                          )}
                        </td>

                        {/* 이미지/링크 첨부 여부 */}
                        <td className="px-3 py-4 whitespace-nowrap text-[11px]">
                          <div className="flex items-center gap-1.5">
                            {popup.imageUrl && <span title="이미지 첨부됨">🖼️</span>}
                            {popup.linkUrl && <span title="링크 연결됨">🔗</span>}
                            {!popup.imageUrl && !popup.linkUrl && (
                              <span className="text-slate-300">-</span>
                            )}
                          </div>
                        </td>

                        {/* 액션 버튼 */}
                        <td className="px-5 py-4 whitespace-nowrap text-right space-x-1.5">
                          <button
                            onClick={() => setPreviewPopup(popup)}
                            className="px-2.5 py-1 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg font-medium transition-colors"
                          >
                            미리보기
                          </button>
                          <button
                            onClick={() => openForm(popup)}
                            className="px-2.5 py-1 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg font-medium transition-colors"
                          >
                            수정
                          </button>
                          <button
                            onClick={() => handleDelete(popup.id, popup.title)}
                            className="px-2.5 py-1 text-red-600 bg-red-50 hover:bg-red-100 rounded-lg font-medium transition-colors"
                          >
                            삭제
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* ─────────────────────────────────────────────────────────────
          3. 등록 및 수정 모달
      ───────────────────────────────────────────────────────────── */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* 폼 헤더 */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-bold text-base">
                {editingPopup ? '공지 팝업 정보 수정' : '새 공지 팝업 등록'}
              </h3>
              <button
                onClick={() => setIsFormOpen(false)}
                className="text-white/70 hover:text-white text-2xl leading-none"
              >
                &times;
              </button>
            </div>

            {/* 폼 본문 */}
            <form onSubmit={handleSubmitForm} className="p-6 overflow-y-auto space-y-4 text-xs">
              {/* 제목 */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  팝업 제목 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="예: [안내] 가을철 무등산 친환경 에코투어 이벤트"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-600 text-xs"
                  required
                />
              </div>

              {/* 구분 뱃지 */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">구분 (배지)</label>
                <div className="flex flex-wrap gap-2">
                  {BADGE_OPTIONS.map((badge) => (
                    <button
                      key={badge}
                      type="button"
                      onClick={() => setFormData({ ...formData, badge })}
                      className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all ${
                        formData.badge === badge
                          ? `${BADGE_COLOR_MAP[badge]} ring-2 ring-offset-1 ring-blue-500 shadow-sm`
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {badge}
                    </button>
                  ))}
                </div>
              </div>

              {/* 본문 내용 */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  본문 내용 (줄바꿈 지원)
                </label>
                <textarea
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  placeholder="팝업 본문에 노출할 내용을 입력하세요. 엔터로 줄바꿈이 가능합니다."
                  rows={5}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-600 text-xs leading-relaxed"
                />
              </div>

              {/* 포스터 이미지 URL */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  포스터 이미지 URL (선택 사항)
                </label>
                <input
                  type="text"
                  value={formData.imageUrl}
                  onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                  placeholder="https://... 또는 /notice/banner.jpg"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-600 text-xs"
                />
              </div>

              {/* 링크 연동 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    버튼 이동 링크 URL (선택)
                  </label>
                  <input
                    type="text"
                    value={formData.linkUrl}
                    onChange={(e) => setFormData({ ...formData, linkUrl: e.target.value })}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-600 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">버튼 문구</label>
                  <input
                    type="text"
                    value={formData.linkLabel}
                    onChange={(e) => setFormData({ ...formData, linkLabel: e.target.value })}
                    placeholder="자세히 보기"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-600 text-xs"
                  />
                </div>
              </div>

              {/* 게시 기간 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">게시 시작일시</label>
                  <input
                    type="datetime-local"
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-600 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">게시 종료일시</label>
                  <input
                    type="datetime-local"
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-600 text-xs"
                  />
                </div>
              </div>

              {/* 활성화 체크박스 */}
              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span>팝업 노출 활성화 (ON)</span>
                </label>
                <p className="text-[11px] text-slate-400 ml-6">
                  체크 해제 시 게시 기간과 상관없이 메인 화면에 노출되지 않습니다.
                </p>
              </div>

              {/* 폼 액션 버튼 */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? '저장 중...' : editingPopup ? '수정 완료' : '등록하기'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          4. 실시간 미리보기 모달
      ───────────────────────────────────────────────────────────── */}
      {previewPopup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setPreviewPopup(null)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 팝업 헤더 */}
            <div
              className="text-white px-5 py-4 flex justify-between items-center shrink-0 shadow-sm"
              style={{ backgroundColor: '#1E3A8A' }}
            >
              <div className="flex items-center gap-2">
                <span className="text-2xl">📢</span>
                <div>
                  <h2 className="font-black text-lg leading-tight">광주에코투어 공지사항</h2>
                  <p className="text-blue-200 text-xs">최신 안내 및 서비스 소식을 전해드립니다</p>
                </div>
              </div>
              <button
                onClick={() => setPreviewPopup(null)}
                className="text-white/80 hover:text-white text-3xl leading-none font-light p-1"
              >
                &times;
              </button>
            </div>

            {/* 팝업 본문 */}
            <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-gray-50/50">
              <div className="border-b border-gray-200 pb-4">
                <div className="flex items-center gap-2 mb-2">
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      previewPopup.badgeColor || 'bg-blue-600 text-white'
                    }`}
                  >
                    {previewPopup.badge}
                  </span>
                  <span className="text-xs text-gray-500 font-medium">
                    {previewPopup.createdAt.slice(0, 10)}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-gray-900 leading-snug">
                  {previewPopup.title}
                </h3>
              </div>

              {previewPopup.imageUrl && (
                <div className="relative w-full h-56 rounded-2xl overflow-hidden bg-gray-200 border border-gray-100 shadow-sm">
                  <Image
                    src={previewPopup.imageUrl}
                    alt={previewPopup.imageAlt || '팝업 포스터'}
                    fill
                    className="object-cover"
                  />
                </div>
              )}

              <div className="text-sm text-gray-700 leading-relaxed space-y-2 whitespace-pre-line bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
                {previewPopup.content?.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>

              {previewPopup.linkUrl && (
                <a
                  href={previewPopup.linkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="block w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-center rounded-xl shadow-sm text-sm"
                >
                  🔗 {previewPopup.linkLabel || '자세히 보기'}
                </a>
              )}
            </div>

            {/* 팝업 하단 (미리보기 배너) */}
            <div className="p-3 bg-slate-900 text-white flex items-center justify-between text-xs px-5">
              <span className="text-amber-400 font-medium">※ 실제 사용자 화면 미리보기 모드</span>
              <button
                onClick={() => setPreviewPopup(null)}
                className="bg-white/20 hover:bg-white/30 px-3 py-1 rounded-lg font-bold"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
