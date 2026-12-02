import type { JSX, Ref } from 'preact';
import { Icon } from './icon.js';
import { useUniqueId } from './use-unique-id.js';

type BaseFieldProps = {
  label: string;
  hideLabel?: boolean;
  inline?: boolean;
  hint?: string;
  error?: string;
  size?: 'default' | 'compact';
  fullWidth?: boolean;
  className?: string;
};

type BaseTextInputProps = Omit<
  Extract<JSX.IntrinsicElements['input'], { type?: 'text' }>,
  'size' | 'role' | 'type' | 'list'
>;

export type InputFieldProps = BaseTextInputProps &
  BaseFieldProps & {
    type?: string;
    list?: string;
    inputClassName?: string;
    inputRef?: Ref<HTMLInputElement>;
  };

export type TextareaFieldProps = JSX.IntrinsicElements['textarea'] &
  BaseFieldProps & {
    textareaClassName?: string;
  };

function buildDescribedBy(
  hintId: string,
  errorId: string,
  hint?: string,
  error?: string,
  extra?: string
): string | undefined {
  return (
    [hint ? hintId : '', error ? errorId : '', extra || ''].filter(Boolean).join(' ') || undefined
  );
}

/**
 * Campo de entrada de texto/número/data padronizado com rótulo, dica, erro e acessibilidade.
 */
export function InputField({
  label,
  hideLabel = false,
  inline = false,
  hint,
  error,
  size = 'default',
  fullWidth = false,
  id,
  className = '',
  inputClassName = '',
  inputRef,
  'aria-describedby': extraDescribedBy,
  ...rest
}: InputFieldProps) {
  const generatedId = useUniqueId('field');
  const inputId = id || generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = buildDescribedBy(
    hintId,
    errorId,
    hint,
    error,
    typeof extraDescribedBy === 'string' ? extraDescribedBy : undefined
  );

  const rootClass = [
    'ui-select-field',
    inline ? 'ui-select-field--inline' : '',
    fullWidth ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const controlClass = [
    'ui-input-field__control',
    size === 'compact' ? 'ui-select-field__control--compact' : '',
    fullWidth ? 'w-full' : '',
    inputClassName,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div class={rootClass}>
      <label for={inputId} class={hideLabel ? 'sr-only' : 'ui-select-field__label'}>
        {label}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        class={controlClass}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        {...(rest as Record<string, unknown>)}
      />
      {hint && (
        <p id={hintId} class="ui-field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} class="ui-field__error" role="alert">
          <Icon name="alert-circle" size={14} class="shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

/**
 * Campo de texto multilinha padronizado com rótulo, dica, erro e acessibilidade.
 */
export function TextareaField({
  label,
  hideLabel = false,
  inline = false,
  hint,
  error,
  size = 'default',
  fullWidth = false,
  id,
  className = '',
  textareaClassName = '',
  'aria-describedby': extraDescribedBy,
  ...rest
}: TextareaFieldProps) {
  const generatedId = useUniqueId('field');
  const textareaId = id || generatedId;
  const hintId = `${textareaId}-hint`;
  const errorId = `${textareaId}-error`;
  const describedBy = buildDescribedBy(
    hintId,
    errorId,
    hint,
    error,
    typeof extraDescribedBy === 'string' ? extraDescribedBy : undefined
  );

  const rootClass = [
    'ui-select-field',
    inline ? 'ui-select-field--inline' : '',
    fullWidth ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const controlClass = [
    'ui-textarea-field__control',
    size === 'compact' ? 'ui-select-field__control--compact' : '',
    fullWidth ? 'w-full' : '',
    textareaClassName,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div class={rootClass}>
      <label for={textareaId} class={hideLabel ? 'sr-only' : 'ui-select-field__label'}>
        {label}
      </label>
      <textarea
        id={textareaId}
        class={controlClass}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        {...rest}
      />
      {hint && (
        <p id={hintId} class="ui-field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} class="ui-field__error" role="alert">
          <Icon name="alert-circle" size={14} class="shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
