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

/** Asia/Seoul 기준 이번 주 월요일(YYYY-MM-DD). */
export function thisMonday(now = Date.now()): string {
  const kst = new Date(now + 9 * 60 * 60 * 1000);
  kst.setUTCDate(kst.getUTCDate() - ((kst.getUTCDay() + 6) % 7));
  return kst.toISOString().slice(0, 10);
}

const DAY_NAMES = ['월', '화', '수', '목'];

/** 투표하는 그 주 월~목. day는 1(월)부터 4(목)까지다. */
export function voteDays(weekStart: string): { day: number; date: string; label: string }[] {
  return DAY_NAMES.map((name, i) => {
    const d = new Date(`${weekStart}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return { day: i + 1, date: d.toISOString().slice(0, 10), label: `${name} ${d.getUTCMonth() + 1}/${d.getUTCDate()}` };
  });
}

/** 투표 중이거나 일시가 없으면 그 주 월~목을, 아니면 경기 일시를 보여 준다. */
export function matchWhen(m: { status: string; weekStart: string; startsAt: string | null; endsAt: string | null }): string {
  if (m.status !== 'voting' && m.startsAt && m.endsAt) return formatKst(m.startsAt, m.endsAt);
  const [mon, , , thu] = voteDays(m.weekStart);
  const short = (label: string) => `${label.split(' ')[1]}(${label.split(' ')[0]})`;
  return `${short(mon!.label)}~${short(thu!.label)}`;
}
