import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { Field, PageTitle, Section } from '@/components/ui';
import { bootstrap, requestJoin } from '@/server/actions';
import { getViewer } from '@/server/queries';

export default async function JoinPage() {
  const { userId, member } = await getViewer();
  if (!userId) redirect('/login?next=/join');
  if (member?.status === 'active') redirect('/');
  if (member?.status === 'inactive') {
    return (
      <>
        <PageTitle>비활성화된 계정이에요</PageTitle>
        <p>다시 활동하려면 다른 회원에게 활성화를 요청해 주세요.</p>
      </>
    );
  }
  return (
    <>
      <PageTitle>{member ? '승인을 기다리고 있어요' : '동호회에서 쓰는 이름을 적어 주세요'}</PageTitle>
      <p className="mb-6">{member ? '다른 회원이 승인하면 투표할 수 있어요.' : '기존 회원이 이름을 보고 승인해요. 이 이름은 출전 명단에 공개돼요.'}</p>
      <ActionForm action={requestJoin} submit={member ? '이름 바꾸기' : '가입 신청'}>
        <Field label="이름">{(props) => <input {...props} name="name" maxLength={20} defaultValue={member?.name ?? ''} autoComplete="name" />}</Field>
      </ActionForm>
      {member ? (
        <div className="mt-10">
          <Section title="첫 회원이라면">
            <ActionForm action={bootstrap} submit="초기 코드로 승인">
              <Field label="초기 코드">{(props) => <input {...props} name="code" type="password" autoComplete="off" />}</Field>
            </ActionForm>
          </Section>
        </div>
      ) : null}
    </>
  );
}
