import { World } from "./world.js";

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;
const isSmallViewport = window.matchMedia("(max-width: 768px)").matches;

/* ==========================================================================
   Toast Feedback
   ========================================================================== */
const toastEl = document.getElementById("toast");
let toastTimer = null;

function showToast(message) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add("is-open");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("is-open"), 2800);
}

/* ==========================================================================
   Lenis + GSAP ScrollTrigger Smooth Scroll
   - Desktop fine pointer: Lenis smooths wheel/trackpad synced to GSAP ticker
   - Touch phones / reduced motion: native OS momentum scroll stays untouched
   ========================================================================== */
let lenis = null;

function initSmoothScroll() {
  const hasGSAP = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";
  if (hasGSAP) {
    window.gsap.registerPlugin(window.ScrollTrigger);
  }

  if (typeof window.Lenis !== "undefined" && !prefersReducedMotion && !isCoarsePointer) {
    lenis = new window.Lenis({
      duration: 1.08,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      syncTouch: false,
    });

    if (hasGSAP) {
      lenis.on("scroll", window.ScrollTrigger.update);
      window.gsap.ticker.add((time) => {
        lenis.raf(time * 1000);
      });
      window.gsap.ticker.lagSmoothing(0);
    } else {
      const raf = (time) => {
        lenis.raf(time);
        requestAnimationFrame(raf);
      };
      requestAnimationFrame(raf);
    }
  }
}

function scrollToTarget(selector) {
  const target = document.querySelector(selector);
  if (!target) return;
  // For sticky 200svh stations, landing near the start settles immediately into the station view
  const isStation = target.classList.contains("station");
  const offset = isStation ? 0 : -60;
  if (lenis) {
    lenis.scrollTo(target, { offset, duration: 1.05 });
  } else {
    const top = target.getBoundingClientRect().top + window.scrollY + offset;
    window.scrollTo({ top, behavior: prefersReducedMotion ? "auto" : "smooth" });
  }
}

/* ==========================================================================
   3D Gallery World + Product Rings & Flip Cards
   ========================================================================== */
const FINISH_KEYS = ["main", "gold", "black"];

const STATION_MEDIA = {
  washbasin: [
    { sm: "assets/media/img/washbasin-main-sm.webp", lg: "assets/media/img/washbasin-main-lg.webp" },
    { sm: "assets/media/img/washbasin-gold-sm.webp", lg: "assets/media/img/washbasin-gold-lg.webp" },
    { sm: "assets/media/img/washbasin-black-sm.webp", lg: "assets/media/img/washbasin-black-lg.webp" },
  ],
  toilet: [
    [{ sm: "assets/media/img/toilet-main-sm.webp", lg: "assets/media/img/toilet-main-lg.webp" }],
    [{ sm: "assets/media/img/toilet-gold-sm.webp", lg: "assets/media/img/toilet-gold-lg.webp" }],
    [{ sm: "assets/media/img/toilet-black-sm.webp", lg: "assets/media/img/toilet-black-lg.webp" }],
  ],
  shower: [
    { sm: "assets/media/img/shower-main-sm.webp", lg: "assets/media/img/shower-main-lg.webp" },
    { sm: "assets/media/img/shower-gold-sm.webp", lg: "assets/media/img/shower-gold-lg.webp" },
    { sm: "assets/media/img/shower-black-sm.webp", lg: "assets/media/img/shower-black-lg.webp" },
  ],
  kitchen: [
    [
      { sm: "assets/media/img/sink-gold-sm.webp", lg: "assets/media/img/sink-gold-lg.webp" },
      { sm: "assets/media/img/sink-silver-sm.webp", lg: "assets/media/img/sink-silver-lg.webp" },
    ],
    [
      { sm: "assets/media/img/gaaz-gold-sm.webp", lg: "assets/media/img/gaaz-gold-lg.webp" },
      { sm: "assets/media/img/gaaz-black-sm.webp", lg: "assets/media/img/gaaz-black-lg.webp" },
    ],
    [
      { sm: "assets/media/img/hood-gold-sm.webp", lg: "assets/media/img/hood-gold-lg.webp" },
      { sm: "assets/media/img/hood-silver-sm.webp", lg: "assets/media/img/hood-silver-lg.webp" },
    ],
  ],
};

