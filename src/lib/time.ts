const KST_OFFSET = '+09:00';
const DAY = 24 * 60 * 60 * 1000;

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

/** 종료가 시작보다 빠르거나 같으면 다음 날로 본다. */
export function kstRange(date: string, start: string, end: string): { startsAt: string; endsAt: string } {
  const from = new Date(`${date}T${start}:00${KST_OFFSET}`).getTime();
  let to = new Date(`${date}T${end}:00${KST_OFFSET}`).getTime();
  if (to <= from) to += DAY;
  return { startsAt: new Date(from).toISOString(), endsAt: new Date(to).toISOString() };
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
