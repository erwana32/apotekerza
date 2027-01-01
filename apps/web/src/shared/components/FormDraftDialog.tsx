import { formatDateTime } from "@/shared/format";
import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";

/** Asks what to do with a draft found when a new form opens (`useFormDraft`). */
export function FormDraftDialog({
  savedAt,
  onResume,
  onDiscard,
}: {
  /** When the draft was kept, or undefined without one. */
  savedAt: string | undefined;
  onResume: () => void;
  onDiscard: () => void;
}) {
  return (
    // Closing keeps the draft: nothing is lost by pressing Escape.
    <Dialog open={savedAt !== undefined} title="Lanjutkan isian sebelumnya?" onClose={onResume}>
      {savedAt && (
        <p className="text-sm text-ink">Ada isian yang belum disimpan, terakhir diubah {formatDateTime(savedAt)}.</p>
      )}
      {/* "Lanjutkan" comes first so the dialog focuses it: Enter must not throw the draft away. */}
      <div className="mt-5 flex flex-row-reverse gap-3">
        <Button onClick={onResume}>Lanjutkan</Button>
        <Button variant="secondary" onClick={onDiscard}>
          Buang
        </Button>
      </div>
    </Dialog>
  );
}
