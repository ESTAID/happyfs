'use client';

import { useEffect, useState, useTransition } from 'react';
import { checkBotLink, issueBotLinkCode } from '@/server/actions';
import { Button, Notice } from './ui';

/** 코드가 살아 있는 10분 동안 3초마다 연결됐는지 묻는다. */
const POLL_MS = 3000;
const POLL_LIMIT = (10 * 60 * 1000) / POLL_MS;

/** 웹에서 받은 코드를 단체방에 보내 카카오톡 봇 사용자 키와 회원을 연결한다. 봇은 답장하지 않으므로 결과는 이 화면에서 확인한다. */
export function BotLinkCard({ linked: linkedAtLoad, botName }: { linked: boolean; botName: string }) {
  const [linked, setLinked] = useState(linkedAtLoad);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  // 이미 연결한 회원이 다시 연결할 때는 이전 연결 때문에 바로 true가 오므로 묻지 않는다.
  useEffect(() => {
    if (!code || linkedAtLoad) return;
    let polls = 0;
    const timer = setInterval(async () => {
      polls += 1;
      if (polls > POLL_LIMIT) return clearInterval(timer);
      if (await checkBotLink()) {
        clearInterval(timer);
        setLinked(true);
        setCode(null);
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [code, linkedAtLoad]);

  const issue = () =>
    start(async () => {
      const result = await issueBotLinkCode();
      setError(result.ok ? null : result.message);
      setCode(result.ok ? (result.code ?? null) : null);
    });

  return (
    <div>
      <p className="mb-3 text-muted">
        {linked
          ? `연결했어요. 단체방에서 @${botName} 투표 화 목 처럼 투표할 수 있어요.`
          : '아직 연결하지 않았어요.'}
      </p>
      {code ? (
        <div className="mb-3 rounded-control bg-soft px-4 py-3">
          <p className="text-[0.9375rem] text-muted">10분 안에 단체방에 그대로 보내 주세요.</p>
          <p className="mt-1 text-lg font-bold tabular-nums">{`@${botName} 연결 ${code}`}</p>
        </div>
      ) : null}
      <Button block busy={busy} onClick={issue}>
        {linked ? '다시 연결하기' : '연결 코드 받기'}
      </Button>
      <Notice>{error}</Notice>
    </div>
  );
}
