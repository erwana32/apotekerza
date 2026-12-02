import { isApiError } from "@/shared/apiClient";
import { messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";

import { PageHeader } from "./PageHeader";

export type PageErrorProps = {
  /** The record or screen that could not be opened, for example "Produk". */
  title: string;
  back?: { to: string; label: string };
  /** The failure of the request; its code picks the Indonesian message. */
  error?: unknown;
  /** A message to show instead of one from `error`, for example "not found". */
  message?: string;
  /** Loads again. Not offered when the record does not exist (HTTP 404). */
  onRetry?: () => void;
};

/**
 * PageError replaces a detail, edit, or create screen that could not load its
 * data. It keeps the page header (and so the tab title and the way back) and
 * says what happened and what to do, with "Coba lagi" when trying again can
 * help. A bare alert in an empty page left the user nowhere to go.
 */
export function PageError({ title, back, error, message, onRetry }: PageErrorProps) {
  const notFound = isApiError(error) && error.status === 404;
  const canRetry = Boolean(onRetry) && !notFound && !message;
  return (
    <div className="space-y-6">
      <PageHeader title={title} back={back} className="mb-0" />
      <Alert
        action={
          canRetry && (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Coba lagi
            </Button>
          )
        }
      >
        {message ?? messageForError(error)}
      </Alert>
    </div>
  );
}
