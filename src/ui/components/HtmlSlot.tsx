/**
 * Wrapper transparente (`display: contents`) para montar HTML legado via `mountPreact`
 * sem alterar o layout CSS do container pai.
 */
export function HtmlSlot({ html }: { html: string }) {
  return <div class="contents" dangerouslySetInnerHTML={{ __html: html }} />;
}
