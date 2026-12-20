# Temporary member newsroom

The signed-in dashboard and account menu link to /account/?view=newsroom. This uses the existing session and completed workspace. There is no public route containing post text. Never commit real articles, account identifiers or credentials to this repository.

## Rollout

1. After review and merge, apply supabase/migrations/20261220030000_member_newsroom.sql. The database needs the existing Supabase Auth roles. Test in an isolated database with a confirmed test user using tests/newsroom.sql before adding editors. The test rolls back its changes.
2. In the authorised database console, insert the approved confirmed account's UUID into public.newsroom_editors(user_id). Do not grant access based on a display name or editable profile metadata. There is no automatic first-user admin.
3. Open Newsroom with the editor account. Paste Markdown with a title on the first line. Sections use ###, lists use -, emphasis uses ** and callouts use >. HTML and remote embeds are disabled. Save draft keeps it private to editors. Publish to members requires confirmation. Changes to published posts go live when confirmed. Unpublish and save draft hides a post from future member reads. Dates use Pacific time. Concurrent edits are checked against the saved revision.
4. Confirm the draft stays hidden for a second ordinary account and that signed-out visitors see sign-in. Confirm sign-out clears the article. Test a disposable publication before using real content. Revoking access cannot retract copies already loaded.

## Launch removal

Set newsroomEnabled to false in dist/newsroom/feature.mjs and merge through normal review. This removes both dashboard links and falls back to the normal account view for a direct URL. To close database access at launch, run the following as the database owner. This preserves all posts privately.

    begin;
    delete from public.newsroom_editors;
    update public.newsroom_editions set visible=false;
    revoke all on public.newsroom_editions,public.newsroom_editors from authenticated;
    revoke execute on function public.newsroom_posts(),public.newsroom_save(uuid,integer,date,text,boolean) from authenticated;
    commit;

No scheduled launch date is assumed.

## Article gallery

The newsroom opens on Latest articles. Select a card to read it, then use All articles to return. Links include a post UUID and only open articles returned by the existing authorised RPC. Members cannot open a private draft by following its link.

The editor previews six local illustrations. Automatic chooses a motif outside the previous five and saves the selection with the article. Each post also has its own title and decorative pattern. A reserved first line such as `<!-- cover:orbit -->` stores the style in the existing body field. The editor handles it automatically. Older articles need no migration. No image hosting or new database permissions are required.
