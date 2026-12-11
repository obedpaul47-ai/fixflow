import type { Issue, Status } from '../types/issue';
import { supabase } from '../supabase';

export type IssueComment = {
  id: string;
  author_email: string | null;
  body: string;
  created_at: string;
  user_id: string;
};

export async function fetchIssues(): Promise<Issue[]> {
  const { data, error } = await supabase
    .from('issues')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data as Issue[] | null) ?? [];
}

export async function fetchRole(userId: string): Promise<string> {
  const { data, error } = await supabase.from('profiles').select('role').eq('id', userId).single();
  if (error) throw error;
  return data?.role ?? 'user';
}

export async function createIssue(input: {
  reporter: string;
  category: Issue['category'];
  title: string;
  description: string;
  severity: Issue['severity'];
  lat: number;
  lng: number;
  file: File | null;
}): Promise<void> {
  let imageUrl: string | null = null;
  if (input.file) {
    const path = `${input.reporter}/${Date.now()}-${input.file.name.replace(/\s+/g, '_')}`;
    const upload = await supabase.storage.from('issue-images').upload(path, input.file);
    if (upload.error) throw upload.error;
    imageUrl = supabase.storage.from('issue-images').getPublicUrl(path).data.publicUrl;
  }

  const { data, error } = await supabase
    .from('issues')
    .insert({
      reporter: input.reporter,
      category: input.category,
      title: input.title,
      description: input.description,
      severity: input.severity,
      lat: input.lat,
      lng: input.lng,
      image_url: imageUrl,
    })
    .select()
    .single();
  if (error) throw error;

  if (data?.id && (imageUrl || input.category === 'security')) {
    supabase.functions.invoke('analyze-image', { body: { issue_id: data.id } }).catch((e) => {
      console.warn('AI analysis failed:', e);
    });
  }
}

export async function fetchIssueSocial(issueId: string, userId: string) {
  const [{ data: votes, error: voteError }, { data: comments, error: commentError }] =
    await Promise.all([
      supabase.from('issue_upvotes').select('user_id').eq('issue_id', issueId),
      supabase
        .from('issue_comments')
        .select('*')
        .eq('issue_id', issueId)
        .order('created_at', { ascending: true }),
    ]);
  if (voteError) throw voteError;
  if (commentError) throw commentError;
  const voteList = votes ?? [];
  return {
    upvoteCount: voteList.length,
    hasUpvoted: voteList.some((vote) => vote.user_id === userId),
    comments: (comments ?? []) as IssueComment[],
  };
}

export async function toggleIssueUpvote(issueId: string, userId: string, hasUpvoted: boolean) {
  const result = hasUpvoted
    ? await supabase.from('issue_upvotes').delete().eq('issue_id', issueId).eq('user_id', userId)
    : await supabase.from('issue_upvotes').insert({ issue_id: issueId, user_id: userId });
  if (result.error) throw result.error;
}

export async function addIssueComment(input: {
  issueId: string;
  userId: string;
  authorEmail: string;
  body: string;
}) {
  const { error } = await supabase.from('issue_comments').insert({
    issue_id: input.issueId,
    user_id: input.userId,
    author_email: input.authorEmail,
    body: input.body,
  });
  if (error) throw error;
}

export async function updateIssueStatus(issueId: string, status: Status) {
  const { data, error } = await supabase
    .from('issues')
    .update({ status })
    .eq('id', issueId)
    .select('id, status')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteIssue(issueId: string) {
  const { data, error } = await supabase
    .from('issues')
    .delete()
    .eq('id', issueId)
    .select('id')
    .single();
  if (error) throw error;
  return data;
}
