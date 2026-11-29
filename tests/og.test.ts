import { matchMetadata } from '@/app/matches/[id]/metadata';
import { renderOg } from '@/app/matches/[id]/og';
import type { PublicMatch } from '@/lib/match';

const match: PublicMatch = {
  id: 'm1', weekStart: '2026-11-30', status: 'confirmed', startsAt: '2026-12-06T09:00:00Z', endsAt: '2026-12-06T11:00:00Z',
  opponentName: '상대팀', venueName: '풋살파크 2구장', venueAddress: '서울시 주소', venuePlaceId: null, memo: '', revision: 3,
  ourScore: null, theirScore: null, headcount: 12, guestCount: 2,
};

test('OG 제목과 설명, 이미지 주소에 개정번호를 넣는다', () => {
  expect(matchMetadata(match, 'https://happyfs.example')).toMatchObject({
    title: 'happyfs vs 상대팀',
    description: '12/6(일) 18:00–20:00 · 풋살파크 2구장 · 서울시 주소',
    openGraph: {
      title: 'happyfs vs 상대팀',
      description: '12/6(일) 18:00–20:00 · 풋살파크 2구장 · 서울시 주소',
      url: 'https://happyfs.example/matches/m1?v=3',
      images: [{ url: 'https://happyfs.example/matches/m1/og?v=3', width: 1200, height: 630 }],
    },
  });
});

test('없는 경기는 정보를 만들지 않는다', () => {
  expect(matchMetadata(null, 'https://happyfs.example')).toEqual({ title: '경기를 찾을 수 없어요 | happyfs' });
});

test.each([
  match,
  { ...match, status: 'finished' as const, ourScore: 9, theirScore: 7 },
  { ...match, opponentName: '가'.repeat(40), venueName: '나'.repeat(60), venueAddress: '다'.repeat(200) },
])('1200×630 PNG를 만든다 %#', async (m) => {
  const response = await renderOg(m);
  expect(response.headers.get('content-type')).toBe('image/png');
  const png = Buffer.from(await response.arrayBuffer());
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
});
