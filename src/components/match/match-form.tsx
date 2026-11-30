'use client';

import { useState } from 'react';
import type { PublicMatch } from '@/lib/match';
import { toKstFields, voteDays } from '@/lib/time';
import { saveMatchInfo } from '@/server/actions';
import type { Venue } from '@/server/queries';
import { ActionForm } from '../action-form';
import { StartTimeField } from '../start-time-field';
import { Field, SheetTrigger } from '../ui';
import { PlacePicker } from './place-picker';

interface Props {
  match: PublicMatch;
  opponents: string[];
  venues: Venue[];
  /** 일시가 정해지지 않았을 때 쓸 시작 시각. 설정값이다. */
  defaultStart: string;
  onSaved?: () => void;
}

export function MatchForm({ match, opponents, venues, defaultStart, onSaved }: Props) {
  const [venue, setVenue] = useState(match.venueName ?? '');
  const [address, setAddress] = useState(match.venueAddress ?? '');
  const [placeId, setPlaceId] = useState(match.venuePlaceId ?? '');
  const start = match.startsAt ? toKstFields(match.startsAt) : { date: '', time: defaultStart };

  function onVenue(name: string) {
    setVenue(name);
    const known = venues.filter((v) => v.name === name);
    if (known.length !== 1) return;
    setAddress(known[0]!.address);
    setPlaceId(known[0]!.placeId ?? '');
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
      <Field label="요일" hint={match.status === 'voting' ? undefined : '요일을 바꾸려면 확정을 취소해 주세요'}>
        {(props) => (
          <select {...props} name="date" defaultValue={start.date} disabled={match.status !== 'voting'}>
            <option value="" disabled>요일을 골라 주세요</option>
            {voteDays(match.weekStart).map((d) => <option key={d.date} value={d.date}>{d.label}</option>)}
          </select>
        )}
      </Field>
      {match.status === 'voting' ? null : <input type="hidden" name="date" value={start.date} />}
      <StartTimeField initial={start.time} />
      <Field label="구장">
        {(props) => (
          <input {...props} name="venue" list="venues" maxLength={60} value={venue} autoComplete="off" enterKeyHint="next" onChange={(e) => onVenue(e.target.value)} />
        )}
      </Field>
      <datalist id="venues">{[...new Set(venues.map((v) => v.name))].map((v) => <option key={v} value={v} />)}</datalist>
      <Field label="주소">
        {(props) => <input {...props} name="address" maxLength={200} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" enterKeyHint="next" />}
      </Field>
      <PlacePicker placeId={placeId} venue={venue} onPick={setPlaceId} />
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