let world = null;
let kitchenCard = null;

function initWorld() {
  const canvas = document.getElementById("world");
  if (!canvas) {
    document.documentElement.classList.add("no-webgl");
    return;
  }

  const sections = Array.from(document.querySelectorAll("[data-section]")).map((el) => ({
    id: el.id,
    el,
    type: el.dataset.section,
    clip: el.dataset.clip || null,
    backClip: el.dataset.backClip || null,
  }));

  try {
    world = new World({
      canvas,
      sections,
      outroEl: document.getElementById("tools"),
      isSmall: isSmallViewport,
      reduced: prefersReducedMotion,
      onReady: () => {
        document.documentElement.classList.add("world-ready");
      },
    });
    window.__app = { renderer: world.renderer, world };
  } catch (err) {
    console.warn("WebGL unavailable, falling back to static gallery:", err);
    document.documentElement.classList.add("no-webgl");
    return;
  }

  // 1. Washbasin 3D Ring (TUFT pattern)
  wireRingStation("washbasin", STATION_MEDIA.washbasin);

  // 2. Toilet 3D Flip Card (rotates 180deg in 3D space on color switch)
  wireToiletFlip();

  // 3. Shower 3D Ring (TUFT pattern)
  wireRingStation("shower", STATION_MEDIA.shower);

  // 4. Kitchen 3D Flip Card (flips between sink / hob / hood, crossfades finishes)
  const kitchenAnchor = document.querySelector('#kitchen [data-anchor="kitchen"]');
  if (kitchenAnchor) {
    kitchenCard = world.createFlip("kitchen", kitchenAnchor, STATION_MEDIA.kitchen, 1);
  }
}

function wireRingStation(id, items) {
  const section = document.getElementById(id);
  const anchor = section?.querySelector('[data-anchor="ring"]');
  if (!section || !anchor) return;

  const buttons = Array.from(section.querySelectorAll(".swatch-btn"));
  const activeName = section.querySelector(".swatch-active-name");
  const fallbackImg = section.querySelector(".anchor-fallback");

  const syncUI = (idx) => {
    const key = FINISH_KEYS[idx] || "main";
    buttons.forEach((btn) => {
      const pressed = btn.dataset.finish === key;
      btn.setAttribute("aria-pressed", String(pressed));
      if (pressed && activeName) {
        activeName.textContent = btn.dataset.label || btn.textContent.trim();
      }
    });
    if (fallbackImg && items[idx]) {
      fallbackImg.src = items[idx].sm;
    }
  };

  const ring = world ? world.createRing(id, anchor, items, (idx) => syncUI(idx)) : null;

  buttons.forEach((btn, idx) => {
    btn.addEventListener("click", () => {
      syncUI(idx);
      ring?.goToFinish(idx);
    });
  });

  section.querySelector("[data-ring-prev]")?.addEventListener("click", () => ring?.stepBy(-1));
  section.querySelector("[data-ring-next]")?.addEventListener("click", () => ring?.stepBy(1));
}

function wireToiletFlip() {
  const section = document.getElementById("toilet");
  const anchor = section?.querySelector('[data-anchor="flip"]');
  if (!section || !anchor) return;

  const buttons = Array.from(section.querySelectorAll(".swatch-btn"));
  const activeName = section.querySelector(".swatch-active-name");
  const fallbackImg = section.querySelector(".anchor-fallback");

  const card = world ? world.createFlip("toilet", anchor, STATION_MEDIA.toilet, 0.75) : null;

  buttons.forEach((btn, idx) => {
    btn.addEventListener("click", () => {
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      if (activeName) activeName.textContent = btn.dataset.label || btn.textContent.trim();
      if (fallbackImg && STATION_MEDIA.toilet[idx]?.[0]) {
        fallbackImg.src = STATION_MEDIA.toilet[idx][0].sm;
      }
      card?.setProduct(idx);
    });
  });
}

