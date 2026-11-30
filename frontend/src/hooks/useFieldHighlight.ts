import { useEffect, useRef, useState } from 'react';

export function useFieldHighlight<Field extends HTMLElement>(recordId: string | undefined) {
  const ref = useRef<Field>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const field = ref.current;
    if (!revision || !field || typeof field.animate !== 'function') return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animation = field.animate(
      [{ borderColor: 'rgb(var(--palette-ready))' }, { borderColor: 'rgb(var(--palette-editor-border))' }],
      { duration: reduced ? 120 : 260, easing: 'ease-out' },
    );
    return () => animation.cancel();
  }, [revision]);

  useEffect(() => setRevision(0), [recordId]);

  return { ref, highlight: () => setRevision((current) => current + 1) };
}
