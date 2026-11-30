import { useLayoutEffect, useRef, useState } from 'react';

export function useGeminiProposal(value: string, savedValue: string, apply: (text: string) => void) {
  const current = useRef(value);
  const [proposal, setProposal] = useState<string | null>(null);
  useLayoutEffect(() => { current.current = value; }, [value]);

  return {
    proposal,
    receive(text: string) {
      if (value !== savedValue || current.current !== value) {
        setProposal(text);
        return false;
      }
      setProposal(null);
      apply(text);
      return true;
    },
    accept() {
      if (proposal !== null) apply(proposal);
      setProposal(null);
    },
    dismiss() {
      setProposal(null);
    },
  };
}
