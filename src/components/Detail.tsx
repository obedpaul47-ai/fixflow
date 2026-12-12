import { useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faLocationDot } from '@fortawesome/free-solid-svg-icons';
import type { Issue, Status } from '../types/issue';
import { STEPS } from '../types/issue';
import { ago, displayNameFromEmail } from '../utils/format';
import { deleteIssue as deleteIssueById, updateIssueStatus } from '../services/issueService';
import { useIssueSocial } from '../hooks/useIssueSocial';

export function Detail({
  issue,
  session,
  isAdmin,
  onBack,
  onRefresh,
}: {
  issue: Issue;
  session: Session;
  isAdmin: boolean;
  onBack: () => void;
  onRefresh: () => Promise<void>;
}) {
  const [updatingStatus, setUpdatingStatus] = useState<Status | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const social = useIssueSocial(issue.id, session.user.id);

  // Poll for AI summary if still generating
  useEffect(() => {
    if (issue.ai_summary) return;
    const timer = setInterval(() => {
      onRefresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [issue.ai_summary, onRefresh]);

  const toggleUpvote = async () => {
    await social.toggleVote();
  };

  const postComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || postingComment) return;
    setPostingComment(true);

    try {
      const posted = await social.postComment(commentText.trim(), session.user.email ?? 'Citizen');
      if (!posted) return;
      setCommentText('');
    } finally {
      setPostingComment(false);
    }
  };

  const setIssueStatus = async (next: Status) => {
    if (updatingStatus || deleting || issue.status === next) return;
    setUpdatingStatus(next);
    setStatusMsg('');

    try {
      const data = await updateIssueStatus(issue.id, next);
      setStatusMsg(`Status updated to ${data.status}.`);
      await onRefresh();
    } catch (error) {
      setStatusMsg(error instanceof Error ? error.message : 'Unable to update report status.');
    } finally {
      setUpdatingStatus(null);
    }
  };

  const deleteIssue = async () => {
    const confirmed = window.confirm(`Delete "${issue.title}"? This action cannot be undone.`);
    if (!confirmed) return;

    setDeleting(true);
    setStatusMsg('');

    try {
      await deleteIssueById(issue.id);
    } catch (error) {
      setDeleting(false);
      setStatusMsg(error instanceof Error ? error.message : 'Unable to delete report.');
      return;
    }

    setDeleting(false);
    await onRefresh();
    onBack();
  };

  const stepIndex = STEPS.indexOf(issue.status);

  return (
    <div className="subview-wrap">
      <div className="panel-card">
        <div className="panel-header">
          <button type="button" className="btn" onClick={onBack}>
            ← Back
          </button>
          <span className={'badge ' + issue.status}>{issue.status}</span>
        </div>

        <h2 style={{ fontSize: '1.35rem', marginBottom: '0.35rem' }}>{issue.title}</h2>
        <div className="badge-row" style={{ marginBottom: '0.85rem' }}>
          <span className="badge">{issue.category}</span>
          <span className={'badge sev-' + issue.severity}>{issue.severity}</span>
          <small className="muted">• Reported {ago(issue.created_at)}</small>
        </div>

        {issue.image_url && <img className="preview" src={issue.image_url} alt={issue.title} />}

        {issue.description && (
          <p style={{ marginTop: '0.9rem', lineHeight: 1.55 }}>{issue.description}</p>
        )}

        <p className="muted" style={{ marginTop: '0.75rem', fontSize: '0.84rem' }}>
          <FontAwesomeIcon icon={faLocationDot} style={{ marginRight: '0.35rem' }} />
          {issue.lat.toFixed(5)}, {issue.lng.toFixed(5)}
        </p>

        {/* Upvote Bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginTop: '1rem' }}>
          <button
            type="button"
            className={'btn' + (social.hasUpvoted ? ' primary' : '')}
            disabled={social.busy}
            onClick={toggleUpvote}
          >
            ▲ {social.hasUpvoted ? 'Upvoted' : 'Upvote'} ({social.upvoteCount})
          </button>
          <small className="muted">
            {social.comments.length} {social.comments.length === 1 ? 'comment' : 'comments'}
          </small>
        </div>
        {social.error && <p className="msg">{social.error}</p>}

        {/* AI Safety & Spatial Insights */}
        <div className="ai-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
            <b>🤖 AI Safety &amp; Hazard Insight</b>
            {issue.ai_confidence != null && (
              <small className="muted">{Math.round(issue.ai_confidence * 100)}% confidence</small>
            )}
          </div>
          <p style={{ fontSize: '0.88rem' }}>
            {issue.ai_summary || 'Analyzing report details and generating safety guidance…'}
          </p>
        </div>

        {/* Progress Timeline */}
        <div style={{ marginTop: '1rem' }}>
          <small className="muted" style={{ fontWeight: 600 }}>
            Resolution Progress
          </small>
          <ul className="timeline">
            {STEPS.map((s, idx) => (
              <li key={s} className={idx <= stepIndex ? 'done' : ''}>
                {s}
              </li>
            ))}
          </ul>
        </div>

        {/* Community Comments */}
        <div
          style={{
            marginTop: '1.15rem',
            paddingTop: '0.95rem',
            borderTop: '1px solid var(--navy-line)',
          }}
        >
          <h3 style={{ fontSize: '0.95rem', marginBottom: '0.6rem' }}>
            Community Updates &amp; Comments
          </h3>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
              marginBottom: '0.75rem',
            }}
          >
            {social.comments.map((c) => (
              <div
                key={c.id}
                style={{
                  background: 'var(--navy-900)',
                  border: '1px solid var(--navy-line)',
                  borderRadius: 10,
                  padding: '0.6rem 0.75rem',
                }}
              >
                <div
                  style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}
                >
                  <b>{displayNameFromEmail(c.author_email ?? undefined)}</b>
                  <span className="muted">{ago(c.created_at)}</span>
                </div>
                <p style={{ fontSize: '0.85rem', marginTop: '0.25rem', lineHeight: 1.45 }}>
                  {c.body}
                </p>
              </div>
            ))}
            {!social.comments.length && (
              <p className="muted" style={{ fontSize: '0.84rem' }}>
                No comments yet. Add an update below.
              </p>
            )}
          </div>

          <form onSubmit={postComment} style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              style={{
                flex: 1,
                background: 'var(--navy-900)',
                border: '1px solid var(--navy-line)',
                borderRadius: 10,
                padding: '0.55rem 0.75rem',
                color: 'var(--ink-light)',
                font: 'inherit',
                fontSize: '0.86rem',
                outline: 'none',
              }}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Add an update or comment…"
            />
            <button
              type="submit"
              className="btn primary"
              disabled={postingComment || !commentText.trim()}
            >
              {postingComment ? '…' : 'Post'}
            </button>
          </form>
        </div>

        {/* Admin Controls (Status + Dispatched + Delete) */}
        {isAdmin && (
          <div
            style={{
              marginTop: '1.15rem',
              paddingTop: '0.95rem',
              borderTop: '1px solid var(--navy-line)',
            }}
          >
            <h3 style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>Admin Status Controls</h3>
            <div className="seg">
              {STEPS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`status-${s}` + (issue.status === s ? ' on' : '')}
                  disabled={updatingStatus !== null || deleting || issue.status === s}
                  onClick={() => setIssueStatus(s)}
                >
                  {updatingStatus === s ? 'Saving…' : s}
                </button>
              ))}
            </div>

            <div style={{ marginTop: '0.85rem' }}>
              <button
                type="button"
                className="btn danger-btn"
                disabled={deleting || updatingStatus !== null}
                onClick={deleteIssue}
              >
                {deleting ? 'Deleting…' : '🗑 Delete Report'}
              </button>
            </div>

            {statusMsg && <p className="msg">{statusMsg}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
