export type ActionResult = { ok: true } | { ok: false; message: string; conflict?: boolean };

export const FALLBACK = '저장하지 못했어요. 입력한 값을 확인하고 다시 시도해 주세요';
// 이 코드로 온 메시지는 migration에 적은 안내 문구라 그대로 보여 줘도 된다.
const READABLE = new Set(['P0001', 'PT409', '42501']);

export function toResult(error: { code?: string; message: string } | null): ActionResult {
  if (!error) return { ok: true };
  if (error.code === 'PT409') return { ok: false, message: error.message, conflict: true };
  const readable = READABLE.has(error.code ?? '') && /[가-힣]/.test(error.message);
  return { ok: false, message: readable ? error.message : FALLBACK };
}