/* ==========================================================================
   Kopp-Style Station Navigation + Walkthrough Progress Bars (GSAP ScrollTrigger)
   ========================================================================== */
function initNavigation() {
  const header = document.querySelector(".site-header");
  const koppFill = document.querySelector(".kopp-fill");
  const dots = Array.from(document.querySelectorAll(".kopp-dot"));
  const stationIds = dots.map((d) => d.dataset.target);

  const onScroll = () => {
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 24);
    if (koppFill) {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      koppFill.style.transform = `scaleY(${ratio.toFixed(4)})`;
    }
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  document.querySelectorAll("[data-scroll]").forEach((el) => {
    el.addEventListener("click", (e) => {
      const target = el.dataset.scroll || el.getAttribute("href");
      if (target && target.startsWith("#")) {
        e.preventDefault();
        scrollToTarget(target);
      }
    });
  });

  dots.forEach((btn) => {
    btn.addEventListener("click", () => scrollToTarget(`#${btn.dataset.target}`));
  });

  const setActive = (id) => {
    dots.forEach((btn) => {
      if (btn.dataset.target === id) btn.setAttribute("aria-current", "location");
      else btn.removeAttribute("aria-current");
    });
  };

  // Walkthrough HUD progress bars & active station tracking via GSAP ScrollTrigger
  if (typeof window.ScrollTrigger !== "undefined") {
    document.querySelectorAll(".walk").forEach((walkEl) => {
      const fill = walkEl.querySelector(".walk-bar-fill");
      if (!fill) return;
      window.ScrollTrigger.create({
        trigger: walkEl,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          fill.style.transform = `scaleX(${Math.max(0.03, self.progress).toFixed(3)})`;
        },
      });
    });

    stationIds.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      window.ScrollTrigger.create({
        trigger: el,
        start: "top 52%",
        end: "bottom 48%",
        onEnter: () => setActive(id),
        onEnterBack: () => setActive(id),
      });
    });
  } else {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(entry.target.id);
        });
      },
      { rootMargin: "-42% 0px -42% 0px" }
    );
    stationIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) obs.observe(el);
    });
  }
}

/* ==========================================================================
   Kitchen 3-State Accessible Tab Switcher (Sink / Hob / Hood)
   ========================================================================== */
function initKitchenTabs() {
  const tablist = document.getElementById("kitchen-tablist");
  if (!tablist) return;

  const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
  const panels = tabs.map((tab) => document.getElementById(tab.dataset.panel));
  const fallbackImg = document.querySelector("#kitchen .anchor-fallback");

  const updateKitchenFallback = (pIdx, fIdx) => {
    if (fallbackImg && STATION_MEDIA.kitchen[pIdx]?.[fIdx]) {
      fallbackImg.src = STATION_MEDIA.kitchen[pIdx][fIdx].sm;
    }
  };

  const selectTab = (targetTab, { moveFocus = false } = {}) => {
    const pIdx = Number(targetTab.dataset.product || 0);
    tabs.forEach((tab, idx) => {
      const selected = tab === targetTab;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      const panel = panels[idx];
      if (panel) {
        if (selected) panel.removeAttribute("hidden");
        else panel.setAttribute("hidden", "until-found");
      }
    });

    kitchenCard?.setProduct(pIdx);
    const activePanel = panels[pIdx];
    const activeSwatchIdx = activePanel
      ? Array.from(activePanel.querySelectorAll(".swatch-btn")).findIndex(
          (b) => b.getAttribute("aria-pressed") === "true"
        )
      : 0;
    updateKitchenFallback(pIdx, Math.max(0, activeSwatchIdx));

    if (moveFocus) targetTab.focus();
    targetTab.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  };

  tabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => selectTab(tab));

    tab.addEventListener("keydown", (e) => {
      // RTL keyboard semantics: ArrowLeft advances to next tab, ArrowRight goes back
      let nextIdx = null;
      if (e.key === "ArrowLeft") nextIdx = (idx + 1) % tabs.length;
      else if (e.key === "ArrowRight") nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = tabs.length - 1;

      if (nextIdx !== null) {
        e.preventDefault();
        selectTab(tabs[nextIdx], { moveFocus: true });
      }
    });

    const panel = panels[idx];
    if (panel) {
      panel.addEventListener("beforematch", () => selectTab(tab));

      // Sub-finish swatches inside each kitchen appliance tab
      const swatches = Array.from(panel.querySelectorAll(".swatch-btn"));
      const nameOut = panel.querySelector(".swatch-active-name");
      swatches.forEach((btn, fIdx) => {
        btn.addEventListener("click", () => {
          swatches.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
          if (nameOut) nameOut.textContent = btn.dataset.label || btn.textContent.trim();
          kitchenCard?.setFinish(fIdx);
          updateKitchenFallback(idx, fIdx);
        });
      });
    }
  });
}

