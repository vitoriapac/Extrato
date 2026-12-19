/**
 * Nome curto de um tópico de edital: o trecho antes do 1º ":" ou ";" ("Seguridade Social: Origem…"
 * vira "Seguridade Social"), com no máximo `max` caracteres. Para textos corridos (orientação, rodapé);
 * títulos mostram o nome inteiro.
 */
export function shortTopicName(name: unknown, max = 70): string {
  const text = String(name ?? '').trim();
  const head = text.split(/[:;]/)[0].trim();
  const base = head.length >= 12 ? head : text;
  return base.length > max ? `${base.slice(0, max - 1).trimEnd()}…` : base;
}
