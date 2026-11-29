import { z } from 'zod';
import { kstRange } from '@/lib/time';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, '시각을 확인해 주세요');
const matchForm = z.object({
  opponent: z.string().trim().min(1, '상대 팀 이름을 입력해 주세요').max(40, '상대 팀 이름은 40자까지예요'),
  date: z.iso.date('날짜를 확인해 주세요'),
  start: time,
  end: time,
  venue: z.string().trim().min(1, '구장 이름을 입력해 주세요').max(60, '구장 이름은 60자까지예요'),
  address: z.string().trim().max(200, '주소는 200자까지예요'),
  memo: z.string().trim().max(500, '메모는 500자까지예요'),
});
const settingsForm = z.object({
  weekday: z.coerce.number().int().min(0).max(6),
  start: time,
  end: time,
  capacity: z.coerce.number('정원을 숫자로 입력해 주세요').int().min(1, '정원은 1명 이상이에요').max(100, '정원은 100명까지예요'),
});

type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

function parse<T>(schema: z.ZodType<T>, data: FormData): Parsed<T> {
  const result = schema.safeParse(Object.fromEntries(data));
  if (result.success) return { ok: true, value: result.data };
  return { ok: false, message: result.error.issues[0]?.message ?? '입력한 값을 확인해 주세요' };
}

export function readMatchForm(data: FormData): Parsed<Record<string, string>> {
  const form = parse(matchForm, data);
  if (!form.ok) return form;
  const { startsAt, endsAt } = kstRange(form.value.date, form.value.start, form.value.end);
  return {
    ok: true,
    value: {
      p_opponent: form.value.opponent,
      p_starts: startsAt,
      p_ends: endsAt,
      p_venue: form.value.venue,
      p_address: form.value.address,
      p_memo: form.value.memo,
    },
  };
}

export function readSettingsForm(data: FormData): Parsed<Record<string, string | number>> {
  const form = parse(settingsForm, data);
  if (!form.ok) return form;
  const { weekday, start, end, capacity } = form.value;
  return { ok: true, value: { p_weekday: weekday, p_start: start, p_end: end, p_capacity: capacity } };
}
