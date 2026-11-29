const BASE = 'http://internal.invalid';

/** 로그인 뒤 돌아갈 주소. 사이트 밖으로 나가는 값은 첫 화면으로 바꾼다. */
export function safeNext(value: string | null | undefined): string {
  if (!value?.startsWith('/')) return '/';
  try {
    const url = new URL(value, BASE);
    return url.origin === BASE && !url.pathname.startsWith('//') ? url.pathname + url.search : '/';
  } catch {
    return '/';
  }
}
