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
  className?: string;
  /** 한 화면에서 가장 중요한 form만 primary로 둔다. */
  variant?: 'plain' | 'primary';
}

/** form action을 쓰면 실패해도 입력값이 지워지므로 onSubmit으로 보낸다. */
export function ActionForm({ action, submit, children, resetOnSuccess, onSuccess, className = 'space-y-4', variant = 'primary' }: Props) {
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
    <form ref={ref} onSubmit={onSubmit} noValidate>
      <div className={className}>
        {children}
        <Button type="submit" variant={variant} busy={pending}>
          {pending ? '저장하는 중' : submit}
        </Button>
      </div>
      <Notice>{error}</Notice>
    </form>
  );
}
