// scene-ledger.js — دفتر صحنه‌ی v8 (H2 Studio)
// منبع واحد حقیقت برای ۸ ایستگاه سفر: هیرو، معرفی، ۵ فصل، پایان‌بندی.
// cameraT = موقعیت ایستگاه در پیشرفت اسکرول (۰ تا ۱) — توزیع متعادل نئون
// (فاصله‌ی هیرو→معرفی و فصل ۵→پایان‌بندی مثل فصل‌های میانی نفس می‌کشد، نه ۰٫۰۶/۰٫۰۸).
// fogColor = رنگ مه‌ی هر ایستگاه (تیره، از پالت PRISM همان فصل).
// particleSpeed = ضریب سرعت ذره‌ها روی ایستگاه (بین ایستگاه‌ها تندتر می‌شود).
// lookScreen = شماره‌ی پرده‌ای که نگاه در آن ایستگاه رویش قفل می‌شود (۰ تا ۴).
// pullBack = عقب‌کشیدگی ایستگاه از پرده‌ی خودش (فقط هیرو/معرفی/پایان‌بندی؛ فصل‌ها ۰).

export const CHAPTERS_LEDGER = [
  { id: 'hero',  chapter: 0, cameraT: 0.00, fogColor: 0x050507, particleSpeed: 0.6, lookScreen: 0, pullBack: 1.15 },
  { id: 'intro', chapter: 1, cameraT: 0.13, fogColor: 0x0a0a12, particleSpeed: 0.8, lookScreen: 0, pullBack: 0.40 },
  { id: 's1',    chapter: 2, cameraT: 0.27, fogColor: 0x0a1418, particleSpeed: 1.0, lookScreen: 0, pullBack: 0 },
  { id: 's2',    chapter: 3, cameraT: 0.41, fogColor: 0x0a1216, particleSpeed: 1.0, lookScreen: 1, pullBack: 0 },
  { id: 's3',    chapter: 4, cameraT: 0.55, fogColor: 0x141009, particleSpeed: 1.0, lookScreen: 2, pullBack: 0 },
  { id: 's4',    chapter: 5, cameraT: 0.69, fogColor: 0x120e1c, particleSpeed: 1.0, lookScreen: 3, pullBack: 0 },
  { id: 's5',    chapter: 6, cameraT: 0.84, fogColor: 0x141009, particleSpeed: 1.0, lookScreen: 4, pullBack: 0 },
  { id: 'outro', chapter: 7, cameraT: 1.00, fogColor: 0x050507, particleSpeed: 0.6, lookScreen: 4, pullBack: 1.50 },
];

const N = CHAPTERS_LEDGER.length;

// بازه‌ی اسکرول هر ایستگاه — مرزها وسطِ cameraTهای همسایه‌اند (تک‌منبع حقیقت).
// کلاد (نیت): یک بار محاسبه می‌شود، نه در هر رویداد اسکرول.
const STATION_RANGES = CHAPTERS_LEDGER.map((s, i) => {
  const start = i === 0 ? 0 : (CHAPTERS_LEDGER[i - 1].cameraT + s.cameraT) / 2;
  const end = i === N - 1 ? 1 : (s.cameraT + CHAPTERS_LEDGER[i + 1].cameraT) / 2;
  return { start, end };
});

export function stationRanges() {
  return STATION_RANGES;
}

export function stationAtProgress(p) {
  for (let i = 0; i < N; i++) {
    if (p >= STATION_RANGES[i].start && p <= STATION_RANGES[i].end) return i;
  }
  return p <= 0 ? 0 : N - 1;
}

// نگاشت پیشرفت اسکرول (۰ تا ۱) به پارامتر منحنی u — خطیِ تکه‌ای از روی گره‌ها.
// گره‌های getPoint برای ۸ نقطه‌ی کنترل در u = i/7 هستند؛ cameraTها تقریباً همان‌اند،
// ولی این نگاشت دقیقاً روی ایستگاه‌ها قفل می‌شود (نه تقریباً).
export function progressToCurveU(p) {
  const pp = Math.max(0, Math.min(1, p));
  for (let i = 0; i < N - 1; i++) {
    const t0 = CHAPTERS_LEDGER[i].cameraT;
    const t1 = CHAPTERS_LEDGER[i + 1].cameraT;
    if (pp >= t0 && pp <= t1) {
      const f = t1 === t0 ? 0 : (pp - t0) / (t1 - t0);
      return (i + f) / (N - 1);
    }
  }
  return pp <= 0 ? 0 : 1;
}

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// وزن قفل نگاه روی مرکز پرده‌ی ایستگاه فعال — نزدیک ایستگاه ۱، بین ایستگاه‌ها ۰.
// (اصلاح نئون: lookAt روی نقطه‌ی بعدی منحنی کج می‌شود؛ باید روی مرکز پرده قفل شود.)
export function lookBlendAtProgress(p) {
  const st = stationAtProgress(p);
  const span = (STATION_RANGES[st].end - STATION_RANGES[st].start) / 2;
  const d = Math.abs(p - CHAPTERS_LEDGER[st].cameraT);
  return 1 - smoothstep(span * 0.35, span * 0.95, d);
}

function lerpHex(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

// رنگ مه در پیشرفت p — درون‌بینی خطی بین مهِ دو ایستگاه همسایه.
export function fogHexAtProgress(p) {
  const pp = Math.max(0, Math.min(1, p));
  for (let i = 0; i < N - 1; i++) {
    const t0 = CHAPTERS_LEDGER[i].cameraT;
    const t1 = CHAPTERS_LEDGER[i + 1].cameraT;
    if (pp >= t0 && pp <= t1) {
      const f = t1 === t0 ? 0 : (pp - t0) / (t1 - t0);
      return lerpHex(CHAPTERS_LEDGER[i].fogColor, CHAPTERS_LEDGER[i + 1].fogColor, f);
    }
  }
  return pp <= 0 ? CHAPTERS_LEDGER[0].fogColor : CHAPTERS_LEDGER[N - 1].fogColor;
}

// سرعت ذره در پیشرفت p — درون‌بینی بین سرعت ایستگاه‌های همسایه.
export function particleSpeedAtProgress(p) {
  const pp = Math.max(0, Math.min(1, p));
  for (let i = 0; i < N - 1; i++) {
    const t0 = CHAPTERS_LEDGER[i].cameraT;
    const t1 = CHAPTERS_LEDGER[i + 1].cameraT;
    if (pp >= t0 && pp <= t1) {
      const f = t1 === t0 ? 0 : (pp - t0) / (t1 - t0);
      return CHAPTERS_LEDGER[i].particleSpeed + (CHAPTERS_LEDGER[i + 1].particleSpeed - CHAPTERS_LEDGER[i].particleSpeed) * f;
    }
  }
  return pp <= 0 ? CHAPTERS_LEDGER[0].particleSpeed : CHAPTERS_LEDGER[N - 1].particleSpeed;
}
