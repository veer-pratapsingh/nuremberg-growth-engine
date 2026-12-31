-- Approved letters as downloads. Private: the dashboard asks for a link that expires after a minute.
insert into storage.buckets (id, name, public) values ('files', 'files', false) on conflict do nothing;
create policy "team downloads" on storage.objects for select to authenticated using (bucket_id = 'files' and public.my_role() is not null);
