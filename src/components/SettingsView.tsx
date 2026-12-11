import { useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { displayNameFromEmail } from '../utils/format';
import { sendPasswordReset, signOut } from '../services/authService';

export function SettingsView({
  session,
  role,
  onBack,
}: {
  session: Session;
  role: string;
  onBack: () => void;
}) {
  const [displayName, setDisplayName] = useState(
    () => localStorage.getItem('fixflow_display_name') || displayNameFromEmail(session.user.email)
  );
  const [defaultMapLayer, setDefaultMapLayer] = useState<'satellite' | 'street'>(
    () => (localStorage.getItem('fixflow_map_layer') as 'satellite' | 'street') || 'satellite'
  );
  const [autoGpsOnCamera, setAutoGpsOnCamera] = useState(
    () => localStorage.getItem('fixflow_auto_gps') !== 'false'
  );
  const [aiSafetyAdvice, setAiSafetyAdvice] = useState(
    () => localStorage.getItem('fixflow_ai_advice') !== 'false'
  );
  const [alertRadius, setAlertRadius] = useState(
    () => localStorage.getItem('fixflow_alert_radius') || '5'
  );
  const [msg, setMsg] = useState('');
  const [sendingReset, setSendingReset] = useState(false);

  const savePreferences = (e: FormEvent) => {
    e.preventDefault();
    localStorage.setItem('fixflow_display_name', displayName.trim());
    localStorage.setItem('fixflow_map_layer', defaultMapLayer);
    localStorage.setItem('fixflow_auto_gps', String(autoGpsOnCamera));
    localStorage.setItem('fixflow_ai_advice', String(aiSafetyAdvice));
    localStorage.setItem('fixflow_alert_radius', alertRadius);
    setMsg('Preferences saved.');
  };

  const sendPasswordReset = async () => {
    if (!session.user.email) return;
    setSendingReset(true);
    setMsg('');
    const { error } = await sendPasswordReset(session.user.email);
    setSendingReset(false);
    setMsg(error ? error.message : `Password reset link sent to ${session.user.email}.`);
  };

  return (
    <div className="subview-wrap">
      <form className="panel-card" onSubmit={savePreferences}>
        <div className="panel-header">
          <button type="button" className="btn" onClick={onBack}>
            ← Back
          </button>
          <h2>Account &amp; Settings</h2>
          <span className={'badge ' + (role === 'admin' ? 'verified' : 'resolved')}>{role}</span>
        </div>

        {/* Profile Section */}
        <div className="settings-section">
          <h3>Profile</h3>
          <label className="field">
            Display Name
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
            />
          </label>
          <label className="field">
            Email Address
            <input value={session.user.email ?? ''} disabled />
          </label>
        </div>

        {/* Map & Field Reporting Section */}
        <div className="settings-section">
          <h3>Map &amp; Field Reporting</h3>
          <div className="field">
            <span>Default Map View</span>
            <div className="seg">
              <button
                type="button"
                className={defaultMapLayer === 'satellite' ? 'on' : ''}
                onClick={() => setDefaultMapLayer('satellite')}
              >
                🛰 Satellite
              </button>
              <button
                type="button"
                className={defaultMapLayer === 'street' ? 'on' : ''}
                onClick={() => setDefaultMapLayer('street')}
              >
                🗺 Street
              </button>
            </div>
          </div>

          <label className="toggle-row">
            <div>
              <b>Auto-Capture GPS on Camera</b>
              <small className="muted">Automatically pin your location when taking a photo</small>
            </div>
            <input
              type="checkbox"
              checked={autoGpsOnCamera}
              onChange={(e) => setAutoGpsOnCamera(e.target.checked)}
            />
          </label>

          <label className="toggle-row">
            <div>
              <b>AI Safety &amp; Spatial Insights</b>
              <small className="muted">Generate Gemini safety guidance on new reports</small>
            </div>
            <input
              type="checkbox"
              checked={aiSafetyAdvice}
              onChange={(e) => setAiSafetyAdvice(e.target.checked)}
            />
          </label>

          <div className="field">
            <span>Nearby Issue Alert Radius</span>
            <div className="seg">
              {(['1', '5', '10'] as const).map((km) => (
                <button
                  key={km}
                  type="button"
                  className={alertRadius === km ? 'on' : ''}
                  onClick={() => setAlertRadius(km)}
                >
                  {km} km
                </button>
              ))}
            </div>
          </div>
        </div>

        {msg && <p className="msg">{msg}</p>}

        <div className="settings-actions">
          <button type="submit" className="btn primary">
            Save Preferences
          </button>
          <button type="button" className="btn" disabled={sendingReset} onClick={sendPasswordReset}>
            {sendingReset ? 'Sending…' : 'Reset Password'}
          </button>
          <button type="button" className="btn danger-btn" onClick={() => void signOut()}>
            Sign Out
          </button>
        </div>
      </form>
    </div>
  );
}
