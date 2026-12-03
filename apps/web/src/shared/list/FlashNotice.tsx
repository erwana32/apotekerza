import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";

import { useFlashNotice } from "./flashState";

export type FlashNoticeProps = {
  /**
   * For a screen that shows its own message (a list whose create and edit are a
   * dialog, so nothing navigates): the message, and the handler that closes it.
   * Without `onDismiss` the notice is the one a form handed over through the
   * router state.
   */
  message?: string;
  onDismiss?: () => void;
};

/**
 * FlashNotice shows, once, the success message of a save, with a button to
 * close it: the one a form handed to its list through the router state
 * (`flash` in `flashState.ts`), or, when the screen passes `onDismiss`, the
 * message the screen keeps itself. Place it above the `ListToolbar`; it renders
 * nothing when there is no message.
 */
export function FlashNotice({ message, onDismiss }: FlashNoticeProps = {}) {
  const routed = useFlashNotice();
  const controlled = onDismiss !== undefined;
  const notice = controlled ? message : routed.notice;
  const dismiss = controlled ? onDismiss : routed.dismiss;
  if (!notice) {
    return null;
  }
  return (
    <Alert
      tone="success"
      className="mb-4 print:hidden"
      action={
        <Button variant="ghost" size="sm" onClick={dismiss}>
          Tutup
        </Button>
      }
    >
      {notice}
    </Alert>
  );
}
