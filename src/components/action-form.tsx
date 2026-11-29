'use client';

import { useRef, type FormEvent, type ReactNode } from 'react';
import type { ActionResult } from '@/server/result';
import { Button, Notice } from './ui';
import { useAction } from './use-action';

interface Props {
  action: (data: FormData) => Promise<ActionResult>;
  submit: string;
  children: ReactNode;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
  variant?: 'plain' | 'primary';
}

/** form action을 쓰면 실패해도 입력값이 지워지므로 onSubmit으로 보낸다. */
export function ActionForm({ action, submit, children, resetOnSuccess, onSuccess, variant = 'primary' }: Props) {
  const ref = useRef<HTMLFormElement>(null);
  const { run, pending, error } = useAction();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    run(() => action(data), () => {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.();
    });
  }

  return (
    <form ref={ref} onSubmit={onSubmit} noValidate className="space-y-4">
      {children}
      <Notice>{error}</Notice>
      <div className="ui-submit">
        <Button type="submit" variant={variant} size="large" block busy={pending}>
          {pending ? '저장하는 중' : submit}
        </Button>
      </div>
    </form>
  );
}
