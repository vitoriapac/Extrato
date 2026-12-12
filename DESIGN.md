---
name: Extrato de Estudos — Cada estudo soma
description: O estudo lido como um extrato de conta — musgo, sálvia, papel e linhas finas.
colors:
  brand: "#1E3F35"
  brand-secondary: "#2F5D4E"
  accent: "#2F5D4E"
  attention: "#E9953F"
  secondary: "#E9953F"
  secondary-strong: "#D9701A"
  secondary-text: "#A8480A"
  secondary-bg: "#FBEBDA"
  secondary-hover: "#F2A862"
  on-secondary: "#2A1704"
  brand-on-header: "#A8D3B8"
  paper: "#F4F6F4"
  paper-line: "#D5DDD6"
  white: "#FBFCFA"
  slate-bg: "#E6EDE6"
  ink: "#17302A"
  ink-soft: "#4F6158"
  on-brand: "#F4F6F4"
  green: "#2F6B4F"
  green-bg: "#E2EEE6"
  amber: "#9A4F0E"
  amber-bg: "#F7E9D9"
  red: "#A23B2A"
  red-bg: "#F5E3DE"
  info-bg: "#E3ECE7"
  highlight-bg: "#FBF1E4"
  tab-hover-bg: "#DDE6DE"
  heat-1: "#CFE0D3"
  border-control: "#6F857A"
  subject-1: "#3E7A5E"
  subject-2: "#2F6690"
  subject-3: "#4B4FA3"
  subject-4: "#7350A0"
  subject-5: "#1F7570"
  subject-6: "#6B7330"
  subject-7: "#5A6878"
  subject-8: "#8A4570"
typography:
  page-title:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 600
    letterSpacing: "-0.01em"
  card-title:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.3
  display:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "28px"
    fontWeight: 600
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "clamp(1.75rem, 3vw, 2.25rem)"
    fontWeight: 600
  value:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "24px"
    fontWeight: 600
  title:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "IBM Plex Sans, Segoe UI, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "IBM Plex Sans, Segoe UI, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    letterSpacing: "0.08em"
  action:
    fontFamily: "IBM Plex Sans, Segoe UI, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
  data:
    fontFamily: "IBM Plex Mono, Consolas, Courier New, monospace"
    fontSize: "12px"
    fontWeight: 400
  numeral-sm:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "18px"
    fontWeight: 600
  numeral-md:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "22px"
    fontWeight: 600
  numeral-lg:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "26px"
    fontWeight: 600
  numeral-xl:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "30px"
    fontWeight: 600
  balance-sm:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "32px"
    fontWeight: 600
  balance-md:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "38px"
    fontWeight: 600
  balance-lg:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "48px"
    fontWeight: 600
  balance-xl:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "54px"
    fontWeight: 600
rounded:
  card: "8px"
  control: "6px"
  mark: "2px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-5: "20px"
  space-6: "24px"
  space-8: "32px"
  space-10: "40px"
  space-12: "48px"
  space-14: "56px"
  space-16: "64px"
  inline: "8px"
  stack: "16px"
  card: "16px"
  panel: "24px"
  action: "12px"
  content-action: "24px"
  block: "32px"
  section: "48px"
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.on-brand}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.brand-secondary}"
  button-tonal:
    backgroundColor: "{colors.green-bg}"
    textColor: "{colors.brand}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
  button-tonal-hover:
    backgroundColor: "{colors.heat-1}"
  button-tertiary:
    textColor: "{colors.brand}"
    typography: "{typography.action}"
    padding: "8px 4px"
  button-ghost:
    textColor: "{colors.brand}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
  button-ghost-hover:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.on-brand}"
  button-danger:
    textColor: "{colors.red}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
  button-danger-hover:
    backgroundColor: "{colors.red}"
    textColor: "{colors.white}"
  tab:
    backgroundColor: "{colors.slate-bg}"
    textColor: "{colors.ink-soft}"
    typography: "{typography.action}"
    padding: "8px 16px"
  tab-hover:
    backgroundColor: "{colors.tab-hover-bg}"
  tab-active:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.brand-on-header}"
  card:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "16px"
  kpi-cell:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.brand-on-header}"
    typography: "{typography.value}"
    padding: "16px"
  select:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "4px 32px 4px 12px"
    height: "36px"
  status-badge-success:
    backgroundColor: "{colors.green-bg}"
    textColor: "{colors.green}"
    padding: "4px 8px"
  status-badge-warning:
    backgroundColor: "{colors.amber-bg}"
    textColor: "{colors.amber}"
    padding: "4px 8px"
  status-badge-danger:
    backgroundColor: "{colors.red-bg}"
    textColor: "{colors.red}"
    padding: "4px 8px"
  status-badge-info:
    backgroundColor: "{colors.info-bg}"
    textColor: "{colors.brand-secondary}"
    padding: "4px 8px"
  status-badge-insufficient:
    backgroundColor: "{colors.slate-bg}"
    textColor: "{colors.ink-soft}"
    padding: "4px 8px"
