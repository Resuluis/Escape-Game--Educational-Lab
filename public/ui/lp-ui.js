/* ==========================================================================
   Last Pulse — Arayüz Yardımcı Modülü (window.LastPulseUI)
   Menü panel geçişleri, telsiz yazıcı efekti, yükleme ekranı animasyonu,
   yeniden başlatma onayı ve ısırık geçişi.
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const RADIO_TEXT =
    "> Sabah 05:45. Vadiye sürü indi. KAÇIŞ-35 garajda hazır; zorluk seviyeni seç, ekibi topla ve Tahliye Tepesi'ne ulaş...";

  const LOAD_TIPS = [
    'İlk kez oynuyorsan KOLAY zorluk daha yavaş sürü, düşük hasar ve ekstra malzeme sunar.',
    'Hareketsiz kalınca birkaç saniyede sessizleşirsin; zombiler seni görmezse izini kaybeder.',
    'Şişeyi boş zemine atarsan zombiler sese koşar; doğrudan kafaya isabet sersemletir.',
    'Ateş çemberinin içine zombiler giremez — nefes almak ve aracı onarmak için idealdir.',
    'Ana Üs kulübesinde Dr. Selin ile üssünü güçlendirip yeni araçların kilidini açabilirsin.',
  ];

  const BITE_MS = 2800;
  const SPLASH_EXIT_MS = 540;
  let typeTimer = null;
  let loadRaf = null;
  let loadHideTimer = null;
  let loadResolve = null;
  let biteCloseTimer = null;
  let biteEndTimer = null;
  let splashDismissed = false;
  let initialized = false;

  const UI = {
    isSplashActive() {
      const splash = $('#lp-splash');
      return Boolean(splash && !splash.classList.contains('hidden') && !splashDismissed);
    },

    dismissSplash(onDone) {
      const splash = $('#lp-splash');
      const start = $('#start-overlay');
      if (splashDismissed) {
        if (typeof onDone === 'function') onDone();
        return;
      }
      splashDismissed = true;

      if (start) {
        start.classList.remove('is-behind-splash');
        start.removeAttribute('aria-hidden');
        if (!start.classList.contains('hidden')) {
          UI.setMenuPanel('play');
        }
      }

      if (!splash || splash.classList.contains('hidden')) {
        if (typeof onDone === 'function') onDone();
        return;
      }

      splash.classList.add('is-exiting');
      setTimeout(() => {
        splash.classList.add('hidden');
        splash.classList.remove('is-exiting');
        if (typeof onDone === 'function') onDone();
      }, SPLASH_EXIT_MS);
    },

    setMenuPanel(name) {
      $$('[data-lp-panel]').forEach((b) => b.classList.toggle('is-active', b.dataset.lpPanel === name));
      $$('.lp-panel').forEach((p) => p.classList.toggle('is-active', p.dataset.panel === name));
      if (name === 'play') UI.typeRadio();
    },

    typeRadio(text = RADIO_TEXT) {
      const el = $('#lp-radio');
      if (!el) return;
      clearInterval(typeTimer);
      let i = 0;
      el.textContent = '';
      typeTimer = setInterval(() => {
        i += 2;
        el.textContent = text.slice(0, i) + (i < text.length ? '▌' : '');
        if (i >= text.length) {
          el.textContent = text;
          clearInterval(typeTimer);
        }
      }, 24);
    },

    setLoading(p, label) {
      const v = Math.max(0, Math.min(100, p));
      const root = $('#lp-loading');
      if (!root) return;
      const load = $('.lp-load', root);
      if (load) load.style.setProperty('--p', v);
      const heads = $$('.lp-load__head', root);
      const lit = Math.floor((v / 100) * heads.length + 1e-6);
      heads.forEach((h, i) => h.classList.toggle('is-on', i < lit));
      const pctEl = $('#lp-load-pct', root);
      if (pctEl) pctEl.textContent = '%' + Math.floor(v);
      const bar = $('.lp-load__bar', root);
      if (bar) bar.setAttribute('aria-valuenow', String(Math.floor(v)));
      if (label) {
        const lblEl = $('#lp-load-label', root);
        if (lblEl) lblEl.textContent = label;
      }
    },

    /** Kısa animasyonlu yükleme geçişi (araba + koşan zombiler + zombi kafalı bar) */
    runLoadingTransition({ label = 'VADİ HAZIRLANIYOR', durationMs = 950, onMidpoint = null } = {}) {
      const root = $('#lp-loading');
      if (!root) {
        if (typeof onMidpoint === 'function') onMidpoint();
        return Promise.resolve();
      }
      if (loadRaf) {
        cancelAnimationFrame(loadRaf);
        loadRaf = null;
      }
      if (loadHideTimer) {
        clearTimeout(loadHideTimer);
        loadHideTimer = null;
      }
      if (loadResolve) {
        const prev = loadResolve;
        loadResolve = null;
        prev();
      }

      const tipEl = $('#lp-load-tip', root);
      if (tipEl) {
        tipEl.textContent = LOAD_TIPS[Math.floor(Math.random() * LOAD_TIPS.length)];
      }
      UI.setLoading(0, label);
      root.classList.remove('hidden');

      const start = performance.now();
      let didMid = false;

      return new Promise((resolve) => {
        loadResolve = resolve;
        const tick = (now) => {
          const t = Math.min(1, (now - start) / Math.max(200, durationMs));
          // Smooth ease-out curve
          const eased = 1 - Math.pow(1 - t, 2.2);
          UI.setLoading(eased * 100);
          if (!didMid && t >= 0.48) {
            didMid = true;
            if (typeof onMidpoint === 'function') onMidpoint();
          }
          if (t < 1) {
            loadRaf = requestAnimationFrame(tick);
          } else {
            loadRaf = null;
            loadHideTimer = setTimeout(() => {
              loadHideTimer = null;
              root.classList.add('hidden');
              if (loadResolve === resolve) loadResolve = null;
              resolve();
            }, 140);
          }
        };
        loadRaf = requestAnimationFrame(tick);
      });
    },

    /** Isırık geçişi: çene kapanır, onClosed çalışır, ağız açılır */
    playBite(onClosed) {
      const el = $('#lp-bite');
      if (!el) {
        if (typeof onClosed === 'function') onClosed();
        return Promise.resolve();
      }
      if (biteCloseTimer) {
        clearTimeout(biteCloseTimer);
        biteCloseTimer = null;
      }
      if (biteEndTimer) {
        clearTimeout(biteEndTimer);
        biteEndTimer = null;
      }
      el.classList.remove('is-playing');
      void el.offsetWidth;
      el.classList.add('is-playing');
      if (typeof onClosed === 'function') {
        biteCloseTimer = setTimeout(() => {
          biteCloseTimer = null;
          onClosed();
        }, BITE_MS * 0.48);
      }
      return new Promise((resolve) => {
        biteEndTimer = setTimeout(() => {
          biteEndTimer = null;
          el.classList.remove('is-playing');
          resolve();
        }, BITE_MS);
      });
    },

    /** Duraklatma yeniden başlatma onay kutusunu sıfırla */
    resetPauseConfirm() {
      const restart = $('#btn-pause-restart');
      const confirm = $('#lp-restart-confirm');
      if (confirm) confirm.hidden = true;
      if (restart) {
        restart.hidden = false;
        restart.dataset.confirmed = '';
      }
    },

    init() {
      if (initialized) return;
      initialized = true;
      $$('[data-lp-panel]').forEach((btn) => {
        const go = () => UI.setMenuPanel(btn.dataset.lpPanel);
        btn.addEventListener('mouseenter', go);
        btn.addEventListener('focus', go);
        if (!btn.id || btn.id.startsWith('lp-btn-')) {
          btn.addEventListener('click', go);
        }
      });

      const restart = $('#btn-pause-restart');
      const confirm = $('#lp-restart-confirm');
      if (restart && confirm) {
        restart.addEventListener(
          'click',
          (e) => {
            if (restart.dataset.confirmed === '1') {
              restart.dataset.confirmed = '';
              return;
            }
            e.stopImmediatePropagation();
            restart.hidden = true;
            confirm.hidden = false;
          },
          true
        );
        const btnNo = $('#lp-restart-no');
        const btnYes = $('#lp-restart-yes');
        if (btnNo) {
          btnNo.addEventListener('click', () => {
            confirm.hidden = true;
            restart.hidden = false;
          });
        }
        if (btnYes) {
          btnYes.addEventListener('click', () => {
            confirm.hidden = true;
            restart.hidden = false;
            restart.dataset.confirmed = '1';
            restart.click();
          });
        }
      }

      UI.setLoading(0);
      if (UI.isSplashActive()) {
        const start = $('#start-overlay');
        if (start) {
          start.classList.add('is-behind-splash');
          start.setAttribute('aria-hidden', 'true');
        }
      } else if ($('#start-overlay') && !$('#start-overlay').classList.contains('hidden')) {
        UI.setMenuPanel('play');
      }
    },
  };

  window.LastPulseUI = UI;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', UI.init);
  } else {
    UI.init();
  }
})();
