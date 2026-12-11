import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../supabase';
import {
  addIssueComment,
  fetchIssueSocial,
  toggleIssueUpvote,
  type IssueComment,
} from '../services/issueService';

export function useIssueSocial(issueId: string, userId: string) {
  const [upvoteCount, setUpvoteCount] = useState(0);
  const [hasUpvoted, setHasUpvoted] = useState(false);
  const [comments, setComments] = useState<IssueComment[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadSocial = useCallback(async () => {
    try {
      const social = await fetchIssueSocial(issueId, userId);
      setUpvoteCount(social.upvoteCount);
      setHasUpvoted(social.hasUpvoted);
      setComments(social.comments);
    } catch (loadError) {
      console.error('Failed to load issue activity:', loadError);
      setError(loadError instanceof Error ? loadError.message : 'Failed to load issue activity.');
    }
  }, [issueId, userId]);

  useEffect(() => {
    void loadSocial();
  }, [loadSocial]);

  useEffect(() => {
    const channel = supabase
      .channel(`issue-social-${issueId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'issue_comments', filter: `issue_id=eq.${issueId}` },
        () => void loadSocial()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'issue_upvotes', filter: `issue_id=eq.${issueId}` },
        () => void loadSocial()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [issueId, loadSocial]);

  const toggleVote = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await toggleIssueUpvote(issueId, userId, hasUpvoted);
      await loadSocial();
    } catch (voteError) {
      console.error('Failed to update issue upvote:', voteError);
      setError(voteError instanceof Error ? voteError.message : 'Failed to update upvote.');
    } finally {
      setBusy(false);
    }
  }, [busy, hasUpvoted, issueId, loadSocial, userId]);

  const postComment = useCallback(
    async (body: string, authorEmail: string) => {
      setError('');
      try {
        await addIssueComment({ issueId, userId, authorEmail, body });
        await loadSocial();
        return true;
      } catch (commentError) {
        console.error('Failed to post issue comment:', commentError);
        setError(commentError instanceof Error ? commentError.message : 'Failed to post comment.');
        return false;
      }
    },
    [issueId, loadSocial, userId]
  );

  return { upvoteCount, hasUpvoted, comments, error, busy, toggleVote, postComment };
}
