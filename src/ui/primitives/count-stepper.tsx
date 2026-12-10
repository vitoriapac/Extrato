// Contagem no polegar: −/+ ao lado do número, sem abrir o teclado.
export function CountStepper({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const step = (delta: number) =>
    onChange(String(Math.max(0, (Number.parseInt(value, 10) || 0) + delta)));
  return (
    <div class="count-stepper" role="group" aria-label={label}>
      <button
        type="button"
        class="btn ghost"
        aria-label={`Menos 1 em ${label}`}
        onClick={() => step(-1)}
      >
        −
      </button>
      <button
        type="button"
        class="btn ghost"
        aria-label={`Mais 1 em ${label}`}
        onClick={() => step(1)}
      >
        +
      </button>
    </div>
  );
}
