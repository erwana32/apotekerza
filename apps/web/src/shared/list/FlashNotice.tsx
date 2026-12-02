import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";

import { useFlashNotice } from "./flashState";

/**
 * FlashNotice shows, once, the success message a form handed to its list after
 * saving (`flash` in `flashState.ts`), with a button to close it. Place it
 * above the `ListToolbar`; it renders nothing when there is no message.
 */
export function FlashNotice() {
  const { notice, dismiss } = useFlashNotice();
  if (!notice) {
    return null;
  }
  return (
    <Alert tone="success" className="mb-4 flex items-center justify-between gap-3 print:hidden">
      {notice}
      <Button variant="ghost" size="sm" onClick={dismiss}>
        Tutup
      </Button>
    </Alert>
  );
}
