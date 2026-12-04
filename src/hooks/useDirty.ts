import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Tracks whether a form has unsaved edits. A page only counts as "changed" after the person actually
 * interacts with it (type, click, toggle), so data that finishes loading later never looks like an edit.
 * Spread `bind` on the wrapper element around the form.
 */
export function useDirty(value: unknown) {
  const json = JSON.stringify(value);
  const jsonRef = useRef(json);
  jsonRef.current = json;
  const [baseline, setBaseline] = useState(json);
  const [touched, setTouched] = useState(false);
  const touchedRef = useRef(false);
  useEffect(() => { if (!touchedRef.current) setBaseline(json); }, [json]);
  const touch = useCallback(() => { if (!touchedRef.current) { touchedRef.current = true; setTouched(true); } }, []);
  /** Call after a successful save, passing the snapshot() taken when the save started. */
  const markSaved = useCallback((snap: string) => {
    setBaseline(snap);
    const stillDirty = snap !== jsonRef.current;
    touchedRef.current = stillDirty; setTouched(stillDirty);
  }, []);
  const snapshot = useCallback(() => jsonRef.current, []);
  return { dirty: touched && json !== baseline, snapshot, markSaved, bind: { onChangeCapture: touch, onInputCapture: touch, onClickCapture: touch } };
}
