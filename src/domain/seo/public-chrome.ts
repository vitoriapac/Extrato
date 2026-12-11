/**
 * Cabeçalho e rodapé compartilhados das páginas públicas (/guias, /ferramentas e /editais),
 * alinhados visualmente à landing page e protegidos para impressão (.no-print).
 */

export function renderPublicHeader(active: 'guias' | 'ferramentas' | 'editais'): string {
  const navItem = (href: string, label: string, isActive: boolean, extraClass = '') => {
    const classes = ['pub-nav-link', isActive ? 'is-active' : '', extraClass]
      .filter(Boolean)
      .join(' ');
    return `<a href="${href}" class="${classes}"${isActive ? ' aria-current="page"' : ''}>${label}</a>`;
  };

  return `  <header class="pub-header no-print">
    <nav class="pub-nav" aria-label="Navegação principal">
      <a href="/" class="pub-brand">
        <img src="/icons/app-icon.svg" alt="" width="28" height="28">
        <span>Extrato de Estudos</span>
      </a>
      <div class="pub-nav-links">
        ${navItem('/ferramentas', 'Ferramentas', active === 'ferramentas')}
        ${navItem('/guias', 'Guias', active === 'guias')}
        ${navItem('/editais', 'Editais', active === 'editais', active === 'editais' ? '' : 'pub-nav-hide-sm')}
        ${navItem('/ajuda', 'Ajuda', false, 'pub-nav-hide-sm')}
      </div>
      <a href="/app" class="pub-nav-cta">Abrir app</a>
    </nav>
  </header>`;
}

export function renderPublicFooter(): string {
  return `    <footer class="pub-footer no-print">
      <div class="pub-footer-brand">
        <a href="/" class="pub-brand">
          <img src="/icons/app-icon.svg" alt="" width="24" height="24">
          <span>Extrato de Estudos</span>
        </a>
        <p class="note">Cada estudo soma. Planejamento, questões e revisão SM-2 direto no navegador.</p>
      </div>
      <nav class="pub-footer-links" aria-label="Links do rodapé">
        <a href="/">Página inicial</a>
        <a href="/ferramentas">Ferramentas</a>
        <a href="/guias">Guias</a>
        <a href="/editais">Editais</a>
        <a href="/ajuda">Ajuda</a>
        <a href="/privacidade">Privacidade</a>
        <a href="/termos">Termos</a>
        <a href="/app">Abrir aplicativo</a>
      </nav>
    </footer>`;
}
