'use client';

import { renameMember, setMemberActive, setMemberAdmin } from '@/server/actions';
import { ActionForm } from './action-form';
import { ConfirmButton } from './confirm-button';
import { Field, SheetTrigger } from './ui';

interface Props {
  id: string;
  name: string;
  isAdmin: boolean;
}

export function MemberRowSheet({ id, name, isAdmin }: Props) {
  return (
    <SheetTrigger label={name} value={isAdmin ? '관리자' : '뷰어'}>
      {(close) => (
        <>
          <ActionForm action={renameMember.bind(null, id)} submit="이름 저장" onSuccess={close}>
            <Field label="이름">{(props) => <input {...props} name="name" maxLength={20} defaultValue={name} autoComplete="off" />}</Field>
          </ActionForm>
          <div className="mt-3 space-y-2">
            {isAdmin ? (
              <ConfirmButton key="viewer" label="뷰어로 변경" question={`${name} 님이 보기와 본인 투표만 할 수 있게 돼요.`} action={() => setMemberAdmin(id, false)} />
            ) : (
              <ConfirmButton key="admin" label="관리자로 지정" question={`${name} 님이 가입 승인과 매칭 관리를 모두 할 수 있게 돼요.`} action={() => setMemberAdmin(id, true)} />
            )}
            <ConfirmButton label="비활성화" question={`${name} 님을 비활성화할까요? 과거 기록은 남아요.`} tone="danger" action={() => setMemberActive(id, false)} />
          </div>
        </>
      )}
    </SheetTrigger>
  );
}
