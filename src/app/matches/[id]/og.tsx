import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { STATUS_LABEL, outcome, type PublicMatch } from '@/lib/match';
import { formatKst } from '@/lib/time';

const asset = (file: string) => readFile(path.join(process.cwd(), 'src/assets', file));
const font = asset('fonts/Pretendard-Bold.otf');
const logo = asset('brand/logo.png').then((data) => `data:image/png;base64,${data.toString('base64')}`);
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function headline(match: PublicMatch): string {
  switch (match.status) {
    case 'voting':
      return '이번 주 참석 투표';
    case 'cancelled':
      return '경기 취소';
    default:
      return cut(match.opponentName ?? '상대 미정', 12);
  }
}

export async function renderOg(match: PublicMatch): Promise<ImageResponse> {
  const finished = match.status === 'finished';
  const matched = match.status === 'confirmed' || match.status === 'playing' || finished;
  const our = match.ourScore ?? 0;
  const their = match.theirScore ?? 0;
  const label = finished ? `${STATUS_LABEL.finished} · ${outcome(our, their)}` : STATUS_LABEL[match.status];

  const [fontData, logoSrc] = await Promise.all([font, logo]);

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', position: 'relative', background: '#f3e828', color: '#070303', padding: 64, fontFamily: 'Pretendard' }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={logoSrc} width={220} height={292} style={{ position: 'absolute', right: 56, bottom: 64 }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 40 }}>
          <span>INCHEON HAPPY FUTSAL</span>
          <span>{label}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {matched ? <span style={{ fontSize: 56, opacity: 0.85 }}>happyfs {finished ? '' : 'vs'}</span> : null}
          {finished ? <span style={{ fontSize: 150, lineHeight: 1.1 }}>{`${our} : ${their}`}</span> : null}
          <span style={{ fontSize: finished ? 64 : 84, lineHeight: 1.2 }}>{headline(match)}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', fontSize: 44, lineHeight: 1.35 }}>
          <span>{formatKst(match.startsAt, match.endsAt)}</span>
          {matched && match.venueName ? <span>{cut(match.venueName, 18)}</span> : null}
          {matched && !finished && match.venueAddress ? (
            <span style={{ fontSize: 34, opacity: 0.85 }}>{cut(match.venueAddress, 24)}</span>
          ) : null}
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [{ name: 'Pretendard', data: fontData, weight: 700, style: 'normal' }],
      headers: { 'cache-control': 'public, max-age=300, s-maxage=300' },
    },
  );
}
