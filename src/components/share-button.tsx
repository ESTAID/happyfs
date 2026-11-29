'use client';

import Script from 'next/script';
import { useState } from 'react';
import type { Message } from '@/lib/messages';
import { Button } from './ui';

interface KakaoSdk {
  init(key: string): void;
  isInitialized(): boolean;
  Share: { sendDefault(options: object): Promise<unknown> | void };
}
declare global {
  interface Window {
    Kakao?: KakaoSdk;
  }
}

const SDK = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js';
const TEXT_LIMIT = 200;

export function ShareButton({ message, jsKey }: { message: Message; jsKey: string }) {
  const [notice, setNotice] = useState('');
  const text = `${message.title}\n${message.body}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${text}\n${message.url}`);
      setNotice('글과 링크를 복사했어요. 카카오톡 방에 붙여 넣어 주세요.');
    } catch {
      setNotice('복사하지 못했어요. 아래 글을 길게 눌러 복사해 주세요.');
    }
  }

  async function share() {
    setNotice('');
    const kakao = window.Kakao;
    if (!kakao || !jsKey) return copy();
    try {
      if (!kakao.isInitialized()) kakao.init(jsKey);
      await kakao.Share.sendDefault({
        objectType: 'text',
        text: text.length > TEXT_LIMIT ? `${text.slice(0, TEXT_LIMIT - 1)}…` : text,
        link: { mobileWebUrl: message.url, webUrl: message.url },
        buttonTitle: '자세히 보기',
      });
    } catch {
      await copy();
    }
  }

  return (
    <div>
      {jsKey ? <Script src={SDK} strategy="afterInteractive" crossOrigin="anonymous" /> : null}
      <Button variant="solid" size="large" block onClick={share}>
        카카오톡 공유
      </Button>
      <p role="status" className="mt-2 text-center">
        {notice}
      </p>
      {notice.startsWith('복사하지') ? (
        <textarea readOnly rows={5} className="ui-input" aria-label="공유할 글" value={`${text}\n${message.url}`} />
      ) : null}
    </div>
  );
}
