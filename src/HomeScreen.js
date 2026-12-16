import React, { useMemo, useState } from 'react'

const INK = '#0F1B2D'
const MUTED = '#5B6B82'
const LINE = '#E3E9F2'
const BLUE = '#1D5FD6'
const ORANGE = '#C9500A'
const FONT = "'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif"

function money(n) { return '$' + Math.round(Number(n || 0)).toLocaleString() }

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

const STATUS = {
  draft:    { label: 'Draft',    bg: '#EEF2F8', fg: '#4A5A70' },
  sent:     { label: 'Sent',     bg: '#EAF1FE', fg: BLUE },
  approved: { label: 'Approved', bg: '#F2ECFE', fg: '#6B3FD1' },
  paid:     { label: 'Paid',     bg: '#E6F6EE', fg: '#1B7F4B' },
  overdue:  { label: 'Overdue',  bg: '#FFF1E0', fg: '#B85F00' },
}

function Icon({ d, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2'
      strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>{d}</svg>
  )
}
const ICONS = {
  plus: <path d='M12 5v14M5 12h14' />,
  bolt: <path d='M13 2 4 14h7l-1 8 9-12h-7z' />,
  chart: <><path d='M4 20V10M10 20V4M16 20v-7M22 20H2' /></>,
  cal: <><rect x='3' y='4' width='18' height='17' rx='2' /><path d='M3 9h18M8 2v4M16 2v4' /></>,
  users: <><circle cx='9' cy='8' r='4' /><path d='M2 21c0-4 3-6 7-6s7 2 7 6' /></>,
  help: <><circle cx='12' cy='12' r='9' /><path d='M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.5V14M12 17.5v.5' /></>,
  gear: <><circle cx='12' cy='12' r='3' /><path d='M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z' /></>,
  search: <><circle cx='11' cy='11' r='7' /><path d='m21 21-4.3-4.3' /></>,
  out: <><path d='M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9' /></>,
}

const card = { background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 18, padding: 20, boxSizing: 'border-box' }

