'use client';

import { useRef, type FormEvent, type ReactNode } from 'react';
import type { ActionResult } from '@/server/result';
import { ErrorText } from './ui';
import { useAction } from './use-action';

interface Props {
  action: (data: FormData) => Promise<ActionResult>;
  submit: string;
  children: ReactNode;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
  className?: string;
}

/** form action을 쓰면 실패해도 입력값이 지워지므로 onSubmit으로 보낸다. */
export function ActionForm({ action, submit, children, resetOnSuccess, onSuccess, className = 'space-y-4' }: Props) {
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
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? '저장하는 중' : submit}
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
