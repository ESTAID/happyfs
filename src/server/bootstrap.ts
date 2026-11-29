import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value: string) => createHash('sha256').update(value).digest();

export function isBootstrapCode(input: string, expected: string | undefined): boolean {
  return Boolean(expected) && timingSafeEqual(digest(input), digest(expected!));
}
