'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import type { ActionResult } from '@/server/result';

const OFFLINE = '저장하지 못했어요. 연결을 확인하고 다시 눌러 주세요';

export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  function run(action: () => Promise<ActionResult>, onSuccess?: () => void) {
    // pending은 다시 그린 뒤에야 바뀌므로 연달아 누른 요청은 ref로 막는다.
    if (busy.current) return;
    busy.current = true;
    start(async () => {
      let result: ActionResult;
      try {
        result = await action();
      } catch {
        result = { ok: false, message: OFFLINE };
      } finally {
        busy.current = false;
      }
      if (result.ok) {
        setError(null);
        onSuccess?.();
        return;
      }
      setError(result.message);
      if (result.conflict) router.refresh();
    });
  }

  return { run, pending, error };
}
