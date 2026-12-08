// nav-morph.js — ناوبری مورفینگ کوپ (گزینه‌ی ب) روی v8
// الگوی ۸ + ۱ از مشورت نئون (۱۸:۱۳): موبایل = کپسول فشرده با تامبنیل ۴۸×۲۸ کنار هر فصل؛
// دسکتاپ = ریل ۷ نقطه‌ای + کارت پیش‌نمایش شناور با هاور (پوستر ۱۶:۹ + کیکر + تیتر).
// هر دو از همان Scene Ledger می‌خوانند؛ انتخاب = پرواز (flyTo)، نه تلپورت.
// تامبنیل‌ها زنده از فریم فیلم‌ها گرفته می‌شوند (بدون دارایی تازه)؛ معرفی = پرتره.
import { gsap } from 'gsap';
import { CHAPTERS_LEDGER } from 'scene-ledger';

const MOBILE_ROWS = [1, 2, 3, 4, 5, 6, 7]; // معرفی + ۵ فصل + پایان‌بندی
const THUMB_W = 96, THUMB_H = 56; // کلاد S8: ۲ برابر نمایش (۴۸×۲۸) تا روی ۳× تار نشود
const POSTER_W = 384, POSTER_H = 216; // کلاد S8: ۲ برابر نمایش (۲۰۰×۱۱۲)

function accentHex(chapter) {
  // رنگ لهجه‌ی هر ایستگاه — از پرده‌ی همان فصل؛ هیرو/معرفی = فیروزه‌ای، پایان‌بندی = طلایی
  const map = { 0: 0x22d3ee, 1: 0x22d3ee, 2: 0x22d3ee, 3: 0xe879f9, 4: 0x10b981, 5: 0xa78bfa, 6: 0xd4af37, 7: 0xd4af37 };
  return map[chapter] || 0x22d3ee;
}

function hexCss(hex) {
  return '#' + hex.toString(16).padStart(6, '0');
}

// قاب فعلی ویدیو را (cover-fit) به dataURL تبدیل می‌کند.
// کلاد B4: (۱) فقط وقتی فریم واقعاً هست (readyState ≥ ۲) می‌کشیم — وگرنه سیاه کش
// می‌شد؛ (۲) روی ویدیوی بافت load() نمی‌زنیم (readyStateاش را صفر می‌کرد و تا ۴
// ویدیو را موقع بازشدن منو دانلود می‌کرد)؛ (۳) قابِ کاملاً سیاه (فریم ۰ که معمولاً
// فیدِ تاریک است) را نمی‌پذیریم — جایگزین: بلوک رنگی.
function captureFrame(videoEl, w, h) {
  return new Promise((resolve) => {
    const draw = () => {
      try {
        if (videoEl.readyState < 2 || !videoEl.videoWidth) return resolve(null);
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const x = c.getContext('2d');
        const sw = videoEl.videoWidth, sh = videoEl.videoHeight;
        const s = Math.max(w / sw, h / sh);
        const dw = sw * s, dh = sh * s;
        x.drawImage(videoEl, (w - dw) / 2, (h - dh) / 2, dw, dh);
        // قابِ سیاه را رد کن — میانگین روشنایی چند پیکسلِ مرکز
        const probe = x.getImageData(Math.floor(w / 2) - 4, Math.floor(h / 2) - 4, 8, 8).data;
        let lum = 0;
        for (let k = 0; k < probe.length; k += 4) lum += probe[k] + probe[k + 1] + probe[k + 2];
        const avg = lum / (probe.length / 4) / 3;
        if (avg < 6) return resolve(null);
        resolve(c.toDataURL('image/jpeg', 0.82));
      } catch (e) { resolve(null); }
    };
    if (videoEl.readyState >= 2 && videoEl.videoWidth) { draw(); return; }
    let done = false;
    const finish = () => { if (!done) { done = true; draw(); } };
    videoEl.addEventListener('loadeddata', finish, { once: true });
    setTimeout(finish, 1500);
  });
}

