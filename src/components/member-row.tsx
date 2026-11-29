'use client';

import { renameMember, setMemberActive, setMemberAdmin } from '@/server/actions';
import { ActionForm } from './action-form';
import { ConfirmButton } from './confirm-button';
import { Field, SheetTrigger } from './ui';

interface Props {
  id: string;
  name: string;
  isAdmin: boolean;
  viewerIsAdmin: boolean;
}

export function MemberRowSheet({ id, name, isAdmin, viewerIsAdmin }: Props) {
  return (
    <SheetTrigger label={name} value={isAdmin ? '관리자' : undefined}>
      {(close) => (
        <>
          <ActionForm action={renameMember.bind(null, id)} submit="이름 저장" onSuccess={close}>
            <Field label="이름">{(props) => <input {...props} name="name" maxLength={20} defaultValue={name} autoComplete="off" />}</Field>
          </ActionForm>
          <div className="mt-3 space-y-2">
            {viewerIsAdmin && isAdmin ? (
              <ConfirmButton key="revoke" label="관리자 해제" question={`${name} 님의 관리자 권한을 해제할까요?`} action={() => setMemberAdmin(id, false)} />
            ) : null}
            {viewerIsAdmin && !isAdmin ? (
              <ConfirmButton key="grant" label="관리자로 지정" question={`${name} 님이 매칭을 확정하고 경기를 취소할 수 있게 돼요.`} action={() => setMemberAdmin(id, true)} />
            ) : null}
            {viewerIsAdmin || !isAdmin ? (
              <ConfirmButton label="비활성화" question={`${name} 님을 비활성화할까요? 과거 기록은 남아요.`} tone="danger" action={() => setMemberActive(id, false)} />
            ) : null}
          </div>
        </>
      )}
    </SheetTrigger>
  );
}
