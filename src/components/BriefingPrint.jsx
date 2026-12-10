import { useLayoutEffect, useRef } from 'react'
import { rows, lines } from '../lib/briefingLogic'

// Renders the printable Deployment Briefing Pack.
//   mode="brief" -> Manager's Event Briefing (flowing A4 pages)
//   mode="cards" -> A6 Deployment Briefing Cards, 4 per A4 with cut lines
// Text in [square brackets] is highlighted as a placeholder still to fill.

export function Ph({ text }) {
  const parts = String(text ?? '').split(/(\[[^\]]+\])/)
  return parts.map((p, i) =>
    /^\[[^\]]+\]$/.test(p) ? (
      <span key={i} className="bp-ph">
        {p}
      </span>
    ) : (
      <span key={i}>{p}</span>
    )
  )
}

function DocHead({ pack, title, sub }) {
  return (
    <div className="bp-doc-head">
      <img src={pack.logoUrl} alt="IMPI" className="bp-doc-logo" />
      <div>
        <h1>{title}</h1>
        <div className="bp-sub">{sub}</div>
      </div>
      <div className="bp-tag">
        <b>
          <Ph text={pack.eventDate} />
        </b>
        <br />
        <Ph text={pack.venue} />
        <br />
        Client: <Ph text={pack.b.client} />
      </div>
    </div>
  )
}

function DocFoot({ pack, label }) {
  return (
    <div className="bp-doc-foot">
      <span>
        {pack.company} · {pack.eventName} · {label}
      </span>
      <span>Printed {new Date().toLocaleDateString('en-ZA')}</span>
    </div>
  )
}

function codeColor(c) {
  return c && /^#[0-9a-f]{3,8}$/i.test(c) ? c : '#555555'
}

