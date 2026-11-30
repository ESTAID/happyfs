'use client';

import { useState, useTransition } from 'react';
import { issueBotLinkCode } from '@/server/actions';
import { Button, Notice } from './ui';

/** 웹에서 받은 코드를 단체방에 보내 카카오톡 봇 사용자 키와 회원을 연결한다. 봇은 답장하지 않으므로 결과는 이 화면에서 확인한다. */
export function BotLinkCard({ linked, botName }: { linked: boolean; botName: string }) {
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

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
