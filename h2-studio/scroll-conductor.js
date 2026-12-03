// scroll-conductor.js — هادی اسکرول v8 (H2 Studio)
// اسکرولِ native منبع حقیقت است؛ یک ScrollTrigger روی کانتینر 800vh (main#scroll-container)
// با scrub لحظه‌ای (true) مقدار state.progress ۰ تا ۱ تولید می‌کند.
// نرمی فقط در حلقه‌ی رندر با lerpِ وابسته به deltaTime انجام می‌شود —
// دمپینگ دوبل (scrub 1.2 + lerp) ممنوع است (اصلاح نئون: دوربین روی موبایل کشدار می‌شود).
// هادی فقط وضعیت می‌دهد (progress، targetU، station، fogHex، particleSpeed، lookWeight)
// و .is-active را روی بخش فعال می‌گذارد؛ اعمالش با حلقه‌ی رندر صفحه است.

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  CHAPTERS_LEDGER,
  stationAtProgress,
  progressToCurveU,
  lookBlendAtProgress,
  fogHexAtProgress,
  particleSpeedAtProgress,
} from './scene-ledger.js';

gsap.registerPlugin(ScrollTrigger);
// نوار آدرس کروم روی موبایل باز/بسته می‌شود و vh را تکان می‌دهد —
// ScrollTrigger نباید با هر تکانه‌ی آن start/end را از نو بسنجد (اصلاح نئون).
ScrollTrigger.config({ ignoreMobileResize: true });

export function createScrollConductor({ container, sections, progressBarEl, onStation }) {
  const state = {
    progress: 0,
    targetU: 0,
    smoothU: 0,
    station: 0,
    fogHex: CHAPTERS_LEDGER[0].fogColor,
    baseParticleSpeed: CHAPTERS_LEDGER[0].particleSpeed,
    particleSpeed: CHAPTERS_LEDGER[0].particleSpeed,
    flightBoost: 0, // شتاب کوتاه ذره‌ها هنگام پرواز ناوبری (بعد از پرواز محو می‌شود)
    lookWeight: 1,
  };

  function applyProgress(p, fromTrigger) {
    const pp = Math.max(0, Math.min(1, p));
    state.progress = pp;
    state.targetU = progressToCurveU(pp);
    // کلاد S12: در نخستین به‌روزرسانیِ واقعیِ ScrollTrigger دوربین همان‌جا می‌ایستد
    // که اسکرولِ بازگردانی‌شده است (وگرنه از u=0 تا مقصد سر می‌خورد)
    if (fromTrigger && !applyProgress._snapped) {
      applyProgress._snapped = true;
      state.smoothU = state.targetU;
    }
    const station = stationAtProgress(pp);
    if (station !== state.station) {
      state.station = station;
      // کلاد (نیت): کلاس‌های بخش فقط وقتی ایستگاه عوض شد لمس می‌شوند، نه هر اسکرول
      sections.forEach((sec, i) => sec.classList.toggle('is-active', i === station));
      if (container) container.dataset.activeChapter = String(station);
      if (onStation) onStation(station);
    }
    state.fogHex = fogHexAtProgress(pp);
    state.baseParticleSpeed = particleSpeedAtProgress(pp);
    state.lookWeight = lookBlendAtProgress(pp);
    if (progressBarEl) progressBarEl.style.width = `${pp * 100}%`;
  }

  // هر فریم از حلقه‌ی رندر صدا زده می‌شود — شتاب ذره باید با عقب‌ماندگیِ زنده‌ی
  // دوربین حساب شود، نه فقط موقع اسکرول؛ وگرنه بعد از یک پرش بلند (ریل دسکتاپ)
  // سرعت ۲ برابر برای همیشه گیر می‌کند تا اسکرول بعدی.
  function tick(dt) {
    const travel = Math.min(1, Math.abs(state.targetU - state.smoothU) * 4);
    state.flightBoost = Math.max(0, state.flightBoost - (dt || 0.016) * 0.9);
    state.particleSpeed = state.baseParticleSpeed + travel + state.flightBoost;
  }

  // پرواز ناوبری شروع شد — ذره‌ها برای ~۱ ثانیه شتاب می‌گیرند
  function boost() { state.flightBoost = 1; }

  ScrollTrigger.create({
    trigger: container,
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
    onUpdate: (self) => applyProgress(self.progress, true),
  });

  applyProgress(0);
  tick(0.016);
  return { state, applyProgress, tick, boost };
}
