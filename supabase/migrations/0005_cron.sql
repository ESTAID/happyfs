create extension if not exists pg_cron;

-- 매주 월요일 02:00 UTC = 11:00 KST
select cron.schedule(
  'open-weekly-vote',
  '0 2 * * 1',
  $$ select public.create_week_match((date_trunc('week', now() at time zone 'Asia/Seoul'))::date) $$
);

-- 카카오톡 봇 연동 위치: create_week_match가 outbox에 vote_open(pending)을 넣은 뒤 봇을 호출한다.
-- select net.http_post(url := '<사내용 봇 주소>', body := '{}'::jsonb);
