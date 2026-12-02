import { Icon } from '../../primitives/icon.js';

export function SessionHistoryFilterToggleContent({
  label,
  open,
}: {
  label: string;
  open: boolean;
}) {
  return (
    <>
      <Icon name="filter" size={14} class="icon-inline" />
      {label}
      <Icon
        name={open ? 'chevron-up' : 'chevron-down'}
        size={14}
        class="icon-inline icon-inline--end"
      />
    </>
  );
}
