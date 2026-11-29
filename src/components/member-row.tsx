'use client';

import { renameMember, setMemberActive } from '@/server/actions';
import { ActionForm } from './action-form';
import { ConfirmButton } from './confirm-button';
import { Field, SheetTrigger } from './ui';

export function MemberRowSheet({ id, name }: { id: string; name: string }) {
  return (
    <SheetTrigger label={name}>
      {(close) => (
        <>
          <ActionForm action={renameMember.bind(null, id)} submit="이름 저장" onSuccess={close}>
            <Field label="이름">{(props) => <input {...props} name="name" maxLength={20} defaultValue={name} autoComplete="off" />}</Field>
          </ActionForm>
          <div className="mt-3">
            <ConfirmButton label="비활성화" question={`${name} 님을 비활성화할까요? 과거 기록은 남아요.`} tone="danger" action={() => setMemberActive(id, false)} />
          </div>
        </>
      )}
    </SheetTrigger>
  );
}
