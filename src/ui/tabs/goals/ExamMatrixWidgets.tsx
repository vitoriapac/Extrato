export function HtmlFragment({ html }: { html: string }) {
  return <div class="contents" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function ExamIntelligenceOverview({
  mappedTopics,
  eligibleTopics,
  topicUniverseHtml,
}: {
  mappedTopics: number;
  eligibleTopics: number;
  topicUniverseHtml: string;
}) {
  return (
    <>
      <strong>
        {mappedTopics}
        {eligibleTopics ? ` de ${eligibleTopics}` : ''} tópicos do edital mapeados ao histórico da
        banca
      </strong>
      <HtmlFragment html={topicUniverseHtml} />
    </>
  );
}
