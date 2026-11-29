'use client';

import { useState } from 'react';
import type { ActionResult } from '@/server/result';
import { Button, Notice } from './ui';
import { useAction } from './use-action';

interface Props {
  label: string;
  question: string;
  action: () => Promise<ActionResult>;
  tone?: 'primary' | 'plain' | 'danger';
}

export function ConfirmButton({ label, question, action, tone = 'plain' }: Props) {
  const [open, setOpen] = useState(false);
  const { run, pending, error } = useAction();

  if (!open) {
    return (
      <Button variant={tone} block onClick={() => setOpen(true)}>
        {label}
      </Button>
    );
  }
  return (
    <div role="group" aria-label={question} className="border-2 border-black bg-surface p-3">
      <p className="mb-3 font-semibold">{question}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button disabled={pending} onClick={() => setOpen(false)}>
          아니요
        </Button>
        <Button
          autoFocus
          variant={tone === 'danger' ? 'danger' : 'primary'}
          busy={pending}
          onClick={() => run(action, () => setOpen(false))}
        >
          네, {label}
        </Button>
      </div>
      <Notice>{error}</Notice>
    </div>
  );
}