---

# Design System: Extrato de Estudos — Cada estudo soma

<!-- impeccable:design-map -->
Name: Extrato de Estudos — Cada estudo soma
Colors: primary: brand #1E3F35; secondary: accent #2F5D4E; tertiary: green #2F6B4F; neutral: paper #F4F6F4; primary: brand-secondary #2F5D4E; primary: on-brand #F4F6F4; secondary: attention #E9953F (+30 more in the sidecar)
Fonts: Fraunces (page-title, card-title, display, headline, value, title, numeral-sm, numeral-md, numeral-lg, numeral-xl, balance-sm, balance-md, balance-lg, balance-xl); IBM Plex Sans (body, label, action); IBM Plex Mono (data)
Spacing: space-1 4px, space-2 8px, space-3 12px, space-4 16px, space-5 20px, space-6 24px, space-8 32px, space-10 40px, space-12 48px, space-14 56px, space-16 64px, inline 8px, stack 16px, card 16px (+5 more in the frontmatter)
Radius: card 8px, control 6px, mark 2px
North Star: "O Extrato Bancário"
Elevation:
- Fio sálvia: 0 1px 0 var(--accent)
- Barra fixa: 0 4px 12px color-mix(in srgb,var(--shadow-color) 25%,transparent)
- Menu flutuante: 0 10px 24px var(--shadow-color)
- Diálogo: 0 24px 70px var(--shadow-color)
Don't:
- Don't aninhar cards para criar hierarquia; use linha, espaço e tipo.
- Don't pôr sombra em cards em repouso.
- Don't usar `brand-on-header` sobre papel, âmbar como marca ou navegação, nem cor literal fora de `styles/tokens.css`.
- Don't usar verde, âmbar ou vermelho como decoração.
- Don't usar raios acima de 8px, pílulas em contêineres ou gradientes (exceções: a textura de linhas do cabeçalho e a cápsula da barra flutuante do celular, `--radius-capsule` sobre `--surface-floating`, com o botão central saltado para cima); o extrato é discreto e plano.
- Don't usar peso 700 como voz padrão; a hierarquia vai até 600.
- Don't usar âmbar ou vermelho como cor de disciplina, nem animação contínua; movimento só para eventos e respeitando `prefers-reduced-motion`.
- Don't carregar fontes, scripts ou estilos de hosts externos; o app roda local e offline.
- Don't usar emojis Unicode na interface (`\p{Extended_Pictographic}`); use estritamente ícones vetoriais Lucide (`1.5px`) via `src/ui/primitives/icon.tsx`.
Map: styles/tokens.css
Map: fonts/
Map: styles/fonts.css
Map: index.html
Map: .impeccable/config.json
Map: src/ui/primitives/button.tsx
Map: src/ui/primitives/input-field.tsx
Map: src/ui/performance/window-badge.tsx
Full: .impeccable/design-full.md (read a section when you need its detail)