/* ==========================================================================
   Subtle Pointer Tilt on Configurator & Contact Photos (Desktop Fine Pointer)
   ========================================================================== */
function initPointerTilt() {
  if (isCoarsePointer || prefersReducedMotion) return;
  document.querySelectorAll("[data-tilt]").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty("--ry", `${(nx * 6).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${(-ny * 5).toFixed(2)}deg`);
    });
    el.addEventListener("pointerleave", () => {
      el.style.setProperty("--ry", "0deg");
      el.style.setProperty("--rx", "0deg");
    });
  });
}

/* ==========================================================================
   Configurator (Faucet + Washbasin + Finish -> Live Summary, Zero Fake Prices)
   ========================================================================== */
const CFG_STATE = {
  faucet: "شیر پایه بلند مینیمال",
  basin: "روشویی کاسه‌ای بیضی",
  finish: "main",
};

const FINISH_INFO = {
  main: {
    label: "نیکل برس‌خورده",
    imgSm: "assets/media/img/washbasin-main-sm.webp",
    imgLg: "assets/media/img/washbasin-main-lg.webp",
    note: "پوشش PVD مات؛ مقاوم در برابر لک آب و هماهنگ با سنگ کرم.",
  },
  gold: {
    label: "طلایی برس‌خورده",
    imgSm: "assets/media/img/washbasin-gold-sm.webp",
    imgLg: "assets/media/img/washbasin-gold-lg.webp",
    note: "بافت برس‌خورده گرم؛ ایده‌آل برای نورپردازی مخفی و متریال‌های روشن.",
  },
  black: {
    label: "مشکی مات",
    imgSm: "assets/media/img/washbasin-black-sm.webp",
    imgLg: "assets/media/img/washbasin-black-lg.webp",
    note: "پوشش الکترواستاتیک ضدخش؛ کنتراست مدرن روی سطوح سنگی روشن.",
  },
};

const FAUCET_COMPAT = {
  "شیر پایه بلند مینیمال": "نصب روکار کنار کاسه بدون تخریب دیوار",
  "شیر توکار دیواری": "نیازمند لوله‌کشی توکار پیش از کاشی‌کاری",
  "شیر اهرمی کوتاه": "مناسب نصب روی لبه روشویی یا صفحه سنگی کم‌عمق",
};

function renderConfigurator() {
  const finishObj = FINISH_INFO[CFG_STATE.finish] || FINISH_INFO.main;

  document.querySelectorAll("[data-cfg-group]").forEach((btn) => {
    const group = btn.dataset.cfgGroup;
    const val = btn.dataset.cfgValue;
    btn.setAttribute("aria-pressed", String(CFG_STATE[group] === val));
  });

  const imgEl = document.getElementById("cfg-preview-img");
  if (imgEl) {
    imgEl.src = finishObj.imgSm;
    imgEl.srcset = `${finishObj.imgSm} 720w, ${finishObj.imgLg} 1280w`;
    imgEl.alt = `پیش‌نمایش ${CFG_STATE.faucet} و ${CFG_STATE.basin} با روکش ${finishObj.label}`;
  }

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  setText("sum-faucet", CFG_STATE.faucet);
  setText("sum-basin", CFG_STATE.basin);
  setText("sum-finish", finishObj.label);
  setText("sum-compat", FAUCET_COMPAT[CFG_STATE.faucet] || "");
  setText("sum-note", finishObj.note);
}

