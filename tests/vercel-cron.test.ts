import { readFileSync } from 'node:fs';

// Vercel 무료(Hobby) 플랜은 하루에 한 번보다 자주 도는 cron이 있으면 배포 자체를 거절한다.
test('Vercel cron은 모두 하루 한 번만 돈다', () => {
  const { crons } = JSON.parse(readFileSync('vercel.json', 'utf8')) as { crons: { schedule: string }[] };
  for (const { schedule } of crons) {
    const [minute, hour] = schedule.split(' ');
    expect(minute, schedule).toMatch(/^\d+$/);
    expect(hour, schedule).toMatch(/^\d+$/);
  }
});
