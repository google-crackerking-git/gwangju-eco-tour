'use client';

import { useEffect, useRef } from 'react';
import type { GameCollectible, GeneratedStage } from '@/lib/minigame-stage';

export interface GameHudState {
  score: number;
  combo: number;
  collectedTourism: number;
  totalTourism: number;
  collectedLeaves: number;
  progressPercent: number;
}

export interface GameClearSummary {
  score: number;
  maxCombo: number;
  collectedTourism: GameCollectible[];
  totalTourismCount: number;
  collectedLeafCount: number;
  co2SavedGrams: number;
}

interface EcoBusGameCanvasProps {
  stage: GeneratedStage;
  isMuted: boolean;
  onHudUpdate: (hud: GameHudState) => void;
  onCollectItem: (item: GameCollectible, combo: number) => void;
  onStageClear: (summary: GameClearSummary) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  alpha: number;
}

const CANVAS_W = 960;
const CANVAS_H = 560;

export default function EcoBusGameCanvas({
  stage,
  isMuted,
  onHudUpdate,
  onCollectItem,
  onStageClear,
}: EcoBusGameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mutedRef = useRef(isMuted);
  const keysRef = useRef({ left: false, right: false });
  const jumpRequestRef = useRef(false);

  const callbacksRef = useRef({ onHudUpdate, onCollectItem, onStageClear });
  useEffect(() => {
    callbacksRef.current = { onHudUpdate, onCollectItem, onStageClear };
  }, [onHudUpdate, onCollectItem, onStageClear]);

  useEffect(() => {
    mutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;

    // Web Audio API 경량 신디사이저 효과음
    const AudioCtxCtor =
      typeof window !== 'undefined'
        ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    let audioCtx: AudioContext | null = null;

    const playSound = (type: 'jump' | 'doubleJump' | 'collect' | 'hit' | 'clear') => {
      if (mutedRef.current || !AudioCtxCtor) return;
      try {
        if (!audioCtx) audioCtx = new AudioCtxCtor();
        if (audioCtx.state === 'suspended') void audioCtx.resume();
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);

        if (type === 'jump') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(200, now);
          osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.linearRampToValueAtTime(0, now + 0.13);
          osc.start(now);
          osc.stop(now + 0.13);
        } else if (type === 'doubleJump') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(380, now);
          osc.frequency.exponentialRampToValueAtTime(760, now + 0.14);
          gain.gain.setValueAtTime(0.14, now);
          gain.gain.linearRampToValueAtTime(0, now + 0.15);
          osc.start(now);
          osc.stop(now + 0.15);
        } else if (type === 'collect') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(587.33, now);
          osc.frequency.setValueAtTime(783.99, now + 0.07);
          osc.frequency.setValueAtTime(1046.5, now + 0.14);
          gain.gain.setValueAtTime(0.16, now);
          gain.gain.linearRampToValueAtTime(0, now + 0.28);
          osc.start(now);
          osc.stop(now + 0.28);
        } else if (type === 'hit') {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(180, now);
          osc.frequency.exponentialRampToValueAtTime(70, now + 0.2);
          gain.gain.setValueAtTime(0.13, now);
          gain.gain.linearRampToValueAtTime(0, now + 0.22);
          osc.start(now);
          osc.stop(now + 0.22);
        } else if (type === 'clear') {
          osc.type = 'triangle';
          [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
            osc.frequency.setValueAtTime(freq, now + i * 0.09);
          });
          gain.gain.setValueAtTime(0.18, now);
          gain.gain.linearRampToValueAtTime(0, now + 0.65);
          osc.start(now);
          osc.stop(now + 0.65);
        }
      } catch {
        // 오디오 컨텍스트 제한 환경 무시
      }
    };

    // 오매나 캐릭터 이미지 프리로드
    const imgRun = new Image();
    imgRun.src = '/characters/5. 응용형(자전거).png';
    const imgJump = new Image();
    imgJump.src = '/characters/15. 응용형(최고).png';
    const imgIdle = new Image();
    imgIdle.src = '/characters/31. 응용형(길찾기).png';

    // 스테이지 데이터 복제 (리플레이 안전성)
    const items: GameCollectible[] = stage.collectibles.map((c) => ({ ...c, collected: false }));
    const obstacles = stage.obstacles.map((o) => ({ ...o }));
    const totalTourismCount = items.filter((i) => i.kind === 'tourism').length;

    const player = {
      x: 90,
      y: 340,
      w: 40,
      h: 48,
      vx: 0,
      vy: 0,
      speed: 6.4,
      jumpPower: -13.6,
      doubleJumpPower: -12.2,
      gravity: 0.66,
      grounded: false,
      jumpsLeft: 2,
      coyoteFrames: 0,
      facingLeft: false,
      squash: 1,
      invulnFrames: 0,
    };

    let cameraX = 0;
    let shakeFrames = 0;
    let score = 0;
    let combo = 0;
    let maxCombo = 0;
    let collectedTourismCount = 0;
    let collectedLeafCount = 0;
    let cleared = false;
    const collectedTourismList: GameCollectible[] = [];

    const particles: Particle[] = [];
    const floatingTexts: FloatingText[] = [];

    const spawnBurst = (x: number, y: number, color: string, count = 16) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 2 + Math.random() * 4.5;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd - 1.2,
          size: 3 + Math.random() * 4.5,
          color,
          alpha: 1,
          decay: 0.025 + Math.random() * 0.02,
        });
      }
    };

    const spawnDust = (x: number, y: number, color = '#e2e8f0') => {
      for (let i = 0; i < 7; i++) {
        particles.push({
          x: x + (Math.random() - 0.5) * 20,
          y,
          vx: (Math.random() - 0.5) * 2.8,
          vy: -0.6 - Math.random() * 1.8,
          size: 3 + Math.random() * 3,
          color,
          alpha: 0.75,
          decay: 0.045,
        });
      }
    };

    const spawnText = (x: number, y: number, text: string, color: string) => {
      floatingTexts.push({ x, y, vy: -1.4, text, color, alpha: 1 });
    };

    const triggerJump = () => {
      if (cleared) return;
      if (player.grounded || player.coyoteFrames > 0) {
        player.vy = player.jumpPower;
        player.grounded = false;
        player.coyoteFrames = 0;
        player.jumpsLeft = 1;
        player.squash = 1.22;
        playSound('jump');
        spawnDust(player.x + player.w / 2, player.y + player.h);
      } else if (player.jumpsLeft > 0) {
        player.vy = player.doubleJumpPower;
        player.jumpsLeft = 0;
        player.squash = 1.26;
        playSound('doubleJump');
        spawnBurst(player.x + player.w / 2, player.y + player.h, '#34d399', 10);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.right = true;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (!e.repeat) triggerJump();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.right = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let lastTime = performance.now();
    let lastHudSync = 0;
    let rafId = 0;

    const syncHud = (force = false) => {
      const now = performance.now();
      if (!force && now - lastHudSync < 100) return;
      lastHudSync = now;
      const progressPercent = Math.min(100, Math.max(0, Math.round((player.x / stage.goalX) * 100)));
      callbacksRef.current.onHudUpdate({
        score,
        combo,
        collectedTourism: collectedTourismCount,
        totalTourism: totalTourismCount,
        collectedLeaves: collectedLeafCount,
        progressPercent,
      });
    };

    syncHud(true);

    const drawSky = () => {
      const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      if (stage.skyTheme === 'sunset') {
        g.addColorStop(0, '#1e1b4b');
        g.addColorStop(0.55, '#4c1d95');
        g.addColorStop(1, '#9a3412');
      } else if (stage.skyTheme === 'emerald') {
        g.addColorStop(0, '#042f2e');
        g.addColorStop(0.6, '#065f46');
        g.addColorStop(1, '#0f766e');
      } else if (stage.skyTheme === 'violet') {
        g.addColorStop(0, '#0f172a');
        g.addColorStop(0.55, '#312e81');
        g.addColorStop(1, '#1e3a8a');
      } else {
        g.addColorStop(0, '#09152b');
        g.addColorStop(0.6, '#17356e');
        g.addColorStop(1, '#1e4e79');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // 패럴랙스 1: 반짝이는 별 / 구름
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 28; i++) {
        const sx = ((i * 173 - cameraX * 0.08) % (CANVAS_W + 80) + CANVAS_W + 80) % (CANVAS_W + 80) - 40;
        const sy = 34 + ((i * 67) % 160);
        const r = i % 3 === 0 ? 2 : 1.2;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 패럴랙스 2: 무등산 실루엣
      ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
      const mtnPeriod = 640;
      const mtnOffset = -((cameraX * 0.2) % mtnPeriod);
      for (let mx = mtnOffset - mtnPeriod; mx < CANVAS_W + mtnPeriod; mx += mtnPeriod) {
        ctx.beginPath();
        ctx.moveTo(mx, stage.groundY);
        ctx.lineTo(mx + 180, 210);
        ctx.lineTo(mx + 310, 275);
        ctx.lineTo(mx + 460, 175);
        ctx.lineTo(mx + 640, stage.groundY);
        ctx.closePath();
        ctx.fill();
      }

      // 패럴랙스 3: 광주 도심 스카이라인
      ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
      const bldPeriod = 480;
      const bldOffset = -((cameraX * 0.38) % bldPeriod);
      const heights = [95, 130, 75, 150, 110, 85, 125, 90];
      for (let bx = bldOffset - bldPeriod; bx < CANVAS_W + bldPeriod; bx += bldPeriod) {
        heights.forEach((h, idx) => {
          const x = bx + idx * 58;
          ctx.fillRect(x, stage.groundY - h, 44, h);
        });
      }
    };

    const drawRoundLabel = (cx: number, y: number, text: string, borderColor: string) => {
      ctx.font = 'bold 13px Pretendard, sans-serif';
      const textW = ctx.measureText(text).width;
      const boxW = Math.max(76, textW + 22);
      const boxH = 26;
      const bx = cx - boxW / 2;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath();
      ctx.roundRect(bx, y, boxW, boxH, 9);
      ctx.fill();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cx, y + boxH / 2 + 0.5);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    };

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 16.667, 2.2);
      lastTime = now;

      // ─── UPDATE ───
      if (!cleared) {
        if (jumpRequestRef.current) {
          jumpRequestRef.current = false;
          triggerJump();
        }

        if (keysRef.current.left) {
          player.vx = -player.speed;
          player.facingLeft = true;
        } else if (keysRef.current.right) {
          player.vx = player.speed;
          player.facingLeft = false;
        } else {
          player.vx *= Math.pow(0.78, dt);
          if (Math.abs(player.vx) < 0.1) player.vx = 0;
        }

        player.vy += player.gravity * dt;
        const prevBottom = player.y + player.h;
        player.x = Math.max(0, player.x + player.vx * dt);
        player.y += player.vy * dt;
        player.squash += (1 - player.squash) * 0.14 * dt;
        if (player.invulnFrames > 0) player.invulnFrames = Math.max(0, player.invulnFrames - dt);
        if (shakeFrames > 0) shakeFrames = Math.max(0, shakeFrames - dt);

        const wasGrounded = player.grounded;
        player.grounded = false;

        for (const plat of stage.platforms) {
          if (
            player.x + player.w - 6 > plat.x &&
            player.x + 6 < plat.x + plat.w &&
            prevBottom <= plat.y + 12 &&
            player.y + player.h >= plat.y &&
            player.vy >= 0
          ) {
            player.y = plat.y - player.h;
            player.vy = 0;
            player.grounded = true;
            player.jumpsLeft = 2;
            player.coyoteFrames = 7;
            if (!wasGrounded) {
              player.squash = 0.82;
              spawnDust(player.x + player.w / 2, plat.y);
            }
          }
        }

        if (!player.grounded && player.coyoteFrames > 0) {
          player.coyoteFrames = Math.max(0, player.coyoteFrames - dt);
        }

        // 낙사 복귀 (스트레스 없이 가까운 안전 위치로 부드럽게 복귀)
        if (player.y > CANVAS_H + 60) {
          player.x = Math.max(80, player.x - 160);
          player.y = 220;
          player.vy = 0;
          player.jumpsLeft = 2;
          combo = 0;
          shakeFrames = 8;
          playSound('hit');
          spawnText(player.x, player.y - 10, '다시 도전!', '#fbbf24');
        }

        // 장애물 이동 및 충돌 검사
        for (const obs of obstacles) {
          if (obs.kind === 'car') {
            obs.x = obs.baseX + Math.sin(now * 0.002 * obs.speed + obs.phase) * obs.patrolRange;
          } else if (obs.kind === 'smog') {
            obs.x = obs.baseX + Math.cos(now * 0.0018 * obs.speed + obs.phase) * obs.patrolRange;
            obs.y = obs.baseY + Math.sin(now * 0.003 * obs.speed + obs.phase) * 18;
          }

          if (
            player.invulnFrames <= 0 &&
            player.x + 8 < obs.x + obs.w - 6 &&
            player.x + player.w - 8 > obs.x + 6 &&
            player.y + 8 < obs.y + obs.h - 6 &&
            player.y + player.h - 4 > obs.y + 6
          ) {
            player.invulnFrames = 65;
            player.vy = -8.5;
            player.vx = -4.5;
            combo = 0;
            shakeFrames = 12;
            playSound('hit');
            spawnBurst(player.x + player.w / 2, player.y + player.h / 2, '#f87171', 12);
            const label =
              obs.kind === 'smog' ? '💨 매연 회피 실패!' : obs.kind === 'car' ? '🚗 차량 주의!' : '🚧 공사구간!';
            spawnText(player.x + player.w / 2, player.y - 12, label, '#fca5a5');
          }
        }

        // 관광지 & 에코 잎 수집 검사
        for (const item of items) {
          if (item.collected) continue;
          if (
            player.x < item.x + item.w &&
            player.x + player.w > item.x &&
            player.y < item.y + item.h &&
            player.y + player.h > item.y
          ) {
            item.collected = true;
            combo += 1;
            if (combo > maxCombo) maxCombo = combo;

            const isTour = item.kind === 'tourism';
            const bonus = combo >= 3 ? 20 : 0;
            const gained = (isTour ? 100 : 30) + bonus;
            score += gained;

            if (isTour) {
              collectedTourismCount += 1;
              collectedTourismList.push(item);
            } else {
              collectedLeafCount += 1;
            }

            playSound('collect');
            spawnBurst(item.x + item.w / 2, item.y + item.h / 2, isTour ? '#facc15' : '#34d399', 18);
            spawnText(
              item.x + item.w / 2,
              item.y - 12,
              combo >= 2 ? `+${gained} PT (${combo}x!)` : `+${gained} PT`,
              isTour ? '#fde047' : '#6ee7b7'
            );

            callbacksRef.current.onCollectItem(item, combo);
            syncHud(true);
          }
        }

        // 카메라 부드럽게 추적
        const targetCamX = Math.max(0, Math.min(stage.levelLength - CANVAS_W + 120, player.x - CANVAS_W * 0.32));
        cameraX += (targetCamX - cameraX) * Math.min(1, 0.12 * dt);

        // 종점 도착 검사
        if (player.x + player.w >= stage.goalX) {
          cleared = true;
          playSound('clear');
          spawnBurst(stage.goalX + 36, stage.groundY - 60, '#38bdf8', 28);
          spawnBurst(stage.goalX + 36, stage.groundY - 90, '#facc15', 22);
          syncHud(true);

          const co2SavedGrams = 520 + collectedTourismCount * 65 + collectedLeafCount * 35;
          callbacksRef.current.onStageClear({
            score,
            maxCombo,
            collectedTourism: collectedTourismList,
            totalTourismCount,
            collectedLeafCount,
            co2SavedGrams,
          });
        }

        syncHud(false);
      }

      // 파티클 & 플로팅 텍스트 업데이트
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.08 * dt;
        p.alpha -= p.decay * dt;
        if (p.alpha <= 0) particles.splice(i, 1);
      }
      for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const ft = floatingTexts[i];
        ft.y += ft.vy * dt;
        ft.alpha -= 0.02 * dt;
        if (ft.alpha <= 0) floatingTexts.splice(i, 1);
      }

      // ─── RENDER ───
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      drawSky();

      const shakeX = shakeFrames > 0 ? (Math.random() - 0.5) * 8 : 0;
      const shakeY = shakeFrames > 0 ? (Math.random() - 0.5) * 6 : 0;

      ctx.save();
      ctx.translate(-cameraX + shakeX, shakeY);

      // 발판 (지면 + 실제 정류장 발판)
      for (const plat of stage.platforms) {
        if (plat.x + plat.w < cameraX - 80 || plat.x > cameraX + CANVAS_W + 80) continue;

        if (plat.type === 'ground') {
          ctx.fillStyle = '#10b981';
          ctx.fillRect(plat.x, plat.y, plat.w, 14);
          ctx.fillStyle = '#334155';
          ctx.fillRect(plat.x, plat.y + 14, plat.w, plat.h - 14);
          // 도로 중앙선 점선
          ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
          for (let dx = plat.x + 18; dx < plat.x + plat.w - 30; dx += 52) {
            ctx.fillRect(dx, plat.y + 44, 28, 4);
          }
        } else {
          const isSubway = plat.type === 'subway';
          ctx.fillStyle = isSubway ? '#6d28d9' : '#1d4ed8';
          ctx.beginPath();
          ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 11);
          ctx.fill();
          ctx.strokeStyle = isSubway ? '#c4b5fd' : '#93c5fd';
          ctx.lineWidth = 2;
          ctx.stroke();

          if (plat.label) {
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 13px Pretendard, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(plat.label, plat.x + plat.w / 2, plat.y + plat.h / 2 + 1, plat.w - 16);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
          }
        }
      }

      // 장애물 렌더링
      for (const obs of obstacles) {
        if (obs.x + obs.w < cameraX - 80 || obs.x > cameraX + CANVAS_W + 80) continue;

        if (obs.kind === 'cone') {
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.moveTo(obs.x + obs.w / 2, obs.y);
          ctx.lineTo(obs.x + obs.w - 2, obs.y + obs.h);
          ctx.lineTo(obs.x + 2, obs.y + obs.h);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(obs.x + 8, obs.y + 16, obs.w - 16, 5);
          ctx.fillStyle = '#ea580c';
          ctx.fillRect(obs.x, obs.y + obs.h - 5, obs.w, 5);
        } else if (obs.kind === 'car') {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.roundRect(obs.x, obs.y + 10, obs.w, 18, 6);
          ctx.fill();
          ctx.fillStyle = '#dc2626';
          ctx.beginPath();
          ctx.roundRect(obs.x + 11, obs.y, obs.w - 22, 13, 5);
          ctx.fill();
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(obs.x + 15, obs.y + 3, obs.w - 30, 7);
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(obs.x + 13, obs.y + obs.h - 4, 6, 0, Math.PI * 2);
          ctx.arc(obs.x + obs.w - 13, obs.y + obs.h - 4, 6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 매연 구름
          ctx.fillStyle = 'rgba(71, 85, 105, 0.92)';
          ctx.beginPath();
          ctx.arc(obs.x + 15, obs.y + 20, 13, 0, Math.PI * 2);
          ctx.arc(obs.x + 28, obs.y + 14, 15, 0, Math.PI * 2);
          ctx.arc(obs.x + 38, obs.y + 21, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#cbd5e1';
          ctx.font = 'bold 11px Pretendard, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('CO₂', obs.x + 26, obs.y + 22);
          ctx.textAlign = 'left';
        }
      }

      // TourAPI 관광지 & 에코 잎 수집 아이템
      for (const item of items) {
        if (item.collected) continue;
        if (item.x + item.w < cameraX - 120 || item.x > cameraX + CANVAS_W + 120) continue;

        const bobY = item.y + Math.sin(now * 0.005 + item.x * 0.01) * 5;
        const cx = item.x + item.w / 2;
        const cy = bobY + item.h / 2;

        // 후광 글로우
        ctx.fillStyle = item.kind === 'tourism' ? 'rgba(250, 204, 21, 0.24)' : 'rgba(52, 211, 153, 0.22)';
        ctx.beginPath();
        ctx.arc(cx, cy, item.w * 0.68, 0, Math.PI * 2);
        ctx.fill();

        // 배지 원
        ctx.fillStyle = item.categoryColor;
        ctx.beginPath();
        ctx.arc(cx, cy, item.w * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = item.kind === 'tourism' ? '#fef08a' : '#a7f3d0';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // 아이콘
        ctx.font = item.kind === 'tourism' ? '20px sans-serif' : '18px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.categoryIcon, cx, cy + 1);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';

        // 동적 폭 라벨 (관광지명은 절대 잘리지 않게!)
        if (item.kind === 'tourism') {
          drawRoundLabel(cx, bobY - 32, item.name, '#facc15');
        }
      }

      // 종점 승강장 게이트
      const goalY = stage.groundY - 115;
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.roundRect(stage.goalX, goalY, 88, 115, 14);
      ctx.fill();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 12px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ECO GOAL', stage.goalX + 44, goalY + 28);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px Pretendard, sans-serif';
      ctx.fillText('🏁 종점', stage.goalX + 44, goalY + 56);
      ctx.font = '11px Pretendard, sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(stage.route.endNodeName.slice(0, 7), stage.goalX + 44, goalY + 82);
      ctx.textAlign = 'left';

      // 오매나 플레이어 렌더링
      const blinkHide = player.invulnFrames > 0 && Math.floor(player.invulnFrames / 4) % 2 === 0;
      if (!blinkHide) {
        ctx.save();
        ctx.translate(player.x + player.w / 2, player.y + player.h / 2);
        if (player.facingLeft) ctx.scale(-1, 1);
        ctx.scale(1 / player.squash, player.squash);
        const sprite = !player.grounded ? imgJump : Math.abs(player.vx) > 0.6 ? imgRun : imgIdle;
        if (sprite.complete && sprite.naturalWidth > 0) {
          ctx.drawImage(sprite, -30, -32, 60, 60);
        } else {
          ctx.fillStyle = '#34d399';
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 파티클
      for (const p of particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 플로팅 텍스트
      for (const ft of floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.alpha);
        ctx.font = '900 15px Pretendard, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.lineWidth = 3.5;
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
      }
    };
  }, [stage]);

  return (
    <div className="relative w-full h-full flex items-center justify-center bg-[#090d16] select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        className="w-full h-full object-contain block"
      />

      {/* 모바일/터치 조작 패드 (멀티터치 지원, touch-action: none) */}
      <div
        className="absolute inset-x-3 bottom-4 z-30 flex items-end justify-between pointer-events-none md:opacity-80"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex gap-2.5 pointer-events-auto">
          <button
            type="button"
            aria-label="왼쪽 이동"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.preventDefault();
              keysRef.current.left = true;
            }}
            onPointerUp={() => {
              keysRef.current.left = false;
            }}
            onPointerCancel={() => {
              keysRef.current.left = false;
            }}
            onPointerLeave={() => {
              keysRef.current.left = false;
            }}
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-slate-900/75 border-2 border-white/25 text-white text-xl font-black backdrop-blur-md shadow-xl active:scale-90 active:bg-blue-600/90 transition"
          >
            ◀
          </button>
          <button
            type="button"
            aria-label="오른쪽 이동"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.preventDefault();
              keysRef.current.right = true;
            }}
            onPointerUp={() => {
              keysRef.current.right = false;
            }}
            onPointerCancel={() => {
              keysRef.current.right = false;
            }}
            onPointerLeave={() => {
              keysRef.current.right = false;
            }}
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-slate-900/75 border-2 border-white/25 text-white text-xl font-black backdrop-blur-md shadow-xl active:scale-90 active:bg-blue-600/90 transition"
          >
            ▶
          </button>
        </div>

        <button
          type="button"
          aria-label="점프 (2단 점프 가능)"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            e.preventDefault();
            jumpRequestRef.current = true;
          }}
          className="pointer-events-auto w-16 h-16 sm:w-18 sm:h-18 rounded-full bg-emerald-600/85 border-2 border-emerald-300/70 text-white font-black text-sm backdrop-blur-md shadow-xl active:scale-90 active:bg-emerald-500 transition flex flex-col items-center justify-center leading-none gap-0.5"
        >
          <span className="text-lg">▲</span>
          <span className="text-[10px]">점프</span>
        </button>
      </div>
    </div>
  );
}
