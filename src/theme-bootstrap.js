(function () {
  try {
    var saved = localStorage.getItem('bb-premium-theme');
    var theme =
      saved === 'dark' || saved === 'light'
        ? saved
        : window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    // Density is a per-browser UI preference, applied before first paint like the theme.
    if (localStorage.getItem('studytrack.density') === 'compact')
      document.documentElement.setAttribute('data-density', 'compact');
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
  // Primeira visita: o cartão de boas-vindas que já vem no HTML aparece sem esperar o JS (LCP).
  // Com dados salvos, demonstração ou outra aba no endereço, ele some antes da primeira pintura.
  try {
    var returning = !!location.search || !/^(#dashboard)?$/.test(location.hash);
    for (var i = 0; !returning && i < localStorage.length; i++)
      if (/^bb-premium-(study-|mode)/.test(localStorage.key(i) || '')) returning = true;
    if (returning) document.documentElement.setAttribute('data-returning', '');
  } catch (e) {
    document.documentElement.setAttribute('data-returning', '');
  }
})();
