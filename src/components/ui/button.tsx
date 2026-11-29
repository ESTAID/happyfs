import Link from 'next/link';
import type { ButtonHTMLAttributes, ComponentProps } from 'react';

interface Look {
  /** primary: 화면에서 가장 중요한 행동 하나, solid: 공유, quiet: 목록 안의 작은 행동 */
  variant?: 'plain' | 'primary' | 'solid' | 'danger' | 'quiet' | 'kakao';
  size?: 'normal' | 'large' | 'small' | 'step';
  block?: boolean;
}

const look = ({ variant = 'plain', size = 'normal', block }: Look, className = '') => ({
  className: `ui-button ${block ? 'w-full' : ''} ${className}`.trim(),
  'data-variant': variant,
  'data-size': size,
});

type ButtonProps = Look & ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean };

export function Button({ variant, size, block, busy, className, type = 'button', disabled, ...rest }: ButtonProps) {
  return (
    <button {...rest} {...look({ variant, size, block }, className)} type={type} disabled={disabled || busy} aria-busy={busy || undefined} />
  );
}

export function ButtonLink({ variant, size, block, className, ...rest }: Look & ComponentProps<typeof Link>) {
  return <Link {...rest} {...look({ variant, size, block }, className)} />;
}
