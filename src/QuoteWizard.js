import React, { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'

const INK = '#0F1B2D'
const MUTED = '#5B6B82'
const LINE = '#D5DEEA'
const BLUE = '#1D5FD6'
const ORANGE = '#C9500A'
const FONT = "'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif"

const money = n => '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })
const num = v => { const n = Number(String(v).replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? n : 0 }

const input = { width: '100%', height: 50, border: `1.5px solid ${LINE}`, borderRadius: 12, padding: '0 14px', font: `500 16px ${FONT}`, color: INK, background: '#FFFFFF', boxSizing: 'border-box' }
const label = { display: 'block', font: `600 14px ${FONT}`, color: '#3B4A60', marginBottom: 6 }
const card = { background: '#FFFFFF', border: '1px solid #E3E9F2', borderRadius: 16, padding: 16, boxSizing: 'border-box' }

const PROJECT_TYPES = [
  { key: 'New Construction', title: 'New construction', sub: 'Priced per fixture, paid in phases' },
  { key: 'Service/Replacement', title: 'Service / repair', sub: 'Priced per item, paid at start and finish' },
]

function Field({ title, children }) {
  return <label style={{ display: 'block' }}><span style={label}>{title}</span>{children}</label>
}

function Stepper({ value, onChange, min = 0 }) {
  const btn = { width: 50, height: 50, borderRadius: 12, border: `1.5px solid ${LINE}`, background: '#FFFFFF', font: `700 22px ${FONT}`, color: INK, cursor: 'pointer' }
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <button type='button' aria-label='Less' style={btn} onClick={() => onChange(Math.max(min, value - 1))}>−</button>
      <input inputMode='numeric' value={value} onChange={e => onChange(Math.max(min, Math.round(num(e.target.value))))}
        style={{ ...input, width: 72, textAlign: 'center', padding: 0 }} />
      <button type='button' aria-label='More' style={btn} onClick={() => onChange(value + 1)}>+</button>
    </div>
  )
}

export default function QuoteWizard({
  services, baseIds = [], contractorNames = [], defaultContractor = '', user, accountId,
  docNumber: docNumberProp, rawCounter: rawCounterProp, onClose, onSaved, onOpenFull,
}) {
  const [docNumber] = useState(docNumberProp)
  const [rawCounter] = useState(rawCounterProp)
  const [step, setStep] = useState(1)
  const [contractor, setContractor] = useState(defaultContractor || contractorNames[0] || '')
  const [client, setClient] = useState('')
  const [email, setEmail] = useState('')
  const [address, setAddress] = useState('')
  const [scheduleDate, setScheduleDate] = useState('')
  const [projectType, setProjectType] = useState('New Construction')
  const [houses, setHouses] = useState(1)
  const [fixtures, setFixtures] = useState(10)
  const [pricePerFixture, setPricePerFixture] = useState('')
  const [items, setItems] = useState([]) // { id, name, qty, unit }
  const [custom, setCustom] = useState([]) // { desc, qty, unit }
  const [query, setQuery] = useState('')
  const [notes, setNotes] = useState('')
  const [discount, setDiscount] = useState('')
  const [taxRate, setTaxRate] = useState('')
  const [phases, setPhases] = useState({ underground: 30, rough: 50, trim: 20, start: 50, finish: 50 })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(null)
  const [sigLink, setSigLink] = useState('')
  const [sigBusy, setSigBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  const isNC = projectType === 'New Construction'
  const base = isNC ? houses * fixtures * num(pricePerFixture) : 0
  const itemsTotal = items.reduce((s, i) => s + num(i.qty) * num(i.unit), 0)
  const customTotal = custom.reduce((s, a) => s + num(a.qty) * num(a.unit), 0)
  const subtotal = base + itemsTotal + customTotal
  const discountValue = Math.min(num(discount), subtotal)
  const taxValue = num(taxRate)
  const taxAmount = (subtotal - discountValue) * taxValue / 100
  const total = Math.round((subtotal - discountValue + taxAmount) * 100) / 100
  const mult = subtotal > 0 ? total / subtotal : 1

  const available = useMemo(() => {
    const q = query.trim().toLowerCase()
    return services
      .filter(s => !(isNC && baseIds.includes(s.id)))
      .filter(s => !items.some(i => i.id === s.id))
      .filter(s => !q || s.name.toLowerCase().includes(q))
  }, [services, baseIds, isNC, items, query])

  function addItem(s) { setItems(prev => [...prev, { id: s.id, name: s.name, qty: 1, unit: s.unit || '' }]); setQuery('') }
  function updateItem(id, field, v) { setItems(prev => prev.map(i => i.id === id ? { ...i, [field]: v } : i)) }
  function removeItem(id) { setItems(prev => prev.filter(i => i.id !== id)) }
  function addCustom() { setCustom(prev => [...prev, { desc: '', qty: 1, unit: '' }]) }
  function updateCustom(idx, field, v) { setCustom(prev => prev.map((a, i) => i === idx ? { ...a, [field]: v } : a)) }
  function removeCustom(idx) { setCustom(prev => prev.filter((_, i) => i !== idx)) }

  function next() {
    setError('')
    if (step === 1 && !client.trim()) { setError('Enter the client name to continue.'); return }
    if (step === 2) {
      if (subtotal <= 0) { setError('Add at least one service with a price.'); return }
      if (custom.some(a => !a.desc.trim() && num(a.unit) > 0)) { setError('Give each extra item a description.'); return }
    }
    setStep(s => s + 1)
    window.scrollTo(0, 0)
  }

  const phaseSum = isNC ? phases.underground + phases.rough + phases.trim : phases.start + phases.finish
  const phaseBase = base + (isNC ? 0 : itemsTotal + customTotal)

  async function save() {
    if (phaseSum !== 100) { setError(`Payment percentages add up to ${phaseSum}%. They must add up to 100%.`); return }
    setSaving(true); setError('')
    const enabled = new Map(items.map(i => [i.id, i]))
    const svc = services.map(s => {
      const it = enabled.get(s.id)
      if (!it) return s
      const q = num(it.qty), u = num(it.unit)
      const extra = s.id === 'wh_replacement' ? { garageQty: q, garageUnit: u, atticQty: 0, atticUnit: 0 } : {}
      return { ...s, enabled: true, qty: q, unit: u, ...extra }
    })
    const payload = {
      contractor,
      show_logo: true,
      doc_type: 'quote',
      client: client.trim(),
      client_email: email.trim() || null,
      address: address.trim(),
      houses: isNC ? houses : 0,
      fixtures_per_house: isNC ? fixtures : 0,
      price_per_fixture: isNC ? num(pricePerFixture) : 0,
      fixture_type: 'Residential',
      project_type: projectType,
      include_underground: isNC,
      include_rough: isNC,
      include_trim: isNC,
      underground_pct: phases.underground,
      rough_pct: phases.rough,
      trim_pct: phases.trim,
      service_start_percent: phases.start,
      service_completion_percent: phases.finish,
      services: svc,
      addons: custom.filter(a => a.desc.trim()).map(a => ({ desc: a.desc.trim(), qty: num(a.qty), unit: num(a.unit) })),
      notes,
      tax_rate: taxValue,
      discount_amount: discountValue,
      history: [{ ts: new Date().toISOString(), entry: 'created:quote_wizard', status: 'draft', docNumber }],
      status: 'draft',
      total,
      user_id: accountId || user.id,
      created_by: user.id,
      doc_number: docNumber,
      raw_counter: rawCounter,
      scheduled_date: scheduleDate || null,
      signature_token: null,
      signature_data: null,
      signed_at: null,
      signer_name: null,
    }
    try {
      const { data, error: err } = await supabase.from('documents').insert([payload]).select('*').single()
      if (err) throw err
      setSaved(data)
      onSaved && onSaved(data)
    } catch (e) {
      setError('Could not save: ' + (e.message || e))
    } finally {
      setSaving(false)
    }
  }

  async function makeSignatureLink() {
    if (!saved) return
    setSigBusy(true); setError('')
    const token = saved.signature_token || crypto.randomUUID()
    const { error: err } = await supabase.from('documents').update({ signature_token: token }).eq('id', saved.id)
    setSigBusy(false)
    if (err) { setError('Could not create the signature link: ' + err.message); return }
    setSaved(d => ({ ...d, signature_token: token }))
    setSigLink(`${window.location.origin}/?sign=${token}`)
  }

  const shareText = sigLink ? `Hi ${client.trim()}, here is your quote ${docNumber} from ${contractor || 'us'} for ${money(total)}. You can review and sign it here: ${sigLink}` : ''

  const primaryBtn = (disabled) => ({ flex: 1, height: 54, borderRadius: 14, border: 'none', background: disabled ? '#9FB4DA' : ORANGE, color: '#FFFFFF', font: `800 16px ${FONT}`, cursor: disabled ? 'default' : 'pointer' })
  const secondaryBtn = { height: 54, padding: '0 18px', borderRadius: 14, border: `1.5px solid ${LINE}`, background: '#FFFFFF', color: INK, font: `700 15px ${FONT}`, cursor: 'pointer' }

  return (
    <div role='dialog' aria-modal='true' aria-label='New quote' style={{ position: 'fixed', inset: 0, zIndex: 1300, background: '#F5F8FC', color: INK, fontFamily: FONT, display: 'flex', flexDirection: 'column' }}>
      <header style={{ background: '#FFFFFF', borderBottom: '1px solid #E3E9F2', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type='button' onClick={onClose} aria-label='Close' style={{ width: 44, height: 44, borderRadius: 12, border: `1px solid ${LINE}`, background: '#FFFFFF', cursor: 'pointer', font: `700 18px ${FONT}`, color: INK }}>✕</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ font: `800 19px ${FONT}` }}>{saved ? 'Quote saved' : 'New quote'}</div>
          <div style={{ font: `600 13px ${FONT}`, color: MUTED }}>{docNumber}{client ? ` · ${client}` : ''}</div>
        </div>
        {!saved && <span style={{ padding: '6px 12px', borderRadius: 999, background: '#EAF1FE', color: BLUE, font: `700 13px ${FONT}`, whiteSpace: 'nowrap' }}>Step {step} of 3</span>}
      </header>

      {!saved && (
        <div aria-hidden='true' style={{ display: 'flex', gap: 6, padding: '10px 16px 0', maxWidth: 720, width: '100%', margin: '0 auto', boxSizing: 'border-box' }}>
          {[1, 2, 3].map(n => <div key={n} style={{ flex: 1, height: 5, borderRadius: 3, background: n <= step ? BLUE : '#DCE3EE' }} />)}
        </div>
      )}

      <main style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
        <div style={{ maxWidth: 720, margin: '0 auto', padding: '16px 16px 140px', display: 'flex', flexDirection: 'column', gap: 16 }}>

          {!saved && step === 1 && (
            <>
              <h2 style={{ margin: '4px 0 0', fontSize: 24, fontWeight: 800 }}>Who is the client?</h2>
              <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
                {contractorNames.length > 1 && (
                  <Field title='Contractor on this job'>
                    <select value={contractor} onChange={e => setContractor(e.target.value)} style={input}>
                      {contractorNames.map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </Field>
                )}
                <Field title='Client name *'><input autoFocus value={client} onChange={e => setClient(e.target.value)} placeholder='e.g. Martinez Construction' style={input} /></Field>
                <Field title='Client email (to send the quote)'><input type='email' inputMode='email' value={email} onChange={e => setEmail(e.target.value)} placeholder='client@email.com' style={input} /></Field>
                <Field title='Job address'><input value={address} onChange={e => setAddress(e.target.value)} placeholder='Street, city' style={input} /></Field>
                <Field title='Start date (optional)'><input type='date' value={scheduleDate} onChange={e => setScheduleDate(e.target.value)} style={input} /></Field>
              </div>
              <h3 style={{ margin: '6px 0 0', fontSize: 18, fontWeight: 800 }}>Type of job</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                {PROJECT_TYPES.map(t => {
                  const on = projectType === t.key
                  return (
                    <button key={t.key} type='button' onClick={() => setProjectType(t.key)} aria-pressed={on}
                      style={{ textAlign: 'left', padding: 16, borderRadius: 16, cursor: 'pointer', border: `2px solid ${on ? BLUE : '#E3E9F2'}`, background: on ? '#EAF1FE' : '#FFFFFF', color: INK, fontFamily: FONT }}>
                      <div style={{ fontSize: 16, fontWeight: 800 }}>{t.title}</div>
                      <div style={{ fontSize: 14, color: MUTED, marginTop: 4 }}>{t.sub}</div>
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {!saved && step === 2 && (
            <>
              <h2 style={{ margin: '4px 0 0', fontSize: 24, fontWeight: 800 }}>What are you quoting?</h2>
              {isNC && (
                <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ fontSize: 16, fontWeight: 800 }}>Fixtures</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
                    <div><span style={label}>Houses / units</span><Stepper value={houses} onChange={setHouses} min={1} /></div>
                    <div><span style={label}>Fixtures per house</span><Stepper value={fixtures} onChange={setFixtures} /></div>
                    <Field title='Price per fixture'>
                      <input inputMode='decimal' value={pricePerFixture} onChange={e => setPricePerFixture(e.target.value)} placeholder='$0' style={{ ...input, width: 150 }} />
                    </Field>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15, color: MUTED }}>
                    <span>{houses} × {fixtures} fixtures × {money(num(pricePerFixture))}</span>
                    <strong style={{ color: INK, fontSize: 18 }}>{money(base)}</strong>
                  </div>
                </div>
              )}

              <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 16, fontWeight: 800 }}>{isNC ? 'Extra services' : 'Services'}</div>
                {items.map(i => (
                  <div key={i.id} style={{ border: '1px solid #EDF1F7', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                      <strong style={{ fontSize: 15 }}>{i.name}</strong>
                      <button type='button' onClick={() => removeItem(i.id)} style={{ height: 36, border: 'none', background: 'transparent', color: '#C62828', font: `700 14px ${FONT}`, cursor: 'pointer' }}>Remove</button>
                    </div>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                      <Field title='Qty'><input inputMode='decimal' value={i.qty} onChange={e => updateItem(i.id, 'qty', e.target.value)} style={{ ...input, width: 90 }} /></Field>
                      <Field title='Unit price'><input inputMode='decimal' value={i.unit} onChange={e => updateItem(i.id, 'unit', e.target.value)} placeholder='$0' style={{ ...input, width: 130 }} /></Field>
                      <strong style={{ marginLeft: 'auto', fontSize: 17, paddingBottom: 12 }}>{money(num(i.qty) * num(i.unit))}</strong>
                    </div>
                  </div>
                ))}
                <Field title={items.length ? 'Add another service' : 'Search for a service'}>
                  <input value={query} onChange={e => setQuery(e.target.value)} placeholder='Type: water heater, sewer, toilet…' style={input} />
                </Field>
                {(query || items.length === 0) && (
                  <div style={{ maxHeight: 280, overflowY: 'auto', border: '1px solid #EDF1F7', borderRadius: 12 }}>
                    {available.length === 0 ? (
                      <div style={{ padding: 14, color: MUTED, fontSize: 14 }}>No match. Add it below as an extra item.</div>
                    ) : available.slice(0, query ? 40 : 12).map(s => (
                      <button key={s.id} type='button' onClick={() => addItem(s)}
                        style={{ width: '100%', minHeight: 50, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '0 14px', border: 'none', borderBottom: '1px solid #EDF1F7', background: '#FFFFFF', textAlign: 'left', cursor: 'pointer', font: `600 15px ${FONT}`, color: INK }}>
                        <span>{s.name}</span><span style={{ color: BLUE, fontWeight: 800, whiteSpace: 'nowrap' }}>+ Add</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 16, fontWeight: 800 }}>Extra items</div>
                <div style={{ fontSize: 14, color: MUTED, marginTop: -6 }}>Permits, materials, travel, anything not on the list.</div>
                {custom.map((a, idx) => (
                  <div key={idx} style={{ border: '1px solid #EDF1F7', borderRadius: 12, padding: 12, display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 220px' }}><Field title='Description'><input value={a.desc} onChange={e => updateCustom(idx, 'desc', e.target.value)} placeholder='e.g. City permit fee' style={input} /></Field></div>
                    <Field title='Qty'><input inputMode='decimal' value={a.qty} onChange={e => updateCustom(idx, 'qty', e.target.value)} style={{ ...input, width: 80 }} /></Field>
                    <Field title='Price'><input inputMode='decimal' value={a.unit} onChange={e => updateCustom(idx, 'unit', e.target.value)} placeholder='$0' style={{ ...input, width: 120 }} /></Field>
                    <button type='button' onClick={() => removeCustom(idx)} style={{ height: 50, border: 'none', background: 'transparent', color: '#C62828', font: `700 14px ${FONT}`, cursor: 'pointer' }}>Remove</button>
                  </div>
                ))}
                <button type='button' onClick={addCustom} style={{ height: 50, borderRadius: 12, border: '1.5px dashed #9DB6E0', background: '#F3F7FE', color: BLUE, font: `700 15px ${FONT}`, cursor: 'pointer' }}>+ Add extra item</button>
              </div>

              <div style={card}>
                <Field title='Notes for the client (scope, exclusions, warranty)'>
                  <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} style={{ ...input, height: 'auto', padding: 12, resize: 'vertical' }} />
                </Field>
              </div>
            </>
          )}

          {!saved && step === 3 && (
            <>
              <h2 style={{ margin: '4px 0 0', fontSize: 24, fontWeight: 800 }}>Check it and save</h2>
              <div style={card}>
                <div style={{ fontSize: 16, fontWeight: 800 }}>{client}</div>
                <div style={{ fontSize: 14, color: MUTED, marginTop: 2 }}>{[address, email].filter(Boolean).join(' · ') || 'No address or email'}</div>
                <button type='button' onClick={() => setStep(1)} style={{ marginTop: 8, height: 36, padding: 0, border: 'none', background: 'transparent', color: BLUE, font: `700 14px ${FONT}`, cursor: 'pointer' }}>Edit client</button>
              </div>
              <div style={card}>
                {isNC && base > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '8px 0', borderBottom: '1px solid #EDF1F7' }}>
                    <span>Fixtures: {houses} × {fixtures} × {money(num(pricePerFixture))}</span><strong>{money(base)}</strong>
                  </div>
                )}
                {items.map(i => (
                  <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '8px 0', borderBottom: '1px solid #EDF1F7' }}>
                    <span>{i.name} <span style={{ color: MUTED }}>× {num(i.qty)}</span></span><strong>{money(num(i.qty) * num(i.unit))}</strong>
                  </div>
                ))}
                {custom.filter(a => a.desc.trim()).map((a, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '8px 0', borderBottom: '1px solid #EDF1F7' }}>
                    <span>{a.desc} <span style={{ color: MUTED }}>× {num(a.qty)}</span></span><strong>{money(num(a.qty) * num(a.unit))}</strong>
                  </div>
                ))}
                <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                  <Field title='Discount ($)'><input inputMode='decimal' value={discount} onChange={e => setDiscount(e.target.value)} placeholder='$0' style={{ ...input, width: 140 }} /></Field>
                  <Field title='Sales tax (%)'><input inputMode='decimal' value={taxRate} onChange={e => setTaxRate(e.target.value)} placeholder='0' style={{ ...input, width: 120 }} /></Field>
                </div>
                {(discountValue > 0 || taxAmount > 0) && (
                  <div style={{ marginTop: 10, fontSize: 15 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: MUTED }}>Subtotal</span><span>{money(subtotal)}</span></div>
                    {discountValue > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: MUTED }}>Discount</span><span style={{ color: '#1B7F4B' }}>−{money(discountValue)}</span></div>}
                    {taxAmount > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: MUTED }}>Sales tax ({taxValue}%)</span><span>{money(Math.round(taxAmount * 100) / 100)}</span></div>}
                  </div>
                )}
                <button type='button' onClick={() => setStep(2)} style={{ marginTop: 8, height: 36, padding: 0, border: 'none', background: 'transparent', color: BLUE, font: `700 14px ${FONT}`, cursor: 'pointer' }}>Edit services</button>
              </div>
              <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 16, fontWeight: 800 }}>Payment schedule</div>
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${isNC ? 3 : 2}, minmax(0, 1fr))`, gap: 10 }}>
                  {(isNC ? [['underground', 'Underground'], ['rough', 'Rough-in'], ['trim', 'Trim']] : [['start', 'At start'], ['finish', 'At finish']]).map(([k, lbl]) => (
                    <label key={k} style={{ background: '#F5F8FC', borderRadius: 12, padding: 10, textAlign: 'center' }}>
                      <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: MUTED }}>{lbl}</span>
                      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2, marginTop: 4 }}>
                        <input inputMode='numeric' value={phases[k]} onChange={e => setPhases(p => ({ ...p, [k]: Math.round(num(e.target.value)) }))}
                          style={{ ...input, width: 64, height: 42, textAlign: 'center', padding: 0, fontWeight: 800 }} />%
                      </span>
                      <span style={{ display: 'block', fontSize: 14, fontWeight: 700, marginTop: 6 }}>{money(Math.round(phaseBase * mult * phases[k]) / 100)}</span>
                    </label>
                  ))}
                </div>
                {phaseSum !== 100 && <div style={{ color: '#B85F00', fontSize: 14, fontWeight: 700 }}>These add up to {phaseSum}%. They must add up to 100%.</div>}
                {isNC && itemsTotal + customTotal > 0 && <div style={{ fontSize: 13, color: MUTED }}>Extra services and items ({money(Math.round((itemsTotal + customTotal) * mult * 100) / 100)}) are billed on their own, outside the phases.</div>}
              </div>
            </>
          )}

          {saved && (
            <>
              <div style={{ ...card, textAlign: 'center', padding: 24 }}>
                <div style={{ width: 56, height: 56, borderRadius: 28, background: '#E6F6EE', color: '#1B7F4B', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, fontWeight: 800 }} aria-hidden='true'>✓</div>
                <h2 style={{ margin: '12px 0 4px', fontSize: 22, fontWeight: 800 }}>Quote {docNumber} saved</h2>
                <div style={{ fontSize: 15, color: MUTED }}>{client} · {money(total)}</div>
              </div>
              <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 16, fontWeight: 800 }}>Send it to the client to sign</div>
                {!sigLink ? (
                  <button type='button' onClick={makeSignatureLink} disabled={sigBusy} style={primaryBtn(sigBusy)}>{sigBusy ? 'Creating link…' : 'Get signature link'}</button>
                ) : (
                  <>
                    <input readOnly value={sigLink} onFocus={e => e.target.select()} style={{ ...input, fontSize: 14 }} />
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
                      <a href={`sms:?&body=${encodeURIComponent(shareText)}`} style={{ ...secondaryBtn, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>Text message</a>
                      <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target='_blank' rel='noopener noreferrer' style={{ ...secondaryBtn, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>WhatsApp</a>
                      <button type='button' onClick={() => navigator.clipboard.writeText(shareText).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })} style={secondaryBtn}>{copied ? 'Copied ✓' : 'Copy message'}</button>
                    </div>
                    <div style={{ fontSize: 13, color: MUTED }}>The client opens the link, signs with a finger, and it shows up as signed in FieldQuote.</div>
                  </>
                )}
              </div>
              <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 16, fontWeight: 800 }}>More options</div>
                <div style={{ fontSize: 14, color: MUTED }}>Email with PDF, photos, price options, convert to invoice.</div>
                <button type='button' onClick={() => onOpenFull(saved)} style={secondaryBtn}>Open full quote</button>
                <button type='button' onClick={onClose} style={{ ...secondaryBtn, border: 'none', color: BLUE }}>Back to Home</button>
              </div>
            </>
          )}

          {error && <div role='alert' style={{ background: '#FDECEC', border: '1px solid #F5C2C2', color: '#C62828', borderRadius: 12, padding: '12px 14px', fontWeight: 600 }}>{error}</div>}
        </div>
      </main>

      {!saved && (
        <footer style={{ position: 'absolute', left: 0, right: 0, bottom: 0, background: '#FFFFFF', borderTop: '1px solid #E3E9F2', padding: '12px 16px calc(12px + env(safe-area-inset-bottom))' }}>
          <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: '0 0 auto' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: MUTED }}>Total</div>
              <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.4px' }}>{money(total)}</div>
            </div>
            {step > 1 && <button type='button' onClick={() => { setError(''); setStep(s => s - 1) }} style={{ ...secondaryBtn, marginLeft: 'auto' }}>Back</button>}
            {step < 3
              ? <button type='button' onClick={next} style={{ ...primaryBtn(false), marginLeft: step > 1 ? 0 : 'auto', maxWidth: 260 }}>Next</button>
              : <button type='button' onClick={save} disabled={saving} style={{ ...primaryBtn(saving), maxWidth: 260 }}>{saving ? 'Saving…' : 'Save quote'}</button>}
          </div>
        </footer>
      )}
    </div>
  )
}
