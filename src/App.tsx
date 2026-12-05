import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

type Category = 'maintenance' | 'security'
type Severity = 'low' | 'medium' | 'high'
type Status = 'reported' | 'verified' | 'dispatched' | 'resolved'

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

const pinIcon = (cls: string, html: string) =>
  L.divIcon({ className: `pin ${cls}`, html, iconSize: [32, 32] })

function MapView({
  issues,
  onSelect,
  onPick,
  picked,
}: {
  issues: Issue[]
  onSelect?: (i: Issue) => void
  onPick?: (lat: number, lng: number) => void
  picked?: [number, number] | null
}) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef(L.layerGroup())
  const pin = useRef<L.Marker | null>(null)
  const onPickRef = useRef(onPick)
  const onSelectRef = useRef(onSelect)

  useEffect(() => {
    onPickRef.current = onPick
    onSelectRef.current = onSelect
  }, [onPick, onSelect])

  useEffect(() => {
    if (!el.current) return
    const m = L.map(el.current).setView([9.0765, 7.3986], 13)
    map.current = m

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
    }).addTo(m)

    layer.current.addTo(m)

    if (onPickRef.current) {
      m.on('click', (e) => onPickRef.current?.(e.latlng.lat, e.latlng.lng))
    }

    navigator.geolocation?.getCurrentPosition(
      (p) => m.setView([p.coords.latitude, p.coords.longitude], 15),
      () => {
        // Fallback silently to default coordinates if permission denied or insecure context
      }
    )

    return () => {
      m.remove()
      map.current = null
    }
  }, [])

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

  return <div ref={el} className="map" />
}

function Auth() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const go = async () => {
    setBusy(true)
    setMsg('')
    const { error } =
      mode === 'in'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password })
    setBusy(false)
    setMsg(error ? error.message : mode === 'up' ? 'Check your email to confirm your account.' : '')
  }

  return (
    <div className="auth card">
      <h1>📍 FixFlow</h1>
      <p className="muted">Report community issues. Keep our neighborhood safe & maintained.</p>
      <label>
        Email
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" />
      </label>
      <label>
        Password
        <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" />
      </label>
      <button className="btn primary" disabled={busy} onClick={go}>
        {busy ? 'Please wait…' : mode === 'in' ? 'Sign In' : 'Sign Up'}
      </button>
      <div className="or">or</div>
      <button className="btn" onClick={() => supabase.auth.signInWithOAuth({ provider: 'apple' })}>
        Continue with Apple
      </button>
      {msg && <p className="msg">{msg}</p>}
      <p className="muted">
        {mode === 'in' ? "Don't have an account?" : 'Already have one?'}{' '}
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault()
            setMode(mode === 'in' ? 'up' : 'in')
            setMsg('')
          }}
        >
          {mode === 'in' ? 'Sign Up' : 'Sign In'}
        </a>
      </p>
    </div>
  )
}

