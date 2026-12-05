// Status ao vivo da página /ajuda: o próprio site e o endpoint de saúde da nuvem (Supabase Auth).
(function () {
  const CLOUD_HEALTH_URL = 'https://fdpjoixkwnewwmnmjcdg.supabase.co/auth/v1/health';
  // Chave publicável (a mesma de saas-public-config.ts): pública por definição.
  const CLOUD_ANON_KEY = 'sb_publishable_YZbbTaxM_z89NCILr28xlg_vEDDvR-5';

  /** @param {string} name @param {boolean} ok */
  function show(name, ok) {
    /** @type {HTMLElement | null} */
    const el = document.querySelector('[data-status="' + name + '"]');
    if (!el) return;
    el.dataset.state = ok ? 'ok' : 'down';
    el.textContent = ok ? 'Funcionando' : 'Fora do ar';
  }

  /** @param {string} url @param {RequestInit} [init] */
  function check(url, init) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    return fetch(url, Object.assign({ cache: 'no-store', signal: controller.signal }, init))
      .then(response => response.ok)
      .catch(() => false)
      .finally(() => clearTimeout(timer));
  }

  check('/manifest.webmanifest').then(ok => show('app', ok));
  check(CLOUD_HEALTH_URL, { headers: { apikey: CLOUD_ANON_KEY } }).then(ok => show('cloud', ok));
})();
