'use client';

import { addGuest, removeGuest, setCapacity } from '@/server/actions';
import type { Guest } from '@/server/queries';
import { ActionForm } from '../action-form';
import { Button, Field, Notice, SheetTrigger } from '../ui';
import { useAction } from '../use-action';

export function GuestPanel({ matchId, guests }: { matchId: string; guests: Guest[] }) {
  const { run, pending, error } = useAction();
  return (
    <>
      <Notice>{error}</Notice>
      <ul>
        {guests.map((g) => (
          <li key={g.id} className="flex min-h-12 items-center justify-between gap-2">
            <span className="min-w-0">
              {g.name}
              {g.assignment === 'waiting' ? <span className="text-muted"> (대기)</span> : null}
            </span>
            <Button variant="quiet" size="small" disabled={pending} aria-label={`용병 ${g.name} 빼기`} onClick={() => run(() => removeGuest(g.id))}>
              빼기
            </Button>
          </li>
        ))}
      </ul>
      <SheetTrigger label="용병 추가">
        {(close) => (
          <ActionForm action={addGuest.bind(null, matchId)} submit="추가하기" onSuccess={close}>
            <Field label="용병 이름">{(props) => <input {...props} name="name" maxLength={20} autoComplete="off" enterKeyHint="done" />}</Field>
          </ActionForm>
        )}
      </SheetTrigger>
    </>
  );
}

export function CapacityRow({ matchId, capacity }: { matchId: string; capacity: number }) {
  return (
    <SheetTrigger label="정원" title="이번 경기 정원" value={`${capacity}명`}>
      {(close) => (
        <ActionForm action={setCapacity.bind(null, matchId)} submit="저장하기" onSuccess={close}>
          <Field label="정원 (용병 포함)">
            {(props) => <input {...props} name="capacity" type="number" inputMode="numeric" min={1} max={100} defaultValue={capacity} />}
          </Field>
        </ActionForm>
      )}
    </SheetTrigger>
  );
}
