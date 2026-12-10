import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useParams, Link } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import { getIsViewer } from '../lib/roles'
import Header from '../components/Header'
import { ManagerBriefing, CardSheets } from '../components/BriefingPrint'
import {
  DEFAULT_TEMPLATES,
  defaultBriefing,
  guessTemplate,
  buildPosts,
  sectionsOf,
  lines,
} from '../lib/briefingLogic'
import '../briefing.css'

const COMPANY = 'IMPI RMS (Pty) Ltd'
const LOGO_URL = `${import.meta.env.BASE_URL}impi-trio-logo.png`

const PAGE_RULES = {
  brief: '@page { size: A4 portrait; margin: 12mm 14mm; }',
  cards: '@page { size: A4 portrait; margin: 0; }',
}

const defaultTemplatesAsText = () =>
  DEFAULT_TEMPLATES.map((t) => ({ name: t.name, color: t.color, duties: t.duties.join('\n') }))

function isMissingTable(error) {
  if (!error) return false
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /does not exist|could not find the table/i.test(error.message || '')
  )
}

export default function BriefingPack() {
  const { eventId } = useParams()
  const [event, setEvent] = useState(null)
  const [lineItems, setLineItems] = useState([])
  const [slots, setSlots] = useState([])
  const [b, setB] = useState(defaultBriefing())
  const [templates, setTemplates] = useState(defaultTemplatesAsText())
  const [loading, setLoading] = useState(true)
  const [isViewer, setIsViewer] = useState(false)
  const [missingTables, setMissingTables] = useState(false)
  const [status, setStatus] = useState('')
  const [dirty, setDirty] = useState(false)
  const [tplDirty, setTplDirty] = useState(false)
  const [section, setSection] = useState('all')
  const [cardMode, setCardMode] = useState('names')
  const [preview, setPreview] = useState('cards')
  const [printMode, setPrintMode] = useState(null)
  const printRootRef = useRef(null)

  useEffect(() => {
    load()
    getIsViewer().then(setIsViewer)
  }, [eventId])

  async function load() {
    setLoading(true)
    const [{ data: ev }, { data: li }, { data: sl }, brief, tpl] = await Promise.all([
      supabase.from('events').select('*').eq('id', eventId).single(),
      supabase.from('quote_line_items').select('*').eq('event_id', eventId).order('sort_order'),
      supabase.from('posting_slots').select('*').eq('event_id', eventId).order('sort_order'),
      supabase.from('event_briefings').select('*').eq('event_id', eventId).maybeSingle(),
      supabase.from('briefing_role_templates').select('*').order('sort_order'),
    ])
    setEvent(ev)
    setLineItems(li || [])
    setSlots(sl || [])
    if (isMissingTable(brief.error) || isMissingTable(tpl.error)) setMissingTables(true)
    setB({ ...defaultBriefing(), ...(brief.data?.data || {}) })
    if (tpl.data && tpl.data.length) {
      setTemplates(tpl.data.map((t) => ({ name: t.name, color: t.color, duties: t.duties || '' })))
    }
    setDirty(false)
    setTplDirty(false)
    setLoading(false)
  }

  // ---------- auto-save (1.5 s after the last change) ----------
  useEffect(() => {
    if (!dirty || isViewer || missingTables) return
    const t = setTimeout(saveBriefing, 1500)
    return () => clearTimeout(t)
  }, [b, dirty])

  useEffect(() => {
    if (!tplDirty || isViewer || missingTables) return
    const t = setTimeout(saveTemplates, 1500)
    return () => clearTimeout(t)
  }, [templates, tplDirty])

  async function saveBriefing() {
    setStatus('Saving…')
    const { error } = await supabase
      .from('event_briefings')
      .upsert({ event_id: eventId, data: b, updated_at: new Date().toISOString() })
    if (error) {
      setStatus(`Not saved: ${error.message}`)
      if (isMissingTable(error)) setMissingTables(true)
      return
    }
    setDirty(false)
    setStatus('All changes saved')
  }

  async function saveTemplates() {
    setStatus('Saving duty templates…')
    const clean = templates
      .map((t, i) => ({ name: t.name.trim(), color: t.color, duties: t.duties, sort_order: i }))
      .filter((t) => t.name)
    const { error } = await supabase.from('briefing_role_templates').upsert(clean, { onConflict: 'name' })
    if (error) {
      setStatus(`Duty templates not saved: ${error.message}`)
      return
    }
    const { data: existing } = await supabase.from('briefing_role_templates').select('name')
    const keep = new Set(clean.map((t) => t.name))
    const gone = (existing || []).map((r) => r.name).filter((n) => !keep.has(n))
    if (gone.length) await supabase.from('briefing_role_templates').delete().in('name', gone)
    setTplDirty(false)
    setStatus('All changes saved')
  }

  function setField(key, value) {
    setB((prev) => ({ ...prev, [key]: value }))
    setDirty(true)
  }
  function setPostCfg(lineItemId, patch) {
    setB((prev) => ({
      ...prev,
      posts: { ...prev.posts, [lineItemId]: { ...(prev.posts?.[lineItemId] || {}), ...patch } },
    }))
    setDirty(true)
  }
  function setTpl(i, patch) {
    setTemplates((prev) => prev.map((t, k) => (k === i ? { ...t, ...patch } : t)))
    setTplDirty(true)
  }

  // ---------- posts from the posting sheet ----------
  const rawPosts = useMemo(() => buildPosts(lineItems, slots), [lineItems, slots])
  const sections = useMemo(() => sectionsOf(rawPosts), [rawPosts])
  const sectionLabelById = useMemo(() => {
    const m = {}
    sections.forEach((s) => (m[s.id] = s.label))
    return m
  }, [sections])

  const templateByName = useMemo(() => {
    const m = {}
    templates.forEach((t) => (m[t.name] = t))
    return m
  }, [templates])

  const allPosts = useMemo(
    () =>
      rawPosts.map((p, i) => {
        const cfg = b.posts?.[p.lineItemId] || {}
        const tplName = cfg.template || guessTemplate(p.location, p.officerType, p.postingCategory)
        const tpl = templateByName[tplName] || templateByName['General Security'] || templates[0] || {
          name: tplName,
          color: '#555',
          duties: '',
        }
        return {
          ...p,
          include: cfg.include !== false,
          no: cfg.no ?? String(i + 1),
          zone: cfg.zone ?? '',
          sup: cfg.sup ?? '[Supervisor]',
          ch: cfg.ch ?? '[Ch]',
          special: cfg.special ?? '',
          templateName: tpl.name,
          template: { name: tpl.name, color: tpl.color, duties: lines(tpl.duties) },
          sectionText: sectionLabelById[p.sectionId] || '',
        }
      }),
    [rawPosts, b.posts, templateByName, templates, sectionLabelById]
  )

  const printPosts = allPosts.filter((p) => p.include && (section === 'all' || p.sectionId === section))
  const cardCount = printPosts.reduce(
    (a, p) => a + (cardMode === 'post' ? 1 : Math.max(1, p.officers.length)),
    0
  )

  const pack = {
    company: COMPANY,
    logoUrl: LOGO_URL,
    eventName: event?.event_name || 'Event',
    eventDate: event?.event_date || '[Event date]',
    venue: event?.venue || '[Venue]',
    b,
    posts: printPosts,
    cardMode,
  }

  // ---------- printing ----------
  useEffect(() => {
    if (!printMode) return
    const style = document.createElement('style')
    style.textContent = PAGE_RULES[printMode]
    document.head.appendChild(style)
    document.body.classList.add('bp-printing')
    let done = false
    const cleanup = () => {
      if (done) return
      done = true
      style.remove()
      document.body.classList.remove('bp-printing')
      setPrintMode(null)
    }
    window.addEventListener('afterprint', cleanup)
    const imgs = [...(printRootRef.current?.querySelectorAll('img') || [])]
    Promise.all(imgs.map((im) => (im.complete ? null : im.decode().catch(() => null)))).then(() =>
      requestAnimationFrame(() => requestAnimationFrame(() => window.print()))
    )
    return () => window.removeEventListener('afterprint', cleanup)
  }, [printMode])

  if (loading) return <div className="page"><Header title="Briefing Pack" /><p>Loading…</p></div>
  if (!event) return <div className="page"><Header title="Briefing Pack" /><p>Event not found.</p></div>

  const ro = isViewer
  const F = (key, label, opts = {}) => (
    <label className={`bp-field${opts.wide ? ' bp-wide' : ''}`}>
      {label}
      {opts.area ? (
        <textarea
          value={b[key] ?? ''}
          readOnly={ro}
          style={opts.rows ? { minHeight: opts.rows * 18 } : undefined}
          onChange={(e) => setField(key, e.target.value)}
        />
      ) : (
        <input value={b[key] ?? ''} readOnly={ro} onChange={(e) => setField(key, e.target.value)} />
      )}
    </label>
  )

  let lastSection = null

  return (
    <div className="page">
      <Header title={`Briefing Pack — ${event.event_name}`} />

      <div className="bp-toolbar">
        <Link to="/">← Back to Events</Link>
        <Link to={`/events/${eventId}/posting-sheet`}>Posting Sheet</Link>
        <span style={{ flex: 1 }} />
        <label>
          Print for{' '}
          <select value={section} onChange={(e) => setSection(e.target.value)}>
            <option value="all">All days / shifts</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </label>
        <label>
          Cards{' '}
          <select value={cardMode} onChange={(e) => setCardMode(e.target.value)}>
            <option value="names">One per officer, name filled in</option>
            <option value="blank">One per officer, name blank</option>
            <option value="post">One per post only</option>
          </select>
        </label>
        <button className="bp-btn bp-alt" onClick={() => setPrintMode('brief')}>Print manager's briefing</button>
        <button className="bp-btn" onClick={() => setPrintMode('cards')}>Print {cardCount} cards</button>
      </div>

      {missingTables && (
        <div className="bp-panel" style={{ borderTopColor: 'var(--impi-red)' }}>
          <b>One-time setup needed:</b> run <code>supabase/briefing_migration.sql</code> in the Supabase SQL
          Editor so briefing details and duty templates can be saved. You can still fill in and print
          the pack now, but changes won't be kept.
        </div>
      )}
      <p className={`bp-status${/Not saved|not saved/.test(status) ? ' bp-warn' : ''}`}>
        {ro ? 'View-only access — you can preview and print, but not edit.' : status || 'Changes save automatically.'}
      </p>

      <details className="bp-panel" open>
        <summary>1 · Event details</summary>
        <p className="bp-help">
          Event name, date and venue come from the event itself. Anything in [square brackets] prints
          highlighted yellow so you can see what still needs filling in.
        </p>
        <div className="bp-fields">
          {F('client', 'Client / organiser')}
          {F('expected', 'Expected crowd')}
          {F('riskCategory', 'Risk category')}
          {F('overview', 'Event overview', { area: true, wide: true })}
          {F('timings', 'Key timings — one per line: time | activity', { area: true, rows: 7 })}
          {F('risks', 'Known risks — one per line', { area: true, rows: 7 })}
          {F('prohibited', 'Prohibited items (printed on every card)', { area: true })}
          {F('rules', 'Event rules (printed on every card)', { area: true })}
        </div>
      </details>

      <details className="bp-panel" open>
        <summary>2 · Command, comms &amp; emergencies</summary>
        <div className="bp-fields">
          {F('manager', 'Security manager')}
          {F('managerPhone', 'Manager phone')}
          {F('deputy', '2IC / deputy')}
          {F('deputyPhone', '2IC phone')}
          {F('eso', 'Event Safety Officer')}
          {F('esoPhone', 'ESO phone')}
          {F('vocLocation', 'VOC location')}
          {F('vocChannel', 'VOC radio channel')}
          {F('supervisors', 'Zone supervisors — one per line: zone | name | channel', { area: true, wide: true, rows: 4 })}
          {F('radio', 'Radio procedure', { area: true, wide: true })}
          {F('codes', 'Emergency codes — code | meaning | colour', { area: true, rows: 6 })}
          {F('numbers', 'Key numbers on each card (first 4) — label | number', { area: true, rows: 4 })}
          {F('assembly', 'Assembly points')}
          {F('evacNote', 'Evacuation rule')}
        </div>
      </details>

      <details className="bp-panel" open>
        <summary>3 · Posts ({allPosts.length} from the posting sheet)</summary>
        <p className="bp-help">
          Each line on the posting sheet is a post. Pick the duty card for each post and add the zone,
          supervisor, radio channel and anything specific to that post. Untick a post to leave it out
          of the pack.
        </p>
        {allPosts.length === 0 ? (
          <p>This event has no postings yet — build the Posting Sheet first.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="bp-posts">
              <thead>
                <tr>
                  <th>Print</th><th>Post no.</th><th>Location / officer type</th><th>Shift</th><th>Staff</th>
                  <th>Duty card</th><th>Zone</th><th>Supervisor</th><th>Radio</th><th>This post — special instructions</th>
                </tr>
              </thead>
              <tbody>
                {allPosts.map((p) => {
                  const head =
                    sections.length > 1 && p.sectionId !== lastSection ? (
                      <tr className="bp-sec" key={`h-${p.lineItemId}`}>
                        <td colSpan={10}>{p.sectionText}</td>
                      </tr>
                    ) : null
                  lastSection = p.sectionId
                  return [
                    head,
                    <tr key={p.lineItemId} className={p.include ? '' : 'bp-off'}>
                      <td>
                        <input type="checkbox" checked={p.include} disabled={ro}
                          onChange={(e) => setPostCfg(p.lineItemId, { include: e.target.checked })} />
                      </td>
                      <td>
                        <input className="bp-n" value={p.no} readOnly={ro}
                          onChange={(e) => setPostCfg(p.lineItemId, { no: e.target.value })} />
                      </td>
                      <td>
                        <b>{p.location}</b>
                        <br />
                        <small>{p.officerType}</small>
                      </td>
                      <td>{p.shift}</td>
                      <td style={{ textAlign: 'center' }}>{p.officers.length}</td>
                      <td>
                        <select value={p.templateName} disabled={ro}
                          onChange={(e) => setPostCfg(p.lineItemId, { template: e.target.value })}>
                          {templates.map((t) => (
                            <option key={t.name} value={t.name}>{t.name}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input value={p.zone} readOnly={ro} placeholder="Zone A"
                          onChange={(e) => setPostCfg(p.lineItemId, { zone: e.target.value })} />
                      </td>
                      <td>
                        <input value={p.sup} readOnly={ro}
                          onChange={(e) => setPostCfg(p.lineItemId, { sup: e.target.value })} />
                      </td>
                      <td>
                        <input value={p.ch} readOnly={ro} style={{ width: 70 }}
                          onChange={(e) => setPostCfg(p.lineItemId, { ch: e.target.value })} />
                      </td>
                      <td>
                        <textarea value={p.special} readOnly={ro} placeholder="e.g. Lanes 1–4. VIP goes to Gate 2."
                          onChange={(e) => setPostCfg(p.lineItemId, { special: e.target.value })} />
                      </td>
                    </tr>,
                  ]
                })}
              </tbody>
            </table>
          </div>
        )}
      </details>

      <details className="bp-panel">
        <summary>4 · Manager's duties &amp; briefing script</summary>
        <p className="bp-help">
          Pre-filled with IMPI's standard wording. Change it for this event if needed. Script lines are
          "heading | what to say"; {'{rules}'} and {'{prohibited}'} pull in the event's rules and
          prohibited items.
        </p>
        <div className="bp-fields">
          {F('dutiesBefore', 'Before the event', { area: true, rows: 6 })}
          {F('dutiesBriefing', 'Team briefing', { area: true, rows: 6 })}
          {F('dutiesLive', 'Live event', { area: true, rows: 6 })}
          {F('dutiesClose', 'Egress & close-out', { area: true, rows: 6 })}
          {F('script', 'Briefing script — heading | what to say', { area: true, wide: true, rows: 10 })}
          {F('registerRows', 'Rows on the briefing register')}
        </div>
      </details>

      <details className="bp-panel">
        <summary>5 · Duty card templates (shared by all events)</summary>
        <p className="bp-help">
          These are the standard duties printed on each card for that role. Changes here apply to every
          event that uses the template.
        </p>
        <div className="bp-tpls">
          {templates.map((t, i) => (
            <div className="bp-tpl" key={i} style={{ borderLeftColor: t.color }}>
              <div className="bp-row">
                <input value={t.name} readOnly={ro} onChange={(e) => setTpl(i, { name: e.target.value })} />
                <input type="color" value={t.color} disabled={ro} onChange={(e) => setTpl(i, { color: e.target.value })} />
                {!ro && (
                  <button className="bp-btn bp-alt" title="Remove template"
                    onClick={() => {
                      if (!confirm(`Remove the "${t.name}" duty template?`)) return
                      setTemplates((prev) => prev.filter((_, k) => k !== i))
                      setTplDirty(true)
                    }}>
                    ✕
                  </button>
                )}
              </div>
              <textarea value={t.duties} readOnly={ro} onChange={(e) => setTpl(i, { duties: e.target.value })} />
            </div>
          ))}
        </div>
        {!ro && (
          <p>
            <button className="bp-btn bp-gold"
              onClick={() => {
                setTemplates((prev) => [...prev, { name: `New role ${prev.length + 1}`, color: '#555555', duties: '' }])
                setTplDirty(true)
              }}>
              + Add duty template
            </button>
          </p>
        )}
      </details>

      <div className="bp-panel">
        <div className="bp-toolbar" style={{ marginBottom: 8 }}>
          <b>Preview</b>
          <button className={`bp-btn ${preview === 'cards' ? '' : 'bp-alt'}`} onClick={() => setPreview('cards')}>Cards</button>
          <button className={`bp-btn ${preview === 'brief' ? '' : 'bp-alt'}`} onClick={() => setPreview('brief')}>Manager's briefing</button>
        </div>
        <div className="bp-preview">
          <div className="bp-preview-inner">
            {preview === 'cards' ? <CardSheets pack={pack} /> : <ManagerBriefing pack={pack} />}
          </div>
        </div>
      </div>

      {printMode &&
        createPortal(
          <div className="bp-print-root" ref={printRootRef}>
            {printMode === 'cards' ? <CardSheets pack={pack} /> : <ManagerBriefing pack={pack} />}
          </div>,
          document.body
        )}
    </div>
  )
}
