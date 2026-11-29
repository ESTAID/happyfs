'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1 className="pt-8 pb-4 text-2xl font-bold">불러오지 못했어요</h1>
      <p className="mb-6">잠시 후 다시 시도해 주세요.</p>
      <button type="button" className="btn btn-primary" onClick={reset}>
        다시 불러오기
      </button>
    </>
  );
}