export default function HomeScreen({
  docs = [], alerts = [], name = '', logoUrl = '', email = '', isAdmin = true,
  trialDaysLeft = null, onSubscribe, onNewQuote, onQuickEstimate, onOpen, onNav, onLogout,
}) {
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)

  const overdueIds = useMemo(() => new Set(alerts.filter(a => a.daysUntil < 0).map(a => a.doc.id)), [alerts])

  const stats = useMemo(() => {
    const now = new Date()
    const inMonth = d => { const c = new Date(d.created_at); return c.getMonth() === now.getMonth() && c.getFullYear() === now.getFullYear() }
    const invoices = docs.filter(d => d.doc_type === 'invoice')
    const unpaid = invoices.filter(d => d.status !== 'paid')
    const quotes = docs.filter(d => (d.doc_type || 'quote') === 'quote')
    const quotesMonth = quotes.filter(inMonth)
    const won = quotesMonth.filter(d => d.status === 'approved' || d.status === 'paid').length
    return {
      owed: unpaid.reduce((s, d) => s + (Number(d.total) || 0), 0),
      owedCount: unpaid.length,
      overdue: unpaid.filter(d => overdueIds.has(d.id)).length,
      paidMonth: invoices.filter(d => d.status === 'paid' && inMonth(d)).reduce((s, d) => s + (Number(d.total) || 0), 0),
      quotesMonth: quotesMonth.length,
      waiting: quotes.filter(d => d.status === 'sent').length,
      won,
    }
  }, [docs, overdueIds])

  const _n = new Date()
  const todayStr = `${_n.getFullYear()}-${String(_n.getMonth() + 1).padStart(2, '0')}-${String(_n.getDate()).padStart(2, '0')}`
  const today = docs.filter(d => d.scheduled_date === todayStr)
  const overdueAlerts = alerts.filter(a => a.daysUntil < 0)

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = q
      ? docs.filter(d => [d.client, d.doc_number, d.address, d.contractor].some(v => String(v || '').toLowerCase().includes(q)))
      : docs
    return showAll || q ? filtered : filtered.slice(0, 6)
  }, [docs, query, showAll])

  function statusOf(d) {
    if (overdueIds.has(d.id)) return STATUS.overdue
    return STATUS[d.status] || STATUS.draft
  }

  const navItems = [
    isAdmin && { key: 'dashboard', label: 'Dashboard', icon: ICONS.chart },
    { key: 'schedule', label: 'Schedule', icon: ICONS.cal },
    { key: 'clients', label: 'Clients', icon: ICONS.users },
    { key: 'help', label: 'Help & Guide', icon: ICONS.help },
    isAdmin && { key: 'settings', label: 'Settings', icon: ICONS.gear },
  ].filter(Boolean)

  const firstName = (name || '').split(' ')[0]

  return (
    <div className='home-root' style={{ minHeight: '100vh', background: '#F5F8FC', color: INK, fontFamily: FONT }}>
      <header style={{ background: '#FFFFFF', borderBottom: `1px solid ${LINE}`, padding: '12px clamp(16px, 4vw, 40px)', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <img src={logoUrl || '/logo-light.svg'} alt='FieldQuote' style={{ height: 44, width: 'auto', maxWidth: 160, objectFit: 'contain' }} />
        <nav className='home-nav' aria-label='Main' style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginLeft: 'auto' }}>
          {navItems.map(n => (
            <button key={n.key} onClick={() => onNav(n.key)} style={{ display: 'flex', alignItems: 'center', gap: 7, height: 44, padding: '0 12px', borderRadius: 10, border: 'none', background: 'transparent', color: '#3B4A60', font: `600 14px ${FONT}`, cursor: 'pointer' }}>
              <Icon d={n.icon} size={18} />{n.label}
            </button>
          ))}
          <button onClick={onLogout} aria-label='Log out' title={email} style={{ display: 'flex', alignItems: 'center', gap: 7, height: 44, padding: '0 12px', borderRadius: 10, border: 'none', background: 'transparent', color: MUTED, font: `600 14px ${FONT}`, cursor: 'pointer' }}>
            <Icon d={ICONS.out} size={18} />Log out
          </button>
        </nav>
      </header>

      {trialDaysLeft != null && (
        <div style={{ background: '#FFF6EA', borderBottom: '1px solid #FBDDB5', padding: '10px clamp(16px, 4vw, 40px)', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 700, color: '#6B3A00', fontSize: 14 }}>
            {trialDaysLeft === 0 ? 'Your free trial has ended.' : `Free trial: ${trialDaysLeft} day${trialDaysLeft !== 1 ? 's' : ''} left.`}
          </span>
          <span style={{ color: '#6B4A20', fontSize: 14 }}>Keep every quote and client when you subscribe.</span>
          <button onClick={onSubscribe} style={{ marginLeft: 'auto', height: 40, padding: '0 16px', borderRadius: 10, border: 'none', background: INK, color: '#FFFFFF', font: `700 14px ${FONT}`, cursor: 'pointer' }}>Subscribe — $39/mo</button>
        </div>
      )}

      <main style={{ maxWidth: 1180, margin: '0 auto', padding: '28px clamp(16px, 4vw, 40px) 80px', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: MUTED }}>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</div>
            <h1 style={{ margin: '4px 0 0', fontSize: 'clamp(26px, 4vw, 32px)', fontWeight: 800, letterSpacing: '-0.6px' }}>{greeting()}{firstName ? `, ${firstName}` : ''}</h1>
          </div>
          <div className='home-ctas' style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button onClick={onQuickEstimate} style={{ height: 50, padding: '0 18px', borderRadius: 12, border: '1.5px solid #D5DEEA', background: '#FFFFFF', color: INK, font: `700 15px ${FONT}`, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <Icon d={ICONS.bolt} size={18} />Quick Estimate
            </button>
            <button onClick={onNewQuote} style={{ height: 50, padding: '0 22px', borderRadius: 12, border: 'none', background: ORANGE, color: '#FFFFFF', font: `800 16px ${FONT}`, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', boxShadow: '0 6px 16px rgba(201,80,10,0.28)' }}>
              <Icon d={ICONS.plus} size={19} />New Quote
            </button>
          </div>
        </div>

        <div className='home-kpis' style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
          <div style={card}>
            <div style={{ fontSize: 14, fontWeight: 600, color: MUTED }}>Waiting to be paid</div>
            <div style={{ fontSize: 30, fontWeight: 800, marginTop: 6, letterSpacing: '-0.5px' }}>{money(stats.owed)}</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: stats.overdue ? '#B85F00' : MUTED, marginTop: 4 }}>
              {stats.owedCount} invoice{stats.owedCount !== 1 ? 's' : ''}{stats.overdue ? ` · ${stats.overdue} overdue` : ''}
            </div>
          </div>
          <div style={card}>
            <div style={{ fontSize: 14, fontWeight: 600, color: MUTED }}>Paid this month</div>
            <div style={{ fontSize: 30, fontWeight: 800, marginTop: 6, letterSpacing: '-0.5px', color: '#1B7F4B' }}>{money(stats.paidMonth)}</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: MUTED, marginTop: 4 }}>From paid invoices</div>
          </div>
          <div style={card}>
            <div style={{ fontSize: 14, fontWeight: 600, color: MUTED }}>Quotes this month</div>
            <div style={{ fontSize: 30, fontWeight: 800, marginTop: 6, letterSpacing: '-0.5px' }}>{stats.quotesMonth}</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: BLUE, marginTop: 4 }}>{stats.waiting} waiting on the client</div>
          </div>
          <div style={{ ...card, background: BLUE, border: 'none', color: '#FFFFFF' }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#DCE8FF' }}>Jobs won this month</div>
            <div style={{ fontSize: 30, fontWeight: 800, marginTop: 6, letterSpacing: '-0.5px' }}>{stats.quotesMonth ? Math.round(stats.won / stats.quotesMonth * 100) : 0}%</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#DCE8FF', marginTop: 4 }}>{stats.won} of {stats.quotesMonth} quotes approved</div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'flex-start' }}>
          <section style={{ ...card, flex: '2 1 520px', minWidth: 0, padding: 0 }} aria-label='Quotes and invoices'>
            <div style={{ padding: '18px 20px 12px', display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>Quotes &amp; invoices</h2>
              <label style={{ marginLeft: 'auto', flex: '1 1 220px', maxWidth: 320, display: 'flex', alignItems: 'center', gap: 8, height: 44, padding: '0 12px', border: '1.5px solid #D5DEEA', borderRadius: 12, color: MUTED }}>
                <Icon d={ICONS.search} size={18} />
                <span style={{ position: 'absolute', left: -9999 }}>Search documents</span>
                <input value={query} onChange={e => setQuery(e.target.value)} placeholder='Search client, number, address'
                  style={{ border: 'none', outline: 'none', boxShadow: 'none', padding: 0, flex: 1, minWidth: 0, font: `500 15px ${FONT}`, color: INK, background: 'transparent' }} />
              </label>
            </div>
            {list.length === 0 ? (
              <div style={{ padding: '28px 20px 32px', color: MUTED, fontSize: 15 }}>
                {docs.length === 0 ? 'No quotes yet. Tap New Quote to create your first one.' : 'Nothing matches that search.'}
              </div>
            ) : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {list.map(d => {
                  const st = statusOf(d)
                  return (
                    <li key={d.id} style={{ borderTop: '1px solid #EDF1F7' }}>
                      <button onClick={() => onOpen(d)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '14px 20px', background: 'transparent', border: 'none', textAlign: 'left', cursor: 'pointer', font: `500 15px ${FONT}`, color: INK, minHeight: 64 }}>
                        <span style={{ width: 40, height: 40, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: d.doc_type === 'invoice' ? '#E6F6EE' : '#EAF1FE', color: d.doc_type === 'invoice' ? '#1B7F4B' : BLUE, fontSize: 12, fontWeight: 800 }}>
                          {d.doc_type === 'invoice' ? 'INV' : 'QT'}
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: 'block', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.client || 'No client name'}</span>
                          <span style={{ display: 'block', fontSize: 13, color: MUTED, marginTop: 2 }}>
                            {d.doc_number || ''}{d.created_at ? ` · ${new Date(d.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}
                          </span>
                        </span>
                        <span className='home-row-end' style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
                          <span style={{ fontWeight: 800, fontSize: 16, whiteSpace: 'nowrap' }}>{d.total != null ? money(d.total) : '—'}</span>
                          <span style={{ padding: '5px 11px', borderRadius: 999, background: st.bg, color: st.fg, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', minWidth: 64, textAlign: 'center' }}>{st.label}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {!query && docs.length > 6 && (
              <div style={{ borderTop: '1px solid #EDF1F7', padding: '10px 20px' }}>
                <button onClick={() => setShowAll(v => !v)} style={{ height: 44, border: 'none', background: 'transparent', color: BLUE, font: `700 14px ${FONT}`, cursor: 'pointer', padding: 0 }}>
                  {showAll ? 'Show fewer' : `Show all ${docs.length}`}
                </button>
              </div>
            )}
          </section>

          <aside style={{ flex: '1 1 280px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
            {overdueAlerts.length > 0 && (
              <div style={{ ...card, background: '#FFF6EA', border: '1px solid #FBDDB5' }}>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#6B3A00' }}>{overdueAlerts.length} payment{overdueAlerts.length !== 1 ? 's' : ''} overdue</div>
                {overdueAlerts.slice(0, 3).map(a => (
                  <button key={a.doc.id} onClick={() => onOpen(a.doc)} style={{ display: 'flex', width: '100%', justifyContent: 'space-between', gap: 8, marginTop: 10, padding: 0, minHeight: 40, alignItems: 'center', background: 'transparent', border: 'none', cursor: 'pointer', font: `600 14px ${FONT}`, color: '#6B4A20', textAlign: 'left' }}>
                    <span>{a.doc.client} · {Math.abs(a.daysUntil)} day{Math.abs(a.daysUntil) !== 1 ? 's' : ''} late</span>
                    <span style={{ fontWeight: 800 }}>{money(a.amount)}</span>
                  </button>
                ))}
              </div>
            )}
            <div style={card}>
              <h2 style={{ margin: '0 0 8px', fontSize: 19, fontWeight: 800 }}>Today</h2>
              {today.length === 0 ? (
                <div style={{ color: MUTED, fontSize: 14, lineHeight: 1.5 }}>No jobs scheduled today. Set a Schedule Date on a quote to see it here.</div>
              ) : today.map(d => (
                <button key={d.id} onClick={() => onOpen(d)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 0', borderTop: '1px solid #EDF1F7', background: 'transparent', border: 'none', cursor: 'pointer', font: `700 15px ${FONT}`, color: INK }}>
                  {d.client}
                  <span style={{ display: 'block', fontSize: 13, fontWeight: 500, color: MUTED, marginTop: 2 }}>{d.address || d.doc_number}</span>
                </button>
              ))}
              <button onClick={() => onNav('schedule')} style={{ marginTop: 10, height: 44, padding: 0, border: 'none', background: 'transparent', color: BLUE, font: `700 14px ${FONT}`, cursor: 'pointer' }}>Open calendar →</button>
            </div>
            <div style={{ ...card, background: '#F3F7FE', border: '1px solid #DCE8FF' }}>
              <div style={{ fontSize: 15, fontWeight: 800 }}>How a job flows</div>
              <ol style={{ margin: '10px 0 0', paddingLeft: 20, color: '#3B4A60', fontSize: 14, lineHeight: 1.7 }}>
                <li>New Quote → fill it in → Save</li>
                <li>Send for signature</li>
                <li>Convert to invoice when work is done</li>
                <li>Send the pay link and get paid</li>
              </ol>
              <button onClick={() => onNav('help')} style={{ marginTop: 6, height: 44, padding: 0, border: 'none', background: 'transparent', color: BLUE, font: `700 14px ${FONT}`, cursor: 'pointer' }}>Read the full guide →</button>
            </div>
          </aside>
        </div>
      </main>
    </div>
  )
}
