const KST_OFFSET = '+09:00';

const formatter = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

function parts(iso: string) {
  return Object.fromEntries(formatter.formatToParts(new Date(iso)).map((p) => [p.type, p.value])) as Record<string, string>;
}

export function kstInstant(date: string, time: string): string {
  return new Date(`${date}T${time}:00${KST_OFFSET}`).toISOString();
}

/** 경기는 항상 2시간이다. 화면에 미리 보여 줄 때 쓰고 저장할 값은 DB가 계산한다. */
export function endTime(start: string): string | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(start);
  if (!match) return null;
  return `${String((Number(match[1]) + 2) % 24).padStart(2, '0')}:${match[2]}`;
}

export function toKstFields(iso: string): { date: string; time: string } {
  const p = parts(iso);
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export function formatKst(startsAt: string, endsAt: string): string {
  const p = parts(startsAt);
  return `${Number(p.month)}/${Number(p.day)}(${p.weekday}) ${p.hour}:${p.minute}–${toKstFields(endsAt).time}`;
}

export function formatStamp(iso: string): string {
  const p = parts(iso);
  return `${Number(p.month)}/${Number(p.day)} ${p.hour}:${p.minute}`;
}
