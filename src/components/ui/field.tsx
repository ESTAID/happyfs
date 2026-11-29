import { useId, type ReactNode } from 'react';

interface ControlProps {
  id: string;
  className: string;
  'aria-describedby'?: string;
}

interface Props {
  label: string;
  hint?: string;
  children: (props: ControlProps) => ReactNode;
}

/** 입력 요소에 id, class, 도움말 연결을 넘긴다. */
export function Field({ label, hint, children }: Props) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-semibold text-muted">
        {label}
      </label>
      {children({ id, className: 'ui-input', 'aria-describedby': hint ? hintId : undefined })}
      {hint ? (
        <p id={hintId} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
