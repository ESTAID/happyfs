'use client';

import { useState } from 'react';
import { endTime } from '@/lib/time';
import { Field } from './ui';

/** 시작 시각만 받고 2시간 뒤인 종료 시각을 알려 준다. */
export function StartTimeField({ initial }: { initial: string }) {
  const [start, setStart] = useState(initial);
  const end = endTime(start);
  const hint = end ? `${end < start ? '다음 날 ' : ''}${end}에 끝나요 (2시간)` : undefined;
  return (
    <Field label="시작 시각" hint={hint}>
      {(props) => <input {...props} name="start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />}
    </Field>
  );
}
