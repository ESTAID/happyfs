import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { ConfirmButton } from '@/components/confirm-button';
import { Field, Section } from '@/components/ui';
import { approveMember, renameMember, setMemberActive } from '@/server/actions';
import { getViewer, listMembers, type MemberRow } from '@/server/queries';

export default async function MembersPage() {
  const { member } = await getViewer();
  if (member?.status !== 'active') redirect('/login?next=/members');
  const members = await listMembers();
  const by = (status: MemberRow['status']) => members.filter((m) => m.status === status);

  return (
    <>
      <h1 className="pt-8 pb-4 text-2xl font-bold">회원</h1>
      <Section title={`가입 대기 ${by('pending').length}명`}>
        {by('pending').map((m) => (
          <div key={m.id} className="mb-3">
            <p className="mb-1 font-semibold">{m.name}</p>
            <ConfirmButton label="승인" question={`${m.name} 님을 승인할까요? 모든 기록을 수정할 수 있게 돼요.`} tone="primary"
              action={approveMember.bind(null, m.id)} />
          </div>
        ))}
        {!by('pending').length ? <p className="text-muted">기다리는 사람이 없어요.</p> : null}
      </Section>
      <Section title={`회원 ${by('active').length}명`}>
        {by('active').map((m) => (
          <details key={m.id} className="border-b border-line">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{m.name}</summary>
            <div className="space-y-3 pb-4">
              <ActionForm action={renameMember.bind(null, m.id)} submit="이름 저장">
                <Field label="이름">
                  <input name="name" className="input" maxLength={20} defaultValue={m.name} autoComplete="off" />
                </Field>
              </ActionForm>
              <ConfirmButton label="비활성화" question={`${m.name} 님을 비활성화할까요? 과거 기록은 남아요.`} tone="danger"
                action={setMemberActive.bind(null, m.id, false)} />
            </div>
          </details>
        ))}
      </Section>
      {by('inactive').length ? (
        <Section title={`비활성 ${by('inactive').length}명`}>
          {by('inactive').map((m) => (
            <div key={m.id} className="mb-3">
              <p className="mb-1 font-semibold">{m.name}</p>
              <ConfirmButton label="다시 활성화" question={`${m.name} 님을 다시 활성화할까요?`} action={setMemberActive.bind(null, m.id, true)} />
            </div>
          ))}
        </Section>
      ) : null}
    </>
  );
}