export function ManagerBriefing({ pack }) {
  const { b, posts } = pack
  const total = posts.reduce((a, p) => a + p.officers.length, 0)
  const timings = rows(b.timings)
  const sups = rows(b.supervisors)
  const codes = rows(b.codes)
  const script = rows(b.script).map(([t, body]) => [
    t,
    String(body || '')
      .replace('{rules}', b.rules || '')
      .replace('{prohibited}', b.prohibited || ''),
  ])
  const phases = [
    ['1 · Before the event', 'Day before and arrival on site', b.dutiesBefore],
    ['2 · Team briefing', 'About 20 minutes before deployment', b.dutiesBriefing],
    ['3 · Live event', 'Gates open to last act', b.dutiesLive],
    ['4 · Egress & close-out', 'Last act to site clear', b.dutiesClose],
  ]
  const sectionsInOrder = []
  posts.forEach((p) => {
    const last = sectionsInOrder[sectionsInOrder.length - 1]
    if (!last || last.id !== p.sectionId) sectionsInOrder.push({ id: p.sectionId, label: p.sectionText, posts: [p] })
    else last.posts.push(p)
  })

  return (
    <div className="bp-doc">
      {/* ---------- Page 1 ---------- */}
      <section className="bp-docpage">
        <DocHead pack={pack} title="Manager's Event Briefing" sub={`${pack.eventName} — deployment overview`} />
        <div className="bp-grid2">
          <div>
            <h2 className="bp-first">Event at a glance</h2>
            <table className="bp-kv">
              <tbody>
                <tr><td>Event</td><td>{pack.eventName}</td></tr>
                <tr><td>Date</td><td><Ph text={pack.eventDate} /></td></tr>
                <tr><td>Venue</td><td><Ph text={pack.venue} /></td></tr>
                <tr><td>Client</td><td><Ph text={b.client} /></td></tr>
                <tr><td>Expected crowd</td><td><Ph text={b.expected} /></td></tr>
                <tr><td>Risk category</td><td><Ph text={b.riskCategory} /></td></tr>
                <tr><td>Total deployed</td><td><b>{total} personnel</b> on {posts.length} posts</td></tr>
              </tbody>
            </table>
          </div>
          <div>
            <h2 className="bp-first">Key timings</h2>
            <table className="bp-kv">
              <tbody>
                {timings.map((t, i) => (
                  <tr key={i}>
                    <td><Ph text={t[0]} /></td>
                    <td><Ph text={t.slice(1).join(' · ')} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <h2>Event overview</h2>
        <p><Ph text={b.overview} /></p>
        <h2>Known risks — brief these to the team</h2>
        <ul className="bp-tight">
          {lines(b.risks).map((r, i) => <li key={i}><Ph text={r} /></li>)}
        </ul>
        <h2>Deployment summary (from the posting sheet)</h2>
        <table className="bp-tbl">
          <thead>
            <tr>
              <th>Post</th><th>Location</th><th>Card role</th><th>Officer type</th><th>Shift</th>
              <th className="bp-num">Staff</th><th>Zone</th><th>Supervisor</th><th>Radio</th>
            </tr>
          </thead>
          {sectionsInOrder.map((s) => (
            <tbody key={s.id}>
              {sectionsInOrder.length > 1 && (
                <tr className="bp-secrow"><td colSpan={9}><Ph text={s.label} /></td></tr>
              )}
              {s.posts.map((p) => (
                <tr key={p.lineItemId}>
                  <td><b>{p.no}</b></td>
                  <td>{p.location}</td>
                  <td>{p.template.name}</td>
                  <td>{p.officerType}</td>
                  <td>{p.shift}</td>
                  <td className="bp-num">{p.officers.length}</td>
                  <td><Ph text={p.zone} /></td>
                  <td><Ph text={p.sup} /></td>
                  <td><Ph text={p.ch} /></td>
                </tr>
              ))}
            </tbody>
          ))}
          <tfoot>
            <tr>
              <td colSpan={5}>Total personnel / briefing cards to print</td>
              <td className="bp-num">{total}</td>
              <td colSpan={3}></td>
            </tr>
          </tfoot>
        </table>
        <DocFoot pack={pack} label="Manager's briefing" />
      </section>

      {/* ---------- Page 2 ---------- */}
      <section className="bp-docpage">
        <DocHead pack={pack} title="Command, Comms & Emergencies" sub="Who reports to whom, and what to do when it goes wrong" />
        <div className="bp-grid2">
          <div>
            <h2 className="bp-first">Chain of command</h2>
            <table className="bp-kv">
              <tbody>
                <tr><td>Security manager</td><td><Ph text={`${b.manager} · ${b.managerPhone}`} /></td></tr>
                <tr><td>2IC / deputy</td><td><Ph text={`${b.deputy} · ${b.deputyPhone}`} /></td></tr>
                <tr><td>Event Safety Officer</td><td><Ph text={`${b.eso} · ${b.esoPhone}`} /></td></tr>
                <tr><td>VOC</td><td><Ph text={`${b.vocLocation} · ${b.vocChannel}`} /></td></tr>
                {sups.map((s, i) => (
                  <tr key={i}><td><Ph text={s[0]} /></td><td><Ph text={s.slice(1).join(' · ')} /></td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <h2 className="bp-first">Emergency codes</h2>
            <table className="bp-kv bp-codes">
              <tbody>
                {codes.map((c, i) => (
                  <tr key={i}>
                    <td><span className="bp-chip" style={{ background: codeColor(c[2]) }}>{c[0]}</span></td>
                    <td><Ph text={c[1]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="bp-note">
              <b>Assembly points:</b> <Ph text={b.assembly} />
              <br />
              <Ph text={b.evacNote} />
            </div>
          </div>
        </div>
        <h2>Radio procedure</h2>
        <p><Ph text={b.radio} /></p>
        <h2>Manager's duties on the day</h2>
        <div className="bp-grid2">
          {phases.map(([t, when, txt]) => (
            <div className="bp-phase" key={t}>
              <h3>{t}</h3>
              <div className="bp-when">{when}</div>
              <ul className="bp-tight">
                {lines(txt).map((l, i) => <li key={i}><Ph text={l} /></li>)}
              </ul>
            </div>
          ))}
        </div>
        <DocFoot pack={pack} label="Manager's briefing" />
      </section>

      {/* ---------- Page 3 ---------- */}
      <section className="bp-docpage">
        <DocHead pack={pack} title="Team Briefing Script & Register" sub="Read in this order. Each officer signs once they are briefed." />
        <h2 className="bp-first">Briefing script — about 20 minutes</h2>
        <ol className="bp-script">
          {script.map(([t, body], i) => (
            <li key={i}><b>{t}.</b> <Ph text={body} /></li>
          ))}
        </ol>
        <h2>Briefing register</h2>
        <table className="bp-tbl bp-sig">
          <thead>
            <tr>
              <th style={{ width: '8mm' }}>#</th><th>Name &amp; surname</th><th style={{ width: '22mm' }}>PSIRA no.</th>
              <th style={{ width: '14mm' }}>Post</th><th style={{ width: '16mm' }}>Radio no.</th>
              <th style={{ width: '16mm' }}>Time</th><th style={{ width: '30mm' }}>Signature</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: Math.max(1, Number(b.registerRows) || 16) }, (_, i) => (
              <tr key={i}><td>{i + 1}</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
            ))}
          </tbody>
        </table>
        <p className="bp-small">
          Briefed by: ______________________ &nbsp; Signature: ______________ &nbsp; Time: ________
        </p>
        <DocFoot pack={pack} label="Manager's briefing" />
      </section>
    </div>
  )
}

function Card({ pack, post, idx, of, officerName }) {
  const { b } = pack
  const codes = rows(b.codes)
  const nums = rows(b.numbers).slice(0, 4)
  return (
    <div className="bp-card">
      <div className="bp-ctop">
        <img src={pack.logoUrl} alt="IMPI" className="bp-clogo" />
        <div>
          <div className="bp-t1">Deployment Briefing Card</div>
          <div className="bp-t2">
            {pack.eventName} · {post.dayLabel || <Ph text={pack.eventDate} />}
          </div>
        </div>
      </div>
      <div className="bp-stripe" />
      <div className="bp-post">
        <div className="bp-no">
          <small>POST</small>
          <b>{post.no}</b>
        </div>
        <div className="bp-info">
          <div className="bp-name">{post.location}</div>
          <span className="bp-role" style={{ background: post.template.color }}>{post.template.name}</span>
          <div className="bp-zone">
            <Ph text={post.zone} />
            {post.zone ? ' · ' : ''}Card {idx} of {of}
          </div>
        </div>
      </div>
      <div className="bp-facts">
        <div><small>Shift</small><span>{post.shift}</span></div>
        <div><small>Supervisor</small><span><Ph text={post.sup} /></span></div>
        <div><small>Radio</small><span><Ph text={post.ch} /></span></div>
      </div>
      <div className="bp-body">
        <div className="bp-lbl">Your duties</div>
        <ul>
          {post.template.duties.map((d, i) => <li key={i}>{d}</li>)}
        </ul>
        {post.special && (
          <>
            <div className="bp-lbl">This post</div>
            <div className="bp-special"><Ph text={post.special} /></div>
          </>
        )}
        <div className="bp-lbl">Not allowed in</div>
        <div><Ph text={b.prohibited} /></div>
        <div className="bp-lbl">Event rules</div>
        <div><Ph text={b.rules} /></div>
        <div className="bp-lbl">If in doubt</div>
        <div>Do not leave your post. Radio your supervisor (<Ph text={post.ch} />) and wait for instructions.</div>
      </div>
      <div className="bp-emerg">
        <div className="bp-lbl">Emergency — radio the VOC first</div>
        <div className="bp-ccodes">
          {codes.map((c, i) => (
            <div key={i}>
              <b style={{ background: codeColor(c[2]) }}>{c[0]}</b>
              <Ph text={c[1]} />
            </div>
          ))}
        </div>
        <div className="bp-ap">
          <b>Assembly:</b> <Ph text={b.assembly} />
        </div>
      </div>
      <div className="bp-nums">
        {nums.map((n, i) => (
          <div key={i}>
            <small>{n[0]}</small>
            <span><Ph text={n[1]} /></span>
          </div>
        ))}
      </div>
      <div className="bp-issued">
        <span>
          Issued to: <span className="bp-ln">{officerName || ' '}</span>
        </span>
        <span>Keep this card on you at all times</span>
      </div>
    </div>
  )
}

export function CardSheets({ pack }) {
  const ref = useRef(null)
  const cards = []
  pack.posts.forEach((p) => {
    if (pack.cardMode === 'post') {
      cards.push({ post: p, idx: 1, of: 1, name: '' })
    } else {
      const n = Math.max(1, p.officers.length)
      for (let i = 0; i < n; i++) {
        cards.push({
          post: p,
          idx: i + 1,
          of: n,
          name: pack.cardMode === 'names' ? p.officers[i]?.name || '' : '',
        })
      }
    }
  })
  const sheets = []
  for (let i = 0; i < cards.length; i += 4) sheets.push(cards.slice(i, i + 4))

  // Shrink the text on any card whose content would overflow, so
  // nothing gets cut off however long the duties are.
  useLayoutEffect(() => {
    if (!ref.current) return
    ref.current.querySelectorAll('.bp-card').forEach((c) => {
      c.style.fontSize = ''
      const body = c.querySelector('.bp-body')
      let fs = 7.4
      while (body.scrollHeight > body.clientHeight + 1 && fs > 5.6) {
        fs -= 0.2
        c.style.fontSize = fs + 'pt'
      }
    })
  })

  return (
    <div ref={ref}>
      {sheets.map((four, s) => (
        <section className="bp-sheet" key={s}>
          <div className="bp-sheetgrid">
            {[0, 1, 2, 3].map((k) => (
              <div className="bp-slot" key={k}>
                {four[k] && (
                  <Card pack={pack} post={four[k].post} idx={four[k].idx} of={four[k].of} officerName={four[k].name} />
                )}
              </div>
            ))}
          </div>
          <div className="bp-cut bp-v" />
          <div className="bp-cut bp-h" />
          <span className="bp-scissor" style={{ left: '103.4mm', top: '1mm' }}>✂</span>
          <span className="bp-scissor" style={{ left: '1mm', top: '146.6mm' }}>✂</span>
        </section>
      ))}
    </div>
  )
}
