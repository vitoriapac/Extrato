import { Icon } from '../primitives/icon.js';

export function HelpFeedbackThanks({ isHelpful }: { isHelpful: boolean }) {
  return (
    <span class="help-feedback-thanks inline-flex items-center gap-1">
      <Icon name="check" size={14} /> Obrigado!{' '}
      {isHelpful ? 'Ficamos felizes que ajudou.' : 'Vamos aprimorar esta explicação.'}
    </span>
  );
}
