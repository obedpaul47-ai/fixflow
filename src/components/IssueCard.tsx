import type { Issue } from '../types/issue';
import { ago } from '../utils/format';

export function IssueCard({ issue, onSelect }: { issue: Issue; onSelect: () => void }) {
  return (
    <button className="issue-card" onClick={onSelect}>
      {issue.image_url ? (
        <img className="issue-thumb" src={issue.image_url} alt={issue.title} />
      ) : null}
      <span className={'issue-thumb-fallback ' + issue.category}>
        {issue.category === 'security' ? '🛡' : '⚠'}
      </span>

      <div className="issue-body">
        <span className="issue-title">{issue.title}</span>
        <span className="issue-sub">
          {issue.description || `${issue.lat.toFixed(4)}, ${issue.lng.toFixed(4)}`}
        </span>
        <div className="badge-row">
          <span className={'badge ' + issue.status}>{issue.status}</span>
          <span className={'badge sev-' + issue.severity}>{issue.severity}</span>
        </div>
      </div>

      <small className="issue-time">{ago(issue.created_at)}</small>
    </button>
  );
}