function Dashboard({
  session,
  issues,
  onNew,
  onSelect,
}: {
  session: Session
  issues: Issue[]
  onNew: () => void
  onSelect: (i: Issue) => void
}) {
  const [filter, setFilter] = useState<'all' | Category | 'mine'>('all')
  const [q, setQ] = useState('')

  const shown = useMemo(
    () =>
      issues.filter(
        (i) =>
          (filter === 'all' || (filter === 'mine' ? i.reporter === session.user.id : i.category === filter)) &&
          `${i.title} ${i.description}`.toLowerCase().includes(q.toLowerCase())
      ),
    [issues, filter, q, session.user.id]
  )

  return (
    <>
      <header className="top">
        <b>📍 FixFlow</b>
        <input
          className="search"
          placeholder="Search issues, locations..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <span className="muted">{session.user.email}</span>
        <button className="btn" onClick={() => supabase.auth.signOut()}>
          Logout
        </button>
      </header>

      <div className="chips">
        {(['all', 'maintenance', 'security', 'mine'] as const).map((f) => (
          <button key={f} className={'chip' + (filter === f ? ' on' : '')} onClick={() => setFilter(f)}>
            {f === 'mine' ? 'My Reports' : f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      <div className="grid">
        <div className="mapwrap">
          <MapView issues={shown} onSelect={onSelect} />
          <button className="btn primary fab" onClick={onNew}>
            + Report Issue
          </button>
        </div>

        <aside>
          <div className="stats card">
            <div>
              <span>Total Reports</span>
              <b>{issues.length}</b>
            </div>
            <div>
              <span>Resolved</span>
              <b>{issues.filter((i) => i.status === 'resolved').length}</b>
            </div>
          </div>

          <h3>Nearby Issues</h3>
          {shown.map((i) => (
            <button key={i.id} className="row card" onClick={() => onSelect(i)}>
              <span className={'dot ' + i.category}>{i.category === 'security' ? '🛡' : '⚠'}</span>
              <span>
                <b>{i.title}</b>
                <br />
                <small className={'badge ' + i.status}>{i.status}</small>
              </span>
              <small className="muted">{ago(i.created_at)}</small>
            </button>
          ))}
          {!shown.length && <p className="muted">No issues yet.</p>}
        </aside>
      </div>
    </>
  )
}

function NewReport({ session, onDone }: { session: Session; onDone: () => void }) {
  const [category, setCategory] = useState<Category>('maintenance')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [severity, setSeverity] = useState<Severity>('medium')
  const [file, setFile] = useState<File | null>(null)
  const [pos, setPos] = useState<[number, number] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const handlePick = useCallback((lat: number, lng: number) => {
    setPos([lat, lng])
  }, [])

  const submit = async () => {
    if (!title.trim() || !pos) {
      return setErr('Add a title and tap the map to set the location.')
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
    <div className="form card">
      <button className="btn" onClick={onDone}>
        ← Back
      </button>
      <h2>New Report</h2>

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

      <label>
        {category === 'security' ? 'Photo (Optional)' : 'Photo'}
        <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      {previewUrl && <img className="preview" src={previewUrl} alt="Selected issue preview" />}

      <label>
        Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>

      <label>
        {category === 'security' ? 'Description (Helps tailor safety advice)' : 'Description'}
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>

      <label>
        Location{' '}
        {pos && (
          <small className="muted">
            {pos[0].toFixed(5)}, {pos[1].toFixed(5)}
          </small>
        )}
      </label>
      <MapView issues={[]} onPick={handlePick} picked={pos} />

      <div className="seg">
        {(['low', 'medium', 'high'] as const).map((s) => (
          <button key={s} type="button" className={severity === s ? 'on' : ''} onClick={() => setSeverity(s)}>
            {s}
          </button>
        ))}
      </div>

      {err && <p className="msg">{err}</p>}
      <button className="btn primary" disabled={busy} onClick={submit}>
        {busy ? 'Submitting…' : 'Submit Report'}
      </button>
    </div>
  )
}

function Detail({ issue, onBack, onRefresh }: { issue: Issue; onBack: () => void; onRefresh: () => void }) {
  const step = STEPS.indexOf(issue.status)
  const isSecurity = issue.category === 'security'
  const shouldAnalyze = Boolean(issue.image_url) || isSecurity

  useEffect(() => {
    if (!shouldAnalyze || issue.ai_summary) return
    const timer = setInterval(onRefresh, 4000)
    return () => clearInterval(timer)
  }, [shouldAnalyze, issue.ai_summary, onRefresh])

  return (
    <div className="form card">
      <button className="btn" onClick={onBack}>
        ← Back
      </button>
      <h2>{issue.title}</h2>
      <small className={'badge ' + issue.status}>{issue.status}</small>{' '}
      <small className="muted">
        Reported {ago(issue.created_at)} · {issue.severity} severity
      </small>
      {issue.image_url && <img className="preview" src={issue.image_url} alt={issue.title} />}
      {issue.description && <p>{issue.description}</p>}

      {issue.ai_summary ? (
        <div className="ai">
          <b>{isSecurity ? '🛡 Safety Advice for You' : '✦ AI Spatial Insights'}</b>
          <p>
            {issue.ai_summary}
            {issue.ai_confidence != null && ` (confidence ${Math.round(issue.ai_confidence * 100)}%)`}
          </p>
        </div>
      ) : (
        shouldAnalyze && (
          <p className="muted">
            {isSecurity ? 'Generating safety advice…' : 'Analyzing image…'}
          </p>
        )
      )}

      <h3>Timeline / Progress</h3>
      <ul className="timeline">
        {STEPS.map((s, i) => (
          <li key={s} className={i <= step ? 'done' : ''}>
            {s[0].toUpperCase() + s.slice(1)}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [issues, setIssues] = useState<Issue[]>([])
  const [view, setView] = useState<'dash' | 'new'>('dash')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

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

  if (!ready) return null
  if (!session) return <Auth />
  if (selectedIssue) {
    return <Detail issue={selectedIssue} onBack={() => setSelectedId(null)} onRefresh={load} />
  }
  if (view === 'new') {
    return <NewReport session={session} onDone={() => setView('dash')} />
  }
  return <Dashboard session={session} issues={issues} onNew={() => setView('new')} onSelect={(i) => setSelectedId(i.id)} />
}