'use client';

import { useState } from 'react';
import type { PublicMatch } from '@/lib/match';
import { toKstFields } from '@/lib/time';
import { saveMatchInfo } from '@/server/actions';
import { ActionForm } from '../action-form';
import { Field, SheetTrigger } from '../ui';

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

  function onVenue(name: string) {
    const known = venues.filter((v) => v.name === name);
    if (known.length === 1) setAddress(known[0]!.address);
  }

  return (
    <ActionForm
      action={saveMatchInfo.bind(null, match.id)}
      submit={match.status === 'voting' ? '매칭 확정하고 투표 닫기' : '매칭 정보 저장'}
      onSuccess={onSaved}
    >
      <Field label="상대 팀">
        {(props) => <input {...props} name="opponent" list="opponents" maxLength={40} defaultValue={match.opponentName ?? ''} autoComplete="off" enterKeyHint="next" />}
      </Field>
      <datalist id="opponents">{opponents.map((o) => <option key={o} value={o} />)}</datalist>
      <Field label="날짜">{(props) => <input {...props} name="date" type="date" defaultValue={start.date} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="시작">{(props) => <input {...props} name="start" type="time" defaultValue={start.time} />}</Field>
        <Field label="종료">{(props) => <input {...props} name="end" type="time" defaultValue={end.time} />}</Field>
      </div>
      <Field label="구장">
        {(props) => (
          <input {...props} name="venue" list="venues" maxLength={60} defaultValue={match.venueName ?? ''} autoComplete="off" enterKeyHint="next" onChange={(e) => onVenue(e.target.value)} />
        )}
      </Field>
      <datalist id="venues">{[...new Set(venues.map((v) => v.name))].map((v) => <option key={v} value={v} />)}</datalist>
      <Field label="주소">
        {(props) => <input {...props} name="address" maxLength={200} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" enterKeyHint="next" />}
      </Field>
      <Field label="메모 (선택)" hint="로그인하지 않은 사람에게도 보여요">
        {(props) => <textarea {...props} name="memo" rows={2} maxLength={500} defaultValue={match.memo} />}
      </Field>
    </ActionForm>
  );
}

export function MatchConfirm(props: Omit<Props, 'onSaved'>) {
  return (
    <SheetTrigger label="매칭 확정하기" title="매칭 정보 입력" trigger="cta">
      {(close) => <MatchForm {...props} onSaved={close} />}
    </SheetTrigger>
  );
}

/** 이미 확정한 매칭 정보를 고칠 때 쓴다. */
export function MatchEdit(props: Omit<Props, 'onSaved'>) {
  return <SheetTrigger label="매칭 정보 수정">{(close) => <MatchForm {...props} onSaved={close} />}</SheetTrigger>;
}
