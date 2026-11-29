import { redirect } from 'next/navigation';
import { MemberRowSheet } from '@/components/member-row';
import { ConfirmButton } from '@/components/confirm-button';
import { PageTitle, Section } from '@/components/ui';
import { setMemberActive } from '@/server/actions';
import { getViewer, listMembers, type MemberRow } from '@/server/queries';

export default async function MembersPage() {
  const { member } = await getViewer();
  if (member?.status !== 'active') redirect('/login?next=/members');
  if (!member.is_admin) redirect('/');
  const members = await listMembers();
  const by = (status: MemberRow['status']) => members.filter((m) => m.status === status);
  const row = 'flex min-h-14 items-center justify-between gap-3 font-semibold';

  return (
    <>
      <PageTitle>회원</PageTitle>
      <Section title={`회원 ${by('active').length}명`}>
        {by('active').map((m) => <MemberRowSheet key={m.id} id={m.id} name={m.name} isAdmin={m.is_admin} />)}
      </Section>
      {by('inactive').length ? (
        <Section title={`비활성 ${by('inactive').length}명`}>
          {by('inactive').map((m) => (
            <div key={m.id} className={row}>
              <span className="min-w-0 text-muted">{m.name}</span>
              <ConfirmButton label="다시 활성화" question={`${m.name} 님을 다시 활성화할까요?`} trigger="small" action={setMemberActive.bind(null, m.id, true)} />
            </div>
          ))}
        </Section>
      ) : null}
    </>
  );
}
