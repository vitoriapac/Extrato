export function EmptyAnalyticsState() {
  return (
    <div class="empty-state">
      <p>Cadastre uma disciplina para iniciar a análise.</p>
    </div>
  );
}

export function HtmlFragment({ html }: { html: string }) {
  return <div class="contents" dangerouslySetInnerHTML={{ __html: html }} />;
}