function getConfiguratorSummaryText() {
  const finishObj = FINISH_INFO[CFG_STATE.finish] || FINISH_INFO.main;
  return `ترکیب انتخابی در نمایشگاه تأسیسات آریا (دمو):\n• شیر: ${CFG_STATE.faucet}\n• روشویی: ${CFG_STATE.basin}\n• روکش: ${finishObj.label}`;
}

function initConfigurator() {
  document.querySelectorAll("[data-cfg-group]").forEach((btn) => {
    btn.addEventListener("click", () => {
      CFG_STATE[btn.dataset.cfgGroup] = btn.dataset.cfgValue;
      renderConfigurator();
    });
  });

  // Station CTA buttons sync finish into configurator or append to consultation notes
  document.querySelectorAll("[data-pick-station]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const scope = btn.closest(".tab-panel") || btn.closest("section");
      const activeSwatch = scope?.querySelector('.swatch-btn[aria-pressed="true"]');
      const finishKey = activeSwatch?.dataset.finish;

      if (btn.hasAttribute("data-cfg-sync") && finishKey && FINISH_INFO[finishKey]) {
        CFG_STATE.finish = finishKey;
        renderConfigurator();
      }

      const label = btn.dataset.pickLabel;
      const notesField = document.getElementById("contact-notes");
      if (label && notesField) {
        const swatchLabel = activeSwatch?.dataset.label || "";
        const line = swatchLabel ? `${label} — روکش ${swatchLabel}` : label;
        if (!notesField.value.includes(line)) {
          notesField.value = notesField.value ? `${notesField.value}\n${line}` : line;
        }
      }

      scrollToTarget(btn.dataset.pickDest || "#tools");
      showToast(btn.hasAttribute("data-cfg-sync") ? "روکش انتخابی در کانفیگوراتور اعمال شد" : "مدل به لیست مشاوره اضافه شد");
    });
  });

  document.getElementById("cfg-copy-btn")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(getConfiguratorSummaryText());
      showToast("خلاصه انتخاب در کلیپ‌بورد کپی شد");
    } catch {
      showToast("خلاصه آماده ارسال در فرم مشاوره است");
    }
  });

  document.getElementById("cfg-send-btn")?.addEventListener("click", () => {
    const notesField = document.getElementById("contact-notes");
    if (notesField) notesField.value = getConfiguratorSummaryText();
    scrollToTarget("#contact");
    showToast("خلاصه ترکیب به فرم مشاوره منتقل شد");
  });

  renderConfigurator();
}

/* ==========================================================================
   Faucet Finder (3 Short Questions -> Recommendation)
   ========================================================================== */
const FINDER_STATE = { space: "guest", style: "warm", priority: "clean" };

function computeFinderMatch() {
  const { space, style, priority } = FINDER_STATE;

  if (space === "kitchen") {
    const isGold = style === "gold";
    return {
      title: isGold ? "شیر آشپزخانه آبشاری طلایی برس‌خورده" : "شیر آشپزخانه شلنگ‌دار دودی مات",
      reason:
        priority === "clean"
          ? "خروجی آب دوحالته با بدنه ضدلک؛ شست‌وشوی سریع سینک بدون پاشش."
          : "گردن بلند چرخشی با آبفشان کاهنده مصرف و هماهنگ با سینک مدرن.",
      img: isGold ? "assets/media/img/sink-gold-sm.webp" : "assets/media/img/sink-silver-sm.webp",
      apply: { faucet: "شیر پایه بلند مینیمال", basin: "روشویی سنگی یکپارچه", finish: isGold ? "gold" : "black" },
    };
  }

  if (space === "master") {
    const finish = style === "dark" ? "black" : style === "gold" ? "gold" : "main";
    return {
      title: `شیر توکار دیواری — ${FINISH_INFO[finish].label}`,
      reason:
        priority === "focal"
          ? "بدنه مینیمال توکار که سطح سنگ روشویی را خلوت و معماری نگه می‌دارد."
          : "نظافت آسان صفحه روشویی بدون تجمع رسوب دور پایه شیر.",
      img: FINISH_INFO[finish].imgSm,
      apply: { faucet: "شیر توکار دیواری", basin: "روشویی کاسه‌ای بیضی", finish },
    };
  }

  const finish = style === "gold" ? "gold" : style === "dark" ? "black" : "main";
  const faucet = priority === "focal" ? "شیر پایه بلند مینیمال" : "شیر اهرمی کوتاه";
  return {
    title: `${faucet} — ${FINISH_INFO[finish].label}`,
    reason:
      priority === "water"
        ? "پرلاتور کاهنده مصرف با پاشش نرم و کنترل دقیق دمای آب."
        : "تناسب ارتفاع با کاسه روشویی و نظافت سریع روزمره.",
    img: FINISH_INFO[finish].imgSm,
    apply: { faucet, basin: "روشویی کاسه‌ای بیضی", finish },
  };
}

