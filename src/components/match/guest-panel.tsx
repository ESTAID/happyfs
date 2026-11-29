'use client';

import { addGuest, removeGuest, setCapacity } from '@/server/actions';
import type { Guest } from '@/server/queries';
import { ActionForm } from '../action-form';
import { ErrorText, Field } from '../ui';
import { useAction } from '../use-action';

export function GuestPanel({ matchId, guests }: { matchId: string; guests: Guest[] }) {
  const { run, pending, error } = useAction();
  return (
    <>
      <ul className="mb-3">
        {guests.map((g) => (
          <li key={g.id} className="flex items-center justify-between gap-2">
            <span className="min-w-0 break-words">
              {g.name}
              {g.assignment === 'waiting' ? <span className="text-muted"> (대기)</span> : null}
            </span>
            <button
              type="button"
              className="btn btn-quiet"
              disabled={pending}
              aria-label={`용병 ${g.name} 빼기`}
              onClick={() => run(() => removeGuest(g.id))}
            >
              빼기
            </button>
          </li>
        ))}
      </ul>
      <ErrorText>{error}</ErrorText>
      <ActionForm action={addGuest.bind(null, matchId)} submit="용병 추가" resetOnSuccess className="flex items-end gap-2">
        <div className="grow">
          <Field label="용병 이름">
            <input name="name" className="input" maxLength={20} autoComplete="off" />
          </Field>
        </div>
      </ActionForm>
    </>
  );
}

export function CapacityForm({ matchId, capacity }: { matchId: string; capacity: number }) {
  return (
    <ActionForm action={setCapacity.bind(null, matchId)} submit="정원 변경" className="mt-4 flex items-end gap-2">
      <div className="grow">
        <Field label="이번 경기 정원">
          <input name="capacity" type="number" inputMode="numeric" min={1} max={100} defaultValue={capacity} className="input" />
        </Field>
      </div>
    </ActionForm>
  );
}
