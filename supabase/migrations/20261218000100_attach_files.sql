-- Attach button (18 Dec 2026): photos and videos go to the upload Worker (media.vartamaanai.com), which needs the
-- story's id and a way to check that the login may add files to it. The login still cannot read stories (v2).

-- 1. send_story also returns the story's id, so the portal can attach files to the story it just sent.
create or replace function public.send_story(
  p_client_id uuid, p_headline text, p_body text, p_slug_subject text, p_story_type text,
  p_reporter_code text, p_location_code text, p_location_place text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  r   public.submissions%rowtype;
begin
  if uid is null or not exists (select 1 from public.portal_reporters p where p.user_id = uid and p.active) then
    raise exception 'this login may not send stories' using errcode = '42501';
  end if;
  select * into r from public.submissions s where s.user_id = uid and s.client_id = p_client_id;
  if not found then
    insert into public.submissions
      (user_id, client_id, headline, body, slug_subject, story_type, reporter_code, location_code, location_place)
    values
      (uid, p_client_id, p_headline, p_body, p_slug_subject, p_story_type, p_reporter_code, p_location_code,
       p_location_place)
    on conflict (user_id, client_id) do nothing
    returning * into r;
    if not found then
      select * into r from public.submissions s where s.user_id = uid and s.client_id = p_client_id;
    end if;
  end if;
  return jsonb_build_object('id', r.id, 'portal_slug', r.portal_slug, 'slug_date', r.slug_date);
end $function$;

-- 2. can_attach: yes or no, nothing else. True only for a story this login sent in the last 3 days while its
-- portal_reporters row is active. The upload Worker calls it with the reporter's own token.
create or replace function public.can_attach(p_submission uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1
    from public.submissions s
    join public.portal_reporters p on p.user_id = s.user_id and p.active
    where s.id = p_submission
      and s.user_id = auth.uid()
      and s.created_at > now() - interval '3 days'
  );
$function$;

revoke all on function public.can_attach(uuid) from public, anon;
grant execute on function public.can_attach(uuid) to authenticated;
revoke all on function public.send_story(uuid, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.send_story(uuid, text, text, text, text, text, text, text) to authenticated;
