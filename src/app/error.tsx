'use client';

import { Button, PageTitle } from '@/components/ui';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <PageTitle>불러오지 못했어요</PageTitle>
      <p className="mb-6">잠시 후 다시 시도해 주세요.</p>
      <Button variant="primary" onClick={reset}>
        다시 불러오기
      </Button>
    </>
  );
}
