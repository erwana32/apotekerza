import { messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";

/**
 * ListError replaces the table of a list that could not load: the Indonesian
 * message of the failure and "Coba lagi", which loads the same list again.
 */
export function ListError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Alert
      action={
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Coba lagi
        </Button>
      }
    >
      {messageForError(error)}
    </Alert>
  );
}
