import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { Button, Field, PageTitle, Section } from '@/components/ui';
import { requestJoin, signOut } from '@/server/actions';
import { getViewer } from '@/server/queries';

export default async function JoinPage() {
  const { userId, member } = await getViewer();
  if (!userId) redirect('/login?next=/join');
  if (member?.status === 'active') redirect('/');
  if (member?.status === 'inactive') {
    return (
      <>
        <PageTitle>비활성화된 계정이에요</PageTitle>
        <p>다시 활동하려면 관리자에게 활성화를 요청해 주세요.</p>
      </>
    );
  }
  return (
    <>
      <PageTitle>{member ? '승인을 기다리고 있어요' : '동호회에서 쓰는 이름을 적어 주세요'}</PageTitle>
      <p className="mb-6 px-1 text-muted">{member ? '관리자가 승인하면 투표할 수 있어요.' : '관리자가 이름을 보고 승인해요. 이 이름은 출전 명단에 공개돼요.'}</p>
      <Section>
      <ActionForm action={requestJoin} submit={member ? '이름 바꾸기' : '가입 신청'}>
        <Field label="이름">{(props) => <input {...props} name="name" maxLength={20} defaultValue={member?.name ?? ''} autoComplete="name" />}</Field>
      </ActionForm>
      </Section>
      <form action={signOut}><Button type="submit" variant="quiet" block>로그아웃</Button></form>
    </>
  );
}
