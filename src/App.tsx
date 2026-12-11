import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
type Category = 'maintenance' | 'security'
type Severity = 'low' | 'medium' | 'high'
type Status = 'reported' | 'verified' | 'dispatched' | 'resolved'
type NavTab = 'dashboard' | 'mine' | 'map' | 'settings'

type Issue = {
  id: string
  reporter: string
  category: Category
  title: string
  description: string
  severity: Severity
  status: Status
  lat: number
  lng: number
  image_url: string | null
  ai_summary: string | null
  ai_confidence: number | null
  created_at: string
}

const STEPS: Status[] = ['reported', 'verified', 'dispatched', 'resolved']

const ago = (d: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000))
  return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`
}

const displayNameFromEmail = (email?: string) => {
  if (!email) return 'Neighbor'
  const raw = email.split('@')[0]
  return raw.charAt(0).toUpperCase() + raw.slice(1)
}

const pinIcon = (cls: string, html: string) =>
  L.divIcon({ className: `pin ${cls}`, html, iconSize: [32, 32] })
function SettingsView({
  session,
  role,
  onBack,
}: {
  session: Session
  role: string
  onBack: () => void
}) {
  const [displayName, setDisplayName] = useState(
    () => localStorage.getItem('fixflow_display_name') || displayNameFromEmail(session.user.email)
  )
  const [defaultMapLayer, setDefaultMapLayer] = useState<'satellite' | 'street'>(
    () => (localStorage.getItem('fixflow_map_layer') as 'satellite' | 'street') || 'satellite'
  )
  const [autoGpsOnCamera, setAutoGpsOnCamera] = useState(
    () => localStorage.getItem('fixflow_auto_gps') !== 'false'
  )
  const [aiSafetyAdvice, setAiSafetyAdvice] = useState(
    () => localStorage.getItem('fixflow_ai_advice') !== 'false'
  )
  const [alertRadius, setAlertRadius] = useState(
    () => localStorage.getItem('fixflow_alert_radius') || '5'
  )
  const [msg, setMsg] = useState('')
  const [sendingReset, setSendingReset] = useState(false)

  const savePreferences = (e: React.FormEvent) => {
    e.preventDefault()
    localStorage.setItem('fixflow_display_name', displayName.trim())
    localStorage.setItem('fixflow_map_layer', defaultMapLayer)
    localStorage.setItem('fixflow_auto_gps', String(autoGpsOnCamera))
    localStorage.setItem('fixflow_ai_advice', String(aiSafetyAdvice))
    localStorage.setItem('fixflow_alert_radius', alertRadius)
    setMsg('Preferences saved.')
  }

  const sendPasswordReset = async () => {
    if (!session.user.email) return
    setSendingReset(true)
    setMsg('')
    const { error } = await supabase.auth.resetPasswordForEmail(session.user.email)
    setSendingReset(false)
    setMsg(error ? error.message : `Password reset link sent to ${session.user.email}.`)
  }

  return (
    <div className="subview-wrap">
      <form className="panel-card" onSubmit={savePreferences}>
        <div className="panel-header">
          <button type="button" className="btn" onClick={onBack}>
            ← Back
          </button>
          <h2>Account &amp; Settings</h2>
          <span className={'badge ' + (role === 'admin' ? 'verified' : 'resolved')}>
            {role}
          </span>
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
          <button
            type="button"
            className="btn"
            disabled={sendingReset}
            onClick={sendPasswordReset}
          >
            {sendingReset ? 'Sending…' : 'Reset Password'}
          </button>
          <button
            type="button"
            className="btn danger-btn"
            onClick={() => supabase.auth.signOut()}
          >
            Sign Out
          </button>
        </div>
      </form>
    </div>
  )
}

function MapView({
  issues,
  onSelect,
  onPick,
  picked,
  centerOnUserTrigger = 0,
}: {
  issues: Issue[]
  onSelect?: (i: Issue) => void
  onPick?: (lat: number, lng: number) => void
  picked?: [number, number] | null
  centerOnUserTrigger?: number
}) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const satelliteLayer = useRef<L.TileLayer | null>(null)
  const streetLayer = useRef<L.TileLayer | null>(null)
  const layer = useRef(L.layerGroup())
  const pin = useRef<L.Marker | null>(null)
  const userMarker = useRef<L.CircleMarker | null>(null)
  const userAccuracy = useRef<L.Circle | null>(null)
  const lastCoords = useRef<[number, number] | null>(null)
  const hasInitialPan = useRef(false)
  const onPickRef = useRef(onPick)
  const onSelectRef = useRef(onSelect)

  const [mapStyle, setMapStyle] = useState<'satellite' | 'street'>('satellite')

  useEffect(() => {
    onPickRef.current = onPick
    onSelectRef.current = onSelect
  }, [onPick, onSelect])

  useEffect(() => {
    if (!el.current) return
    const m = L.map(el.current).setView([9.0765, 7.3986], 13)
    map.current = m

    const sat = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics',
        maxZoom: 19,
      }
    )

    const street = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    })

    satelliteLayer.current = sat
    streetLayer.current = street

    // Default to Satellite imagery
    sat.addTo(m)
    layer.current.addTo(m)

    if (onPickRef.current) {
      m.on('click', (e) => onPickRef.current?.(e.latlng.lat, e.latlng.lng))
    }

    let watchId: number | undefined
    if (navigator.geolocation) {
      watchId = navigator.geolocation.watchPosition(
        (p) => {
          if (!map.current) return
          const coords: [number, number] = [p.coords.latitude, p.coords.longitude]
          const accuracy = Math.max(15, p.coords.accuracy || 30)
          lastCoords.current = coords

          if (!userMarker.current) {
            userMarker.current = L.circleMarker(coords, {
              radius: 8,
              fillColor: '#2f80ff',
              color: '#ffffff',
              weight: 2.5,
              opacity: 1,
              fillOpacity: 1,
            }).addTo(map.current)
          } else {
            userMarker.current.setLatLng(coords)
          }

          if (!userAccuracy.current) {
            userAccuracy.current = L.circle(coords, {
              radius: accuracy,
              color: '#2f80ff',
              fillColor: '#2f80ff',
              fillOpacity: 0.14,
              weight: 1,
            }).addTo(map.current)
          } else {
            userAccuracy.current.setLatLng(coords).setRadius(accuracy)
          }

          if (!hasInitialPan.current) {
            hasInitialPan.current = true
            map.current.setView(coords, 15)
          }
        },
        () => {
          // Keep default coordinates if location permission is denied or unavailable
        },
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
      )
    }

    return () => {
      if (watchId !== undefined && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId)
      }
      m.remove()
      map.current = null
      satelliteLayer.current = null
      streetLayer.current = null
      userMarker.current = null
      userAccuracy.current = null
    }
  }, [])

  // Swap tile layers whenever user toggles between Satellite and Street
  useEffect(() => {
    const m = map.current
    const sat = satelliteLayer.current
    const street = streetLayer.current
    if (!m || !sat || !street) return

    if (mapStyle === 'satellite') {
      if (m.hasLayer(street)) m.removeLayer(street)
      if (!m.hasLayer(sat)) sat.addTo(m)
    } else {
      if (m.hasLayer(sat)) m.removeLayer(sat)
      if (!m.hasLayer(street)) street.addTo(m)
    }
  }, [mapStyle])

  useEffect(() => {
    if (!centerOnUserTrigger || !map.current) return
    if (lastCoords.current) {
      map.current.setView(lastCoords.current, 16)
    }
  }, [centerOnUserTrigger])

  useEffect(() => {
    layer.current.clearLayers()
    issues.forEach((i) => {
      L.marker([i.lat, i.lng], {
        icon: pinIcon(`${i.category} ${i.status}`, i.category === 'security' ? '🛡' : '⚠'),
      })
        .on('click', () => onSelectRef.current?.(i))
        .addTo(layer.current)
    })
  }, [issues])

  useEffect(() => {
    if (!map.current) return
    pin.current?.remove()
    pin.current = null
    if (picked) {
      pin.current = L.marker(picked, { icon: pinIcon('picked', '📍') }).addTo(map.current)
    }
  }, [picked])

  return (
    <div className="map-shell">
      <div ref={el} className="map" />
      <div
        className="map-style-toggle"
        role="group"
        aria-label="Map layer switcher"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className={mapStyle === 'satellite' ? 'on' : ''}
          onClick={() => setMapStyle('satellite')}
        >
          🛰 Satellite
        </button>
        <button
          type="button"
          className={mapStyle === 'street' ? 'on' : ''}
          onClick={() => setMapStyle('street')}
        >
          🗺 Street
        </button>
      </div>
    </div>
  )
}

function Auth() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSignUp, setIsSignUp] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg('')

    const { error } = isSignUp
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password })

    setBusy(false)
    if (error) {
      setMsg(error.message)
    } else if (isSignUp) {
      setMsg('Check your email for a confirmation link, or sign in.')
    }
  }

  return (
    <div
      className="auth-wrap"
      style={{ '--auth-logo': `url(assets/logo.png)` } as React.CSSProperties}
    >
      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-brand" style={{ justifyContent: 'center' }}>
          <img src="assets/logo.png" alt="FixFlow Logo" style={{ height: 200, width: 'auto' }} />
        </div>
        <p className="muted" style={{ marginBottom: '1rem' }}>
          {isSignUp ? 'Create an account to report local issues' : 'Sign in to your workspace'}
        </p>

        <label className="field">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </label>

        <label className="field">
          Password
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </label>

        {msg && <p className="msg">{msg}</p>}

        <button className="btn primary full" disabled={busy} type="submit" style={{ marginTop: '0.85rem' }}>
          {busy ? 'Please wait…' : isSignUp ? 'Create Account' : 'Sign In'}
        </button>

        <button
          type="button"
          className="btn full"
          style={{ marginTop: '0.55rem' }}
          onClick={() => {
            setIsSignUp((v) => !v)
            setMsg('')
          }}
        >
          {isSignUp ? 'Already have an account? Sign In' : 'Need an account? Sign Up'}
        </button>
      </form>
    </div>
  )
}

function NewReport({ session, onDone }: { session: Session; onDone: () => void }) {
  const [category, setCategory] = useState<Category>('maintenance')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [severity, setSeverity] = useState<Severity>('medium')
  const [file, setFile] = useState<File | null>(null)
  const [pos, setPos] = useState<[number, number] | null>(null)
  const [locating, setLocating] = useState(false)
  const [centerTrigger, setCenterTrigger] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const handlePick = useCallback((lat: number, lng: number) => {
    setPos([lat, lng])
    setErr('')
  }, [])

  const useCurrentLocation = useCallback((silentIfDenied = false) => {
    if (!navigator.geolocation) {
      if (!silentIfDenied) {
        setErr('Geolocation is not supported on this device/browser.')
      }
      return
    }
    setLocating(true)
    if (!silentIfDenied) setErr('')

    navigator.geolocation.getCurrentPosition(
      (p) => {
        const coords: [number, number] = [p.coords.latitude, p.coords.longitude]
        setPos(coords)
        setCenterTrigger((n) => n + 1)
        setLocating(false)
      },
      (geoErr) => {
        setLocating(false)
        if (!silentIfDenied) {
          setErr(geoErr.message || 'Unable to get your current location. Check location permissions.')
        }
      },
      { enableHighAccuracy: true, timeout: 12000 }
    )
  }, [])

  const handleFileChange = (selected: File | null, fromCamera: boolean) => {
    setFile(selected)
    if (selected && fromCamera) {
      useCurrentLocation(false)
    }
  }

  const submit = async () => {
    if (!title.trim() || !pos) {
      return setErr('Add a title and pick a location on the map or use your current location.')
    }
    if (category === 'security' && !file && !description.trim()) {
      return setErr('Add a description (or a photo) so safety guidance can be tailored to your situation.')
    }

    setBusy(true)
    setErr('')

    let image_url: string | null = null
    if (file) {
      const path = `${session.user.id}/${Date.now()}-${file.name.replace(/\s+/g, '_')}`
      const up = await supabase.storage.from('issue-images').upload(path, file)
      if (up.error) {
        setBusy(false)
        return setErr(up.error.message)
      }
      image_url = supabase.storage.from('issue-images').getPublicUrl(path).data.publicUrl
    }

    const { data, error } = await supabase
      .from('issues')
      .insert({
        reporter: session.user.id,
        category,
        title: title.trim(),
        description: description.trim(),
        severity,
        lat: pos[0],
        lng: pos[1],
        image_url,
      })
      .select()
      .single()

    if (error) {
      setBusy(false)
      return setErr(error.message)
    }

    if (data?.id && (image_url || category === 'security')) {
      supabase.functions.invoke('analyze-image', { body: { issue_id: data.id } }).catch((e) => {
        console.warn('AI analysis failed:', e)
      })
    }

    onDone()
  }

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
                setCategory(c)
                setErr('')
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
              handleFileChange(e.target.files?.[0] ?? null, true)
              e.target.value = ''
            }}
          />

          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              handleFileChange(e.target.files?.[0] ?? null, false)
              e.target.value = ''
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
                  setFile(null)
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
              {pos ? `${pos[0].toFixed(5)}, ${pos[1].toFixed(5)}` : 'Tap map or use current location'}
            </small>
          </span>
          <button type="button" className="btn" disabled={locating} onClick={() => useCurrentLocation(false)}>
            {locating ? 'Locating…' : '📍 Use Current Location'}
          </button>
        </div>

        <MapView
          issues={[]}
          onPick={handlePick}
          picked={pos}
          centerOnUserTrigger={centerTrigger}
        />

        <label className="field">Severity</label>
        <div className="seg">
          {(['low', 'medium', 'high'] as const).map((s) => (
            <button key={s} type="button" className={severity === s ? 'on' : ''} onClick={() => setSeverity(s)}>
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
  )
}

function Detail({
  issue,
  session,
  isAdmin,
  onBack,
  onRefresh,
}: {
  issue: Issue
  session: Session
  isAdmin: boolean
  onBack: () => void
  onRefresh: () => Promise<void>
}) {
  const [updatingStatus, setUpdatingStatus] = useState<Status | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')

  // Upvotes & Comments state
  const [upvoteCount, setUpvoteCount] = useState(0)
  const [hasUpvoted, setHasUpvoted] = useState(false)
  const [togglingVote, setTogglingVote] = useState(false)
  const [comments, setComments] = useState<
    { id: string; author_email: string | null; body: string; created_at: string; user_id: string }[]
  >([])
  const [commentText, setCommentText] = useState('')
  const [postingComment, setPostingComment] = useState(false)

  // Poll for AI summary if still generating
  useEffect(() => {
    if (issue.ai_summary) return
    const timer = setInterval(() => {
      onRefresh()
    }, 3000)
    return () => clearInterval(timer)
  }, [issue.ai_summary, onRefresh])

  // Load upvotes and comments
  const loadSocial = useCallback(async () => {
    const [{ data: votes }, { data: comms }] = await Promise.all([
      supabase.from('issue_upvotes').select('user_id').eq('issue_id', issue.id),
      supabase
        .from('issue_comments')
        .select('*')
        .eq('issue_id', issue.id)
        .order('created_at', { ascending: true }),
    ])

    const voteList = votes ?? []
    setUpvoteCount(voteList.length)
    setHasUpvoted(voteList.some((v) => v.user_id === session.user.id))
    setComments(comms ?? [])
  }, [issue.id, session.user.id])

  useEffect(() => {
    loadSocial()
  }, [loadSocial])

  // Realtime updates for upvotes & comments on this issue
  useEffect(() => {
    const channel = supabase
      .channel(`issue-social-${issue.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'issue_comments', filter: `issue_id=eq.${issue.id}` },
        () => loadSocial()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'issue_upvotes', filter: `issue_id=eq.${issue.id}` },
        () => loadSocial()
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [issue.id, loadSocial])

  const toggleUpvote = async () => {
    if (togglingVote) return
    setTogglingVote(true)

    if (hasUpvoted) {
      await supabase
        .from('issue_upvotes')
        .delete()
        .eq('issue_id', issue.id)
        .eq('user_id', session.user.id)
    } else {
      await supabase
        .from('issue_upvotes')
        .insert({ issue_id: issue.id, user_id: session.user.id })
    }

    setTogglingVote(false)
    loadSocial()
  }

  const postComment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!commentText.trim() || postingComment) return
    setPostingComment(true)

    await supabase.from('issue_comments').insert({
      issue_id: issue.id,
      user_id: session.user.id,
      author_email: session.user.email ?? 'Citizen',
      body: commentText.trim(),
    })

    setCommentText('')
    setPostingComment(false)
    loadSocial()
  }

  const setIssueStatus = async (next: Status) => {
    if (updatingStatus || deleting || issue.status === next) return
    setUpdatingStatus(next)
    setStatusMsg('')

    const { data, error } = await supabase
      .from('issues')
      .update({ status: next })
      .eq('id', issue.id)
      .select('id, status')
      .single()

    setUpdatingStatus(null)
    if (error || !data) {
      setStatusMsg(error?.message ?? 'Update blocked by database policy (0 rows updated).')
      return
    }

    setStatusMsg(`Status updated to ${data.status}.`)
    await onRefresh()
  }

  const deleteIssue = async () => {
    const confirmed = window.confirm(
      `Delete "${issue.title}"? This action cannot be undone.`
    )
    if (!confirmed) return

    setDeleting(true)
    setStatusMsg('')

    const { data, error } = await supabase
      .from('issues')
      .delete()
      .eq('id', issue.id)
      .select('id')
      .single()

    setDeleting(false)
    if (error || !data) {
      setStatusMsg(error?.message ?? 'Delete blocked by database policy (0 rows deleted).')
      return
    }

    await onRefresh()
    onBack()
  }

  const stepIndex = STEPS.indexOf(issue.status)
  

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

        {issue.image_url && (
          <img className="preview" src={issue.image_url} alt={issue.title} />
        )}

        {issue.description && (
          <p style={{ marginTop: '0.9rem', lineHeight: 1.55 }}>{issue.description}</p>
        )}

        <p className="muted" style={{ marginTop: '0.75rem', fontSize: '0.84rem' }}>
          📍 {issue.lat.toFixed(5)}, {issue.lng.toFixed(5)}
        </p>

        {/* Upvote Bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginTop: '1rem' }}>
          <button
            type="button"
            className={'btn' + (hasUpvoted ? ' primary' : '')}
            disabled={togglingVote}
            onClick={toggleUpvote}
          >
            ▲ {hasUpvoted ? 'Upvoted' : 'Upvote'} ({upvoteCount})
          </button>
          <small className="muted">
            {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
          </small>
        </div>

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
        <div style={{ marginTop: '1.15rem', paddingTop: '0.95rem', borderTop: '1px solid var(--navy-line)' }}>
          <h3 style={{ fontSize: '0.95rem', marginBottom: '0.6rem' }}>
            Community Updates &amp; Comments
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.75rem' }}>
            {comments.map((c) => (
              <div
                key={c.id}
                style={{
                  background: 'var(--navy-900)',
                  border: '1px solid var(--navy-line)',
                  borderRadius: 10,
                  padding: '0.6rem 0.75rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                  <b>{displayNameFromEmail(c.author_email ?? undefined)}</b>
                  <span className="muted">{ago(c.created_at)}</span>
                </div>
                <p style={{ fontSize: '0.85rem', marginTop: '0.25rem', lineHeight: 1.45 }}>{c.body}</p>
              </div>
            ))}
            {!comments.length && (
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
          <div style={{ marginTop: '1.15rem', paddingTop: '0.95rem', borderTop: '1px solid var(--navy-line)' }}>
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
  )
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [role, setRole] = useState<string>('user')
  const [issues, setIssues] = useState<Issue[]>([])
  const [view, setView] = useState<'dash' | 'new'>('dash')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const [navTab, setNavTab] = useState<NavTab>('dashboard')
  const [filter, setFilter] = useState<'all' | Category | 'mine'>('all')
  const [q, setQ] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session?.user?.id) {
      setRole('user')
      return
    }
    supabase
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .single()
      .then(({ data, error }) => {
        if (error) {
          console.warn('Could not load profile role:', error.message)
          setRole('user')
          return
        }
        setRole(data?.role ?? 'user')
      })
  }, [session?.user?.id])

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('issues').select('*').order('created_at', { ascending: false })
    if (error) {
      console.error('Failed to load issues:', error.message)
      return
    }
    setIssues((data as Issue[]) ?? [])
  }, [])

  useEffect(() => {
    if (session) load()
  }, [session, view, load])

  const selectedIssue = useMemo(
    () => (selectedId ? issues.find((i) => i.id === selectedId) ?? null : null),
    [issues, selectedId]
  )

  useEffect(() => {
    if (!session) return
    const channel = supabase
      .channel('fixflow-live-issues')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'issues' },
        () => {
          load()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [session, load])

  const shown = useMemo(
    () =>
      issues.filter((i) => {
        const matchesTab = navTab === 'mine' ? i.reporter === session?.user.id : true
        const matchesFilter =
          filter === 'all' ||
          (filter === 'mine' ? i.reporter === session?.user.id : i.category === filter)
        const matchesQuery = `${i.title} ${i.description}`.toLowerCase().includes(q.toLowerCase())
        return matchesTab && matchesFilter && matchesQuery
      }),
    [issues, navTab, filter, q, session?.user.id]
  )

  const resolvedCount = useMemo(
    () => issues.filter((i) => i.status === 'resolved').length,
    [issues]
  )

  const openCount = useMemo(
    () => issues.filter((i) => i.status !== 'resolved').length,
    [issues]
  )

  if (!ready) return null
  if (!session) return <Auth />

  const isAdmin = role === 'admin'
  const userName = displayNameFromEmail(session.user.email)
  const userInitial = userName.charAt(0).toUpperCase()

  const handleNav = (tab: NavTab) => {
    setNavTab(tab)
    setSelectedId(null)
    setView('dash')
    if (tab === 'mine') setFilter('mine')
    else if (filter === 'mine') setFilter('all')
  }

  return (
    <div className="shell">
      {/* Desktop Left Navigation Sidebar */}
      <aside className="sidebar">
       <div className="sidebar-brand" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <img src="assets/logo.png" alt="FixFlow Logo" style={{ height: '100px', width: 'auto' }} />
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
          <button className="logout-mini" onClick={() => supabase.auth.signOut()}>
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
          onClick={() => supabase.auth.signOut()}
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
            <button key={f} className={'chip' + (filter === f ? ' on' : '')} onClick={() => setFilter(f)}>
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
          <SettingsView
            session={session}
            role={role}
            onBack={() => handleNav('dashboard')}
          />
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

                {shown.map((i) => (
                  <button key={i.id} className="issue-card" onClick={() => setSelectedId(i.id)}>
                    {i.image_url ? (
                      <img className="issue-thumb" src={i.image_url} alt={i.title} />
                    ) : null}
                    <span className={'issue-thumb-fallback ' + i.category}>
                      {i.category === 'security' ? '🛡' : '⚠'}
                    </span>

                    <div className="issue-body">
                      <span className="issue-title">{i.title}</span>
                      <span className="issue-sub">
                        {i.description || `${i.lat.toFixed(4)}, ${i.lng.toFixed(4)}`}
                      </span>
                      <div className="badge-row">
                        <span className={'badge ' + i.status}>{i.status}</span>
                        <span className={'badge sev-' + i.severity}>{i.severity}</span>
                      </div>
                    </div>

                    <small className="issue-time">{ago(i.created_at)}</small>
                  </button>
                ))}

                {!shown.length && <p className="muted">No issues match your filter.</p>}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  )
}