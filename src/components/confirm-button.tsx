'use client';

import { useState } from 'react';
import type { ActionResult } from '@/server/result';
import { Button, Notice, Sheet } from './ui';
import { useAction } from './use-action';

interface Props {
  label: string;
  question: string;
  action: () => Promise<ActionResult>;
  tone?: 'primary' | 'plain' | 'danger';
  /** row: 카드 안의 줄, cta: 화면 아래에 고정한 큰 버튼 */
  trigger?: 'button' | 'small' | 'row' | 'cta';
}

export function ConfirmButton({ label, question, action, tone = 'plain', trigger = 'button' }: Props) {
  const [open, setOpen] = useState(false);
  const { run, pending, error } = useAction();
  const show = () => setOpen(true);

  return (
    <>
      {trigger === 'row' ? (
        <button type="button" className={`ui-row ${tone === 'danger' ? 'text-danger' : ''}`} onClick={show}>
          {label}
        </button>
      ) : (
        <Button variant={tone} size={trigger === 'cta' ? 'large' : trigger === 'small' ? 'small' : 'normal'} block={trigger !== 'small'} onClick={show}>
          {label}
        </Button>
      )}
      <Sheet title={label} open={open} onClose={() => setOpen(false)}>
        <p className="mb-5 text-lg">{question}</p>
        <Notice>{error}</Notice>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button size="large" disabled={pending} onClick={() => setOpen(false)}>
            아니요
          </Button>
          <Button size="large" variant={tone === 'danger' ? 'danger' : 'primary'} busy={pending} onClick={() => run(action, () => setOpen(false))}>
            네, {label}
          </Button>
        </div>
      </Sheet>
    </>
  );
}
