import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faLocationDot } from '@fortawesome/free-solid-svg-icons';
import { createIssue } from '../services/issueService';
import type { Category, Severity } from '../types/issue';
import { MapView } from './MapView';

export function NewReport({ session, onDone }: { session: Session; onDone: () => void }) {
  const [category, setCategory] = useState<Category>('maintenance');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<Severity>('medium');
  const [file, setFile] = useState<File | null>(null);
  const [pos, setPos] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [centerTrigger, setCenterTrigger] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handlePick = useCallback((lat: number, lng: number) => {
    setPos([lat, lng]);
    setErr('');
  }, []);

  const useCurrentLocation = useCallback((silentIfDenied = false) => {
    if (!navigator.geolocation) {
      if (!silentIfDenied) {
        setErr('Geolocation is not supported on this device/browser.');
      }
      return;
    }
    setLocating(true);
    if (!silentIfDenied) setErr('');

    navigator.geolocation.getCurrentPosition(
      (p) => {
        const coords: [number, number] = [p.coords.latitude, p.coords.longitude];
        setPos(coords);
        setCenterTrigger((n) => n + 1);
        setLocating(false);
      },
      (geoErr) => {
        setLocating(false);
        if (!silentIfDenied) {
          setErr(
            geoErr.message || 'Unable to get your current location. Check location permissions.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }, []);

  const handleFileChange = (selected: File | null, fromCamera: boolean) => {
    setFile(selected);
    if (selected && fromCamera) {
      useCurrentLocation(false);
    }
  };

  const submit = async () => {
    if (!title.trim() || !pos) {
      return setErr('Add a title and pick a location on the map or use your current location.');
    }
    if (category === 'security' && !file && !description.trim()) {
      return setErr(
        'Add a description (or a photo) so safety guidance can be tailored to your situation.'
      );
    }

    setBusy(true);
    setErr('');

    try {
      await createIssue({
        reporter: session.user.id,
        category,
        title: title.trim(),
        description: description.trim(),
        severity,
        lat: pos[0],
        lng: pos[1],
        file,
      });
    } catch (error) {
      setBusy(false);
      return setErr(error instanceof Error ? error.message : 'Failed to submit report.');
    }
    setBusy(false);
    onDone();
  };

  return (
    <div className="subview-wrap">
      <div className="panel-card">
        <div className="panel-header">
          <button className="btn" onClick={onDone}>
            ← Back
          </button>
          <h2>New Report</h2>
          <span style={{ width: 64 }} />
        </div>

        <div className="seg">
          {(['maintenance', 'security'] as const).map((c) => (
            <button
              key={c}
              type="button"
              className={category === c ? 'on' : ''}
              onClick={() => {
                setCategory(c);
                setErr('');
              }}
            >
              {c === 'security' ? '🛡 Security' : '🔧 Maintenance'}
            </button>
          ))}
        </div>

        <div className="field">
          <span>{category === 'security' ? 'Photo (Optional)' : 'Photo'}</span>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={(e) => {
              handleFileChange(e.target.files?.[0] ?? null, true);
              e.target.value = '';
            }}
          />

          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              handleFileChange(e.target.files?.[0] ?? null, false);
              e.target.value = '';
            }}
          />

          <div className="photo-actions">
            <button type="button" className="btn" onClick={() => cameraInputRef.current?.click()}>
              📷 Take Photo
            </button>
            <button type="button" className="btn" onClick={() => galleryInputRef.current?.click()}>
              🖼 Gallery
            </button>
            {file && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setFile(null);
                }}
              >
                ✕ Remove
              </button>
            )}
          </div>
          {file && <small className="muted">Selected: {file.name}</small>}
        </div>

        {previewUrl && <img className="preview" src={previewUrl} alt="Selected issue preview" />}

        <label className="field">
          Title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Deep pothole near crosswalk"
          />
        </label>

        <label className="field">
          {category === 'security' ? 'Description (Helps tailor safety advice)' : 'Description'}
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what happened and any immediate hazards…"
          />
        </label>

        <div className="loc-header">
          <span style={{ fontWeight: 600, fontSize: '0.82rem' }}>
            Location{' '}
            <small className="muted">
              {pos
                ? `${pos[0].toFixed(5)}, ${pos[1].toFixed(5)}`
                : 'Tap map or use current location'}
            </small>
          </span>
          <button
            type="button"
            className="btn"
            disabled={locating}
            onClick={() => useCurrentLocation(false)}
          >
            {locating ? (
              'Locating…'
            ) : (
              <>
                <FontAwesomeIcon icon={faLocationDot} style={{ marginRight: '0.45rem' }} />
                Use Current Location
              </>
            )}
          </button>
        </div>

        <MapView issues={[]} onPick={handlePick} picked={pos} centerOnUserTrigger={centerTrigger} />

        <label className="field">Severity</label>
        <div className="seg">
          {(['low', 'medium', 'high'] as const).map((s) => (
            <button
              key={s}
              type="button"
              className={severity === s ? 'on' : ''}
              onClick={() => setSeverity(s)}
            >
              {s}
            </button>
          ))}
        </div>

        {err && <p className="msg">{err}</p>}
        <button className="btn primary full" disabled={busy} onClick={submit}>
          {busy ? 'Submitting…' : 'Submit Report'}
        </button>
      </div>
    </div>
  );
}