function initFinder() {
  const buttons = Array.from(document.querySelectorAll("[data-finder-q]"));
  const imgEl = document.getElementById("finder-img");
  const titleEl = document.getElementById("finder-title");
  const reasonEl = document.getElementById("finder-reason");
  const applyBtn = document.getElementById("finder-apply-btn");

  let match = computeFinderMatch();

  const update = () => {
    buttons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(FINDER_STATE[btn.dataset.finderQ] === btn.dataset.finderVal));
    });
    match = computeFinderMatch();
    if (imgEl) {
      imgEl.src = match.img;
      imgEl.alt = match.title;
    }
    if (titleEl) titleEl.textContent = match.title;
    if (reasonEl) reasonEl.textContent = match.reason;
  };

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      FINDER_STATE[btn.dataset.finderQ] = btn.dataset.finderVal;
      update();
    });
  });

  applyBtn?.addEventListener("click", () => {
    Object.assign(CFG_STATE, match.apply);
    renderConfigurator();
    showToast("پیشنهاد پیداکننده روی کانفیگوراتور اعمال شد");
  });

  update();
}

/* ==========================================================================
   Contact Form (Inline Per-Field Validation + Demo Confirmation)
   ========================================================================== */
function initContactForm() {
  const form = document.getElementById("visit-form");
  if (!form) return;

  const nameInput = document.getElementById("contact-name");
  const projectInput = document.getElementById("contact-project");
  const statusEl = document.getElementById("form-status");

  const setError = (id, msg) => {
    const el = document.getElementById(id);
    if (el) el.textContent = msg;
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    let valid = true;

    const nameVal = nameInput.value.trim();
    const projectVal = projectInput.value.trim();

    if (nameVal.length < 2) {
      setError("err-name", "لطفاً نام خود را وارد کنید.");
      valid = false;
    } else {
      setError("err-name", "");
    }

    if (projectVal.length < 3) {
      setError("err-project", "نوع پروژه یا راه ارتباطی را کوتاه بنویسید.");
      valid = false;
    } else {
      setError("err-project", "");
    }

    if (!valid) {
      form.querySelector(".field-error:not(:empty)")?.previousElementSibling?.focus();
      return;
    }

    if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = `درخواست مشاوره برای «${nameVal}» در نسخه دمو ثبت نمایشی شد.`;
    }
    showToast("درخواست نمایشی ثبت شد");
  });
}

/* ==========================================================================
   Boot (supports both file:// double-click and http(s):// GitHub Pages)
   ========================================================================== */
function loadFileImageData() {
  if (window.location.protocol !== "file:" || window.__ARIA_IMG_DATA__) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "assets/media/img-data.js";
    s.onload = () => resolve();
    s.onerror = () => resolve();
    document.head.appendChild(s);
  });
}

async function boot() {
  initSmoothScroll();
  await loadFileImageData();
  initWorld();
  initNavigation();
  initKitchenTabs();
  initPointerTilt();
  initConfigurator();
  initFinder();
  initContactForm();

  if (document.fonts && typeof window.ScrollTrigger !== "undefined") {
    document.fonts.ready.then(() => window.ScrollTrigger.refresh());
  }

  window.__ready = true;
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
