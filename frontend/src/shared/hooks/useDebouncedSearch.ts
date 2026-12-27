import { useCallback, useEffect, useRef, useState } from "react";

export const SEARCH_DEBOUNCE_MS = 300;

/**
 * Text of a search box whose confirmed value lives elsewhere (the URL). The draft follows the
 * keyboard at once; `commit` runs when typing pauses, or immediately on submit.
 *
 * The draft is overwritten only when the confirmed value changes from outside (Back button, a
 * link). Echoes of our own commits are skipped, otherwise a commit of "machine" would delete the
 * space the user has just typed after it.
 */
export function useDebouncedSearch(
  confirmed: string,
  commit: (query: string) => void,
  delay = SEARCH_DEBOUNCE_MS,
) {
  const [draft, setDraft] = useState(confirmed);
  const lastCommitted = useRef(confirmed);
  const commitRef = useRef(commit);

  useEffect(() => {
    commitRef.current = commit;
  }, [commit]);

  const commitNow = useCallback((text: string) => {
    const query = text.trim();
    if (query === lastCommitted.current) return;
    lastCommitted.current = query;
    commitRef.current(query);
  }, []);

  useEffect(() => {
    if (confirmed === lastCommitted.current) return;
    lastCommitted.current = confirmed;
    setDraft(confirmed);
  }, [confirmed]);

  useEffect(() => {
    const timer = setTimeout(() => commitNow(draft), delay);
    return () => clearTimeout(timer);
  }, [draft, delay, commitNow]);

  const submit = useCallback(() => commitNow(draft), [commitNow, draft]);

  return { draft, setDraft, submit };
}
