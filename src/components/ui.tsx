import type { ReactNode } from 'react';

export const button = 'btn';
export const primary = 'btn btn-primary';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-6">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function ErrorText({ children }: { children: string | null }) {
  return children ? (
    <p role="alert" className="mt-2 text-sm font-semibold text-danger">
      {children}
    </p>
  ) : null;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-sm text-muted">{hint}</span> : null}
    </label>
  );
}
