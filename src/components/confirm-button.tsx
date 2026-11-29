'use client';

import { useState } from 'react';
import type { ActionResult } from '@/server/result';
import { ErrorText } from './ui';
import { useAction } from './use-action';

interface Props {
  label: string;
  question: string;
  action: () => Promise<ActionResult>;
  tone?: 'primary' | 'plain' | 'danger';
}

const TONE = { primary: 'btn btn-primary', plain: 'btn', danger: 'btn btn-danger' };

export function ConfirmButton({ label, question, action, tone = 'plain' }: Props) {
  const [open, setOpen] = useState(false);
  const { run, pending, error } = useAction();

  if (!open) {
    return (
      <button type="button" className={`${TONE[tone]} w-full`} onClick={() => setOpen(true)}>
        {label}
      </button>
    );
  }
  return (
    <div role="group" aria-label={question} className="border border-line bg-surface p-3">
      <p className="mb-3 font-semibold">{question}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn" disabled={pending} onClick={() => setOpen(false)}>
          아니요
        </button>
        <button
          type="button"
          autoFocus
          className={tone === 'danger' ? TONE.danger : TONE.primary}
          disabled={pending}
          onClick={() => run(action, () => setOpen(false))}
        >
          네, {label}
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
