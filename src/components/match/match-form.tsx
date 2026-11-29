'use client';

import { useState } from 'react';
import type { PublicMatch } from '@/lib/match';
import { toKstFields } from '@/lib/time';
import { saveMatchInfo } from '@/server/actions';
import { ActionForm } from '../action-form';
import { Field } from '../ui';

interface Props {
  match: PublicMatch;
  opponents: string[];
  venues: { name: string; address: string }[];
  onSaved?: () => void;
}

export function MatchForm({ match, opponents, venues, onSaved }: Props) {
  const [address, setAddress] = useState(match.venueAddress ?? '');
  const start = toKstFields(match.startsAt);
  const end = toKstFields(match.endsAt);
  const voting = match.status === 'voting';

  function onVenue(name: string) {
    const known = venues.filter((v) => v.name === name);
    if (known.length === 1) setAddress(known[0]!.address);
  }

  return (
    <ActionForm
      action={saveMatchInfo.bind(null, match.id)}
      submit={voting ? '매칭 확정하고 투표 닫기' : '매칭 정보 저장'}
      onSuccess={onSaved}
    >
      <Field label="상대 팀">
        <input name="opponent" className="input" list="opponents" maxLength={40} defaultValue={match.opponentName ?? ''} autoComplete="off" />
      </Field>
      <datalist id="opponents">{opponents.map((o) => <option key={o} value={o} />)}</datalist>
      <Field label="날짜">
        <input name="date" type="date" className="input" defaultValue={start.date} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="시작">
          <input name="start" type="time" className="input" defaultValue={start.time} />
        </Field>
        <Field label="종료">
          <input name="end" type="time" className="input" defaultValue={end.time} />
        </Field>
      </div>
      <Field label="구장">
        <input name="venue" className="input" list="venues" maxLength={60} defaultValue={match.venueName ?? ''} autoComplete="off" onChange={(e) => onVenue(e.target.value)} />
      </Field>
      <datalist id="venues">{[...new Set(venues.map((v) => v.name))].map((v) => <option key={v} value={v} />)}</datalist>
      <Field label="주소">
        <input name="address" className="input" maxLength={200} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" />
      </Field>
      <Field label="메모 (선택)" hint="로그인하지 않은 사람에게도 보여요">
        <textarea name="memo" className="input" rows={2} maxLength={500} defaultValue={match.memo} />
      </Field>
    </ActionForm>
  );
}

/** 이미 확정한 매칭 정보를 고칠 때 쓴다. */
export function MatchEdit(props: Omit<Props, 'onSaved'>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn w-full" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? '수정 닫기' : '매칭 정보 수정'}
      </button>
      {open ? (
        <div className="mt-4">
          <MatchForm {...props} onSaved={() => setOpen(false)} />
        </div>
      ) : null}
    </>
  );
}
