import { useEffect, useMemo, useState } from 'react';
import type { Category, NavTab } from './types/issue';
import { displayNameFromEmail } from './utils/format';
import { fetchRole } from './services/issueService';
import { signOut } from './services/authService';
import { useIssues } from './hooks/useIssues';
import { useSession } from './hooks/useSession';
import { Auth } from './components/Auth';
import { Detail } from './components/Detail';
import { MapView } from './components/MapView';
import { NewReport } from './components/NewReport';
import { SettingsView } from './components/SettingsView';
import { IssueCard } from './components/IssueCard';

export default function App() {
  const { session, ready } = useSession();
  const [role, setRole] = useState<string>('user');
  const [view, setView] = useState<'dash' | 'new'>('dash');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [navTab, setNavTab] = useState<NavTab>('dashboard');
  const [filter, setFilter] = useState<'all' | Category | 'mine'>('all');
  const [q, setQ] = useState('');
  const { issues, load } = useIssues(session, view);

  useEffect(() => {
    if (!session?.user?.id) {
      setRole('user');
      return;
    }
    fetchRole(session.user.id)
      .then(setRole)
      .catch((error) => {
        console.warn(
          'Could not load profile role:',
          error instanceof Error ? error.message : error
        );
        setRole('user');
      });
  }, [session?.user?.id]);

  const selectedIssue = useMemo(
    () => (selectedId ? (issues.find((i) => i.id === selectedId) ?? null) : null),
    [issues, selectedId]
  );

  const shown = useMemo(
    () =>
      issues.filter((i) => {
        const matchesTab = navTab === 'mine' ? i.reporter === session?.user.id : true;
        const matchesFilter =
          filter === 'all' ||
          (filter === 'mine' ? i.reporter === session?.user.id : i.category === filter);
        const matchesQuery = `${i.title} ${i.description}`.toLowerCase().includes(q.toLowerCase());
        return matchesTab && matchesFilter && matchesQuery;
      }),
    [issues, navTab, filter, q, session?.user.id]
  );

  const resolvedCount = useMemo(
    () => issues.filter((i) => i.status === 'resolved').length,
    [issues]
  );

  const openCount = useMemo(() => issues.filter((i) => i.status !== 'resolved').length, [issues]);

  if (!ready) return null;
  if (!session) return <Auth />;

  const isAdmin = role === 'admin';
  const userName = displayNameFromEmail(session.user.email);
  const userInitial = userName.charAt(0).toUpperCase();

  const handleNav = (tab: NavTab) => {
    setNavTab(tab);
    setSelectedId(null);
    setView('dash');
    if (tab === 'mine') setFilter('mine');
    else if (filter === 'mine') setFilter('all');
  };

  return (
    <div className="shell">
      {/* Desktop Left Navigation Sidebar */}
      <aside className="sidebar">
        <div
          className="sidebar-brand"
          style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}
        >
          <img
            src="assets/logo.png"
            alt="FixFlow Logo"
            style={{ height: '100px', width: 'auto' }}
          />
        </div>
        <nav className="nav-list">
          <button
            className={'nav-item' + (navTab === 'dashboard' && view === 'dash' ? ' active' : '')}
            onClick={() => handleNav('dashboard')}
          >
            ⊞ Dashboard
          </button>
          <button
            className={'nav-item' + (navTab === 'mine' && view === 'dash' ? ' active' : '')}
            onClick={() => handleNav('mine')}
          >
            📋 My Reports
          </button>
          <button
            className={'nav-item' + (navTab === 'map' && view === 'dash' ? ' active' : '')}
            onClick={() => handleNav('map')}
          >
            🗺 Map View
          </button>
          <button
            className={'nav-item' + (navTab === 'settings' && view === 'dash' ? ' active' : '')}
            onClick={() => handleNav('settings')}
          >
            ⚙ Settings
          </button>
        </nav>

        <div className="sidebar-foot">
          <div className="avatar">{userInitial}</div>
          <div className="user-meta">
            <b>{userName}</b>
            <small className="muted" style={{ fontSize: '0.72rem' }}>
              {session.user.email}
            </small>
          </div>
          <button className="logout-mini" onClick={() => void signOut()}>
            Logout
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      {/* Mobile Top Header */}
      <header className="mobile-top">
        <div className="mobile-user">
          <div className="avatar" style={{ width: 28, height: 28, fontSize: '0.78rem' }}>
            {userInitial}
          </div>
          <span>{userName}</span>
        </div>
        <input
          className="mobile-search"
          placeholder="Search..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button
          className="icon-btn"
          title="Settings"
          aria-label="Settings"
          onClick={() => handleNav(navTab === 'settings' ? 'dashboard' : 'settings')}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
        <button
          className="icon-btn logout-icon-btn"
          title="Sign Out"
          aria-label="Sign Out"
          onClick={() => void signOut()}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        </button>
      </header>

      {/* Mobile Filter Chips */}
      {view === 'dash' && !selectedIssue && navTab !== 'settings' && (
        <div className="chips">
          {(['all', 'maintenance', 'security', 'mine'] as const).map((f) => (
            <button
              key={f}
              className={'chip' + (filter === f ? ' on' : '')}
              onClick={() => setFilter(f)}
            >
              {f === 'mine'
                ? 'My Reports'
                : f === 'maintenance'
                  ? '🔧 Maintenance'
                  : f === 'security'
                    ? '🛡 Security'
                    : 'All'}
            </button>
          ))}
        </div>
      )}

      {/* Main Content Area */}
      <main className="workspace">
        {selectedIssue ? (
          <Detail
            issue={selectedIssue}
            session={session}
            isAdmin={isAdmin}
            onBack={() => setSelectedId(null)}
            onRefresh={load}
          />
        ) : view === 'new' ? (
          <NewReport session={session} onDone={() => setView('dash')} />
        ) : navTab === 'settings' ? (
          <SettingsView session={session} role={role} onBack={() => handleNav('dashboard')} />
        ) : (
          <>
            {/* Desktop Top Search & Action Bar */}
            <div className="topbar">
              <div className="search-box">
                <span>🔍</span>
                <input
                  placeholder="Search issues, locations..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>

              <select
                className="filter-select"
                value={filter}
                onChange={(e) => setFilter(e.target.value as 'all' | Category | 'mine')}
              >
                <option value="all">Filter: All Issues</option>
                <option value="maintenance">Maintenance Only</option>
                <option value="security">Security Only</option>
                <option value="mine">My Reports</option>
              </select>

              <button className="btn primary" onClick={() => setView('new')}>
                + New Report
              </button>
            </div>

            {/* Dashboard Map + Platform Activity + Right Issue Feed */}
            <div className="dash-grid">
              <div className="center-col">
                <div className="map-card">
                  <span className="map-badge">Map</span>
                  <MapView issues={shown} onSelect={(i) => setSelectedId(i.id)} />
                  <button className="btn primary fab-mobile" onClick={() => setView('new')}>
                    + Report Issue
                  </button>
                </div>

                <div className="activity-card">
                  <h3>Platform Activity</h3>
                  <div className="activity-stats">
                    <div className="stat-box">
                      <span>Total Reports</span>
                      <b>{issues.length}</b>
                    </div>
                    <div className="stat-box">
                      <span>Resolved</span>
                      <b>{resolvedCount}</b>
                    </div>
                    <div className="stat-box">
                      <span>Active / Open</span>
                      <b>{openCount}</b>
                    </div>
                  </div>
                </div>
              </div>

              <section className="feed-col">
                <div className="feed-head">
                  <h3>{navTab === 'mine' ? 'My Reports' : 'Recent & Nearby Issues'}</h3>
                  <small style={{ color: '#64748b' }}>{shown.length}</small>
                </div>

                {shown.map((issue) => (
                  <IssueCard
                    key={issue.id}
                    issue={issue}
                    onSelect={() => setSelectedId(issue.id)}
                  />
                ))}

                {!shown.length && <p className="muted">No issues match your filter.</p>}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