export function createMorphNav(opts) {
  const {
    filmVideos, portraitImg, railEl, railButtons, railSections,
    capsuleEl, flyTo, sectionName, serviceNum, serviceSpec, getStation,
  } = opts;
  const isDesktopHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const thumbCache = new Map(); // chapter -> dataURL (96×56)
  const posterCache = new Map(); // chapter -> dataURL (384×216)
  const thumbPending = new Map(); // chapter -> Promise (کلاد B4: وعده کش می‌شود، نه مقدار)
  const posterPending = new Map();

  // ---------- کارت مورف موبایل ----------
  const card = document.createElement('div');
  card.className = 'nav-morph-card';
  card.hidden = true;
  card.setAttribute('role', 'menu');
  const rowsEl = document.createElement('div');
  rowsEl.className = 'nav-morph-card__rows';
  card.appendChild(rowsEl);
  document.body.appendChild(card);

  let menuOpen = false;

  function thumbFor(chapter) {
    // معرفی = پرتره؛ فصل‌ها = فریم فیلم همان فصل؛ پایان‌بندی = فیلم حلقه (فصل ۵)
    if (chapter === 1) {
      const src = portraitImg && (portraitImg.currentSrc || portraitImg.src);
      return Promise.resolve(src || null);
    }
    const filmIdx = chapter === 7 ? 4 : chapter - 2;
    const videoEl = filmVideos[filmIdx];
    if (!videoEl) return Promise.resolve(null);
    if (thumbCache.has(chapter)) return Promise.resolve(thumbCache.get(chapter));
    if (thumbPending.has(chapter)) return thumbPending.get(chapter);
    const p = captureFrame(videoEl, THUMB_W, THUMB_H).then((url) => {
      thumbPending.delete(chapter);
      if (url) thumbCache.set(chapter, url);
      return url;
    });
    thumbPending.set(chapter, p);
    return p;
  }

  function buildRows() {
    const station = getStation();
    rowsEl.innerHTML = '';
    MOBILE_ROWS.forEach((chapter) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'nav-row' + (chapter === station ? ' is-current' : '');
      row.setAttribute('role', 'menuitem');
      row.dataset.chapter = String(chapter);
      const accent = hexCss(accentHex(chapter));
      row.innerHTML =
        '<span class="nav-row__thumb" style="background:' + accent + '"></span>' +
        '<span class="nav-row__num">' + (serviceNum(chapter) || '') + '</span>' +
        '<span class="nav-row__title"></span>' +
        '<span class="nav-row__dot" aria-hidden="true"></span>';
      row.querySelector('.nav-row__title').textContent = sectionName(chapter);
      row.addEventListener('click', () => {
        closeMenu();
        flyTo(chapter);
      });
      rowsEl.appendChild(row);
      // تامبنیل را ناهمگام می‌گذاریم — اول رنگ لهجه، بعد فریم واقعی
      thumbFor(chapter).then((url) => {
        if (!url) return;
        const thumb = row.querySelector('.nav-row__thumb');
        if (!thumb || !thumb.isConnected) return;
        thumb.style.background = '';
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        thumb.appendChild(img);
      });
    });
  }

  function morphOrigin() {
    // نقطه‌ی شروع مورف = مرکز کپسول (مورف واقعی از قرص، نه از گوشه‌ی ثابت)
    try {
      const r = capsuleEl.getBoundingClientRect();
      const cr = card.getBoundingClientRect();
      return (r.left + r.width / 2 - cr.left) + 'px ' + (r.top + r.height / 2 - cr.top) + 'px';
    } catch (e) { return 'top left'; }
  }

  function openMenu() {
    if (menuOpen) return;
    menuOpen = true;
    card.setAttribute('aria-label', railEl.getAttribute('aria-label') || '');
    buildRows();
    card.hidden = false;
    capsuleEl.setAttribute('aria-expanded', 'true');
    // کلاد S7: تویینِ بستنِ در حال اجرا را بکش — وگرنه onCompleteاش کارت را با
    // menuOpen=true مخفی می‌کند؛ morphOrigin بعد از کشتن خوانده می‌شود
    gsap.killTweensOf(card);
    gsap.fromTo(card,
      { scale: 0.55, opacity: 0, y: -10, transformOrigin: morphOrigin() },
      { scale: 1, opacity: 1, y: 0, duration: 0.4, ease: 'power3.out', overwrite: true });
    // کلاد S13: فوکوس به داخل منو می‌رود (روی فصل فعلی، وگرنه ردیف اول)
    const current = rowsEl.querySelector('.nav-row.is-current') || rowsEl.querySelector('.nav-row');
    if (current) current.focus();
  }

  function closeMenu() {
    if (!menuOpen) return;
    menuOpen = false;
    capsuleEl.setAttribute('aria-expanded', 'false');
    gsap.killTweensOf(card);
    gsap.to(card, {
      scale: 0.55, opacity: 0, y: -10, duration: 0.2, ease: 'power3.in', overwrite: true,
      onComplete: () => { card.hidden = true; },
    });
    // کلاد S13: فوکوس به کپسول برمی‌گردد (فقط اگر فوکوس داخل منو بود)
    if (card.contains(document.activeElement) && capsuleEl) capsuleEl.focus();
  }

  function toggleMenu() { if (menuOpen) closeMenu(); else openMenu(); }

  if (capsuleEl) {
    capsuleEl.addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(); });
    capsuleEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleMenu(); }
      // Escape فقط در document keydown است (کلاد: دو بار هندل می‌شد)
    });
  }
  document.addEventListener('pointerdown', (e) => {
    if (menuOpen && !card.contains(e.target) && e.target !== capsuleEl && !capsuleEl.contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  // کلاد S13: کلیدهای جهت‌دار بین ردیف‌های منو حرکت می‌کنند
  rowsEl.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const rows = Array.from(rowsEl.querySelectorAll('.nav-row'));
    const i = rows.indexOf(document.activeElement);
    const next = e.key === 'ArrowDown' ? Math.min(rows.length - 1, i + 1) : Math.max(0, i - 1);
    if (rows[next]) rows[next].focus();
  });
  // کلاد S13: تغییر زبان متن ردیف‌ها را تازه می‌کند (وگرنه منوی باز کهنه می‌ماند)
  // چت‌جی‌پی‌تی (ایراد کوچک): بازسازی ردیف‌ها فوکوس را می‌انداخت. فصلِ ردیفِ
  // فوکوس‌شده را نگه می‌داریم و بعد از بازسازی به همان فصل برمی‌گردانیم.
  new MutationObserver(() => {
    if (!menuOpen) return;
    const focused = rowsEl.querySelector('.nav-row:focus');
    const chapter = focused ? focused.dataset.chapter : null;
    buildRows();
    if (chapter) {
      const row = rowsEl.querySelector('.nav-row[data-chapter="' + chapter + '"]');
      if (row) row.focus();
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  window.addEventListener('wheel', () => { if (menuOpen) closeMenu(); }, { passive: true });

  // ---------- کارت پیش‌نمایش دسکتاپ ----------
  const preview = document.createElement('div');
  preview.className = 'nav-preview-card';
  preview.hidden = true;
  preview.innerHTML =
    '<img class="nav-preview-card__poster" alt="">' +
    '<div class="nav-preview-card__kicker"></div>' +
    '<div class="nav-preview-card__title"></div>';
  document.body.appendChild(preview);
  const posterEl = preview.querySelector('.nav-preview-card__poster');
  const kickerEl = preview.querySelector('.nav-preview-card__kicker');
  const titleEl = preview.querySelector('.nav-preview-card__title');
  let previewChapter = -1;
  let previewVisible = false;

  function posterFor(chapter) {
    if (chapter === 1) {
      const src = portraitImg && (portraitImg.currentSrc || portraitImg.src);
      return Promise.resolve(src || null);
    }
    const filmIdx = chapter === 7 ? 4 : chapter - 2;
    const videoEl = filmVideos[filmIdx];
    if (!videoEl) return Promise.resolve(null);
    if (posterCache.has(chapter)) return Promise.resolve(posterCache.get(chapter));
    if (posterPending.has(chapter)) return posterPending.get(chapter);
    const p = captureFrame(videoEl, POSTER_W, POSTER_H).then((url) => {
      posterPending.delete(chapter);
      if (url) posterCache.set(chapter, url);
      return url;
    });
    posterPending.set(chapter, p);
    return p;
  }

  function kickerFor(chapter) {
    if (chapter >= 2 && chapter <= 6) return serviceSpec(chapter) || '';
    return CHAPTERS_LEDGER[chapter].id.toUpperCase();
  }

  function setPreviewContent(chapter) {
    titleEl.textContent = sectionName(chapter);
    kickerEl.textContent = kickerFor(chapter);
    posterFor(chapter).then((url) => {
      if (chapter !== previewChapter) return;
      // کلاد S8: اگر پوستر نیست، پوسترِ فصلِ قبلی زیر تیترِ تازه نماند
      if (!url) { posterEl.style.visibility = 'hidden'; return; }
      posterEl.style.visibility = 'visible';
      if (posterEl.src === url) return;
      gsap.killTweensOf(posterEl);
      gsap.to(posterEl, {
        opacity: 0, duration: 0.12, ease: 'power2.out', overwrite: true,
        onComplete: () => {
          if (chapter !== previewChapter) return; // کلاد S8: پوسترِ کهنه ننشیند
          posterEl.src = url;
          gsap.to(posterEl, { opacity: 1, duration: 0.15, ease: 'power2.out', overwrite: true });
        },
      });
    });
  }

  function showPreview(railIdx) {
    const chapter = railSections[railIdx];
    const btn = railButtons[railIdx];
    if (!btn) return;
    const firstShow = !previewVisible;
    previewChapter = chapter;
    setPreviewContent(chapter);
    // کلاد S8: اول نمایش بده، بعد اندازه بگیر — offsetHeightِ کارتِ مخفی ۰ است
    if (firstShow) {
      preview.hidden = false;
      previewVisible = true;
      railEl.classList.add('has-preview');
    }
    // سر خوردن کارت کنار نقطه‌ی هاورشده (مورف موقعیتی، نه ۷ پاپ‌آپ جدا)
    const r = btn.getBoundingClientRect();
    const h = preview.offsetHeight || 190;
    const y = Math.max(12, Math.min(window.innerHeight - h - 12, r.top + r.height / 2 - h / 2));
    // کلاد S7: تویینِ پیشین را بکش تا هاورِ سریع کارت را در حالت نامرئی رها نکند
    gsap.killTweensOf(preview);
    if (firstShow) {
      gsap.set(preview, { y });
      gsap.fromTo(preview, { opacity: 0, x: -8 }, { opacity: 1, x: 0, duration: 0.25, ease: 'power3.out', overwrite: true });
    } else {
      gsap.to(preview, { y, duration: 0.35, ease: 'power3.out', overwrite: true });
    }
  }

  function hidePreview() {
    if (!previewVisible) return;
    previewVisible = false;
    previewChapter = -1;
    railEl.classList.remove('has-preview');
    gsap.killTweensOf(preview);
    gsap.to(preview, {
      opacity: 0, duration: 0.2, ease: 'power2.in', overwrite: true,
      onComplete: () => { preview.hidden = true; },
    });
  }

  if (isDesktopHover && railEl) {
    railButtons.forEach((btn, i) => {
      btn.addEventListener('mouseenter', () => showPreview(i));
      btn.addEventListener('focus', () => showPreview(i));
      // کلاد S8: با تب‌کردن بیرون از ریل، کارت بسته می‌شود (نه وقتی بین نقطه‌ها می‌رویم)
      btn.addEventListener('blur', (e) => { if (!railEl.contains(e.relatedTarget)) hidePreview(); });
    });
    railEl.addEventListener('mouseleave', hidePreview);
    window.addEventListener('wheel', hidePreview, { passive: true });
  }

  return {
    openMenu, closeMenu, toggleMenu, hidePreview,
    flyToChapter: flyTo,
  };
}
