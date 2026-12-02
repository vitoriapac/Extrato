export function PerformancePageShell() {
  return (
    <div class="performance-page">
      <header class="page-header">
        <div class="page-header__text">
          <h2>Desempenho</h2>
        </div>
      </header>
      <div id="performanceNavMount" />
      <div id="performanceChromeArea" class="contents" />
      <div id="performanceSectionContent" role="tabpanel" />
    </div>
  );
}
