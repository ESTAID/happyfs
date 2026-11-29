'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { ActionResult } from '@/server/result';

const OFFLINE = '저장하지 못했어요. 연결을 확인하고 다시 눌러 주세요';

export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<ActionResult>, onSuccess?: () => void) {
    start(async () => {
      let result: ActionResult;
      try {
        result = await action();
      } catch {
        result = { ok: false, message: OFFLINE };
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
