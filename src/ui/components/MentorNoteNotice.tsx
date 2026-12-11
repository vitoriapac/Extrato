import { useState } from 'preact/hooks';
import { Button } from '../primitives/button.js';
import { Dialog } from '../primitives/dialog.js';
import { Icon } from '../primitives/icon.js';

export interface MentorNote {
  linkId: string;
  label: string;
  note: string;
  noteAt: string;
}

/** Recado mais novo do mentor que o aluno ainda não leu (o "lido" guarda a data do recado). */
export function latestUnseenMentorNote(
  links: ReadonlyArray<{
    id: string;
    label: string;
    mentorNote?: string | null;
    mentorNoteAt?: string | null;
  }>,
  seenAt: string | null
): MentorNote | null {
  const latest = links
    .filter(link => link.mentorNote && link.mentorNoteAt)
    .sort((a, b) => Date.parse(b.mentorNoteAt!) - Date.parse(a.mentorNoteAt!))[0];
  if (!latest) return null;
  if (seenAt && Date.parse(seenAt) >= Date.parse(latest.mentorNoteAt!)) return null;
  return {
    linkId: latest.id,
    label: latest.label,
    note: latest.mentorNote!,
    noteAt: latest.mentorNoteAt!,
  };
}

function formatDateBr(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
}

/** Chip no topo do app; abre o recado e, ao fechar com "Entendi", some até o próximo recado. */
export function MentorNoteNotice({ note, onSeen }: { note: MentorNote; onSeen: () => void }) {
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
    onSeen();
  };
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        class="inline-flex items-center gap-1.5 rounded border border-highlight-strong/50 bg-highlight-bg px-2.5 py-1 text-xs font-medium text-highlight-text cursor-pointer focus-visible:outline-2 focus-visible:outline-highlight-strong"
      >
        <Icon name="user" size={13} />
        <span>Recado do mentor</span>
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        variant="saas"
        title="Recado do mentor"
        description={`${note.label} · ${formatDateBr(note.noteAt)}`}
        footer={
          <Button variant="primary" size="small" onClick={close} className="rounded">
            Entendi
          </Button>
        }
      >
        <p class="m-0 whitespace-pre-line text-sm leading-relaxed text-content-primary">
          {note.note}
        </p>
      </Dialog>
    </>
  );
}
