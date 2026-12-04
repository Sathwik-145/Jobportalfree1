import { useBlocker } from "@tanstack/react-router";
import { useState } from "react";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

/**
 * Asks "save your changes?" when someone tries to leave a page (link, back button, closing the tab) with unsaved edits.
 * `onSave` should resolve to true when saving worked.
 */
export function UnsavedChangesPrompt({ dirty, onSave }: { dirty: boolean; onSave: () => Promise<boolean> | boolean }) {
  const [saving, setSaving] = useState(false);
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => dirty && current.pathname !== next.pathname,
    enableBeforeUnload: () => dirty,
    disabled: !dirty,
    withResolver: true,
  });
  const open = blocker.status === "blocked";
  return (
    <AlertDialog open={open}>
      <AlertDialogContent className="max-w-sm rounded-3xl">
        <AlertDialogHeader>
          <AlertDialogTitle>Save your changes?</AlertDialogTitle>
          <AlertDialogDescription>You changed something on this page and have not saved it yet. If you leave now, those changes are lost.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:flex-col sm:space-x-0">
          <Button disabled={saving} onClick={async () => { setSaving(true); const ok = await onSave(); setSaving(false); if (ok) blocker.proceed?.(); else blocker.reset?.(); }}>{saving ? "Saving…" : "Save and leave"}</Button>
          <Button variant="outline" disabled={saving} onClick={() => blocker.proceed?.()}>Leave without saving</Button>
          <Button variant="ghost" disabled={saving} onClick={() => blocker.reset?.()}>Stay on this page</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
