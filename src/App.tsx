import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle, ArrowRight, CalendarDays, CheckCircle2, Clock3, ExternalLink,
  FileText, Plane, Plus, RefreshCw, Search, ShieldCheck, XCircle,
} from 'lucide-react'
import { buildFormUrl, formatTwd, loadDashboardData, loadSiteConfig } from './data'
import type { DashboardData, Invitation, InvitationStatus, SiteConfig } from './types'

const emptyConfig: SiteConfig = {
  organizationName: 'Visiting Scholar Program', activeCsvUrl: '', archiveCsvUrl: '',
  googleFormUrl: '', googleFormInvitationIdEntry: '', demoMode: true,
}

function formatDate(value: string): string {
  if (!value) return 'Date to be confirmed'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric' }).format(date)
}

function formatDateRange(start: string, end: string): string {
  return `${formatDate(start)} — ${formatDate(end)}`
}

function formatTimestamp(value: Date | null): string {
  if (!value) return 'Not updated yet'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(value)
}

function resultLabel(status: InvitationStatus): string {
  if (status === 'SUCCESS') return 'Successful'
  if (status === 'FAILED') return 'Unsuccessful'
  return 'In progress'
}

function InvitationCard({ invitation, slot, onReport }: {
  invitation: Invitation
  slot: number
  onReport: (id: string) => void
}) {
  return (
    <article className="invitation-card">
      <div className="card-top">
        <span className="slot">{String(slot).padStart(2, '0')}</span>
        <span className="status"><i /> IN PROGRESS</span>
      </div>
      <p className="inviter">Invited by {invitation.inviterName}</p>
      <h3>{invitation.inviteeName}</h3>
      <dl>
        <div><dt><CalendarDays size={16} /> EXPECTED VISIT</dt><dd>{formatDateRange(invitation.visitStart, invitation.visitEnd)}</dd></div>
        <div><dt><Plane size={16} /> ROUND-TRIP FLIGHT</dt><dd>{invitation.flightOrigin} ↔ {invitation.flightDestination} · {invitation.cabinClass}</dd></div>
      </dl>
      <div className="cost-breakdown">
        <span>Airfare {formatTwd(invitation.airfareTwd)}</span>
        <span>Other {formatTwd(invitation.otherExpenseTwd)}</span>
      </div>
      <div className="card-total"><span>ESTIMATED TOTAL</span><strong>{formatTwd(invitation.expectedTotalTwd)}</strong></div>
      <button className="card-link" type="button" onClick={() => onReport(invitation.invitationId)}>
        Report outcome <ArrowRight size={15} />
      </button>
      <span className="record-id">{invitation.invitationId}</span>
    </article>
  )
}

function EmptySlot({ slot, canAdd }: { slot: number; canAdd: boolean }) {
  return (
    <article className="invitation-card empty">
      <span className="slot">{String(slot).padStart(2, '0')}</span>
      <div className="empty-mark">＋</div>
      <h3>Slot available</h3>
      <p>A new visiting scholar invitation can be added.</p>
      {canAdd && <a href="#report">Add invitation</a>}
    </article>
  )
}

export default function App() {
  const [config, setConfig] = useState<SiteConfig>(emptyConfig)
  const [data, setData] = useState<DashboardData>({ active: [], archive: [], lastUpdated: new Date() })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [selectedInvitationId, setSelectedInvitationId] = useState('')
  const [resultFilter, setResultFilter] = useState<'ALL' | 'SUCCESS' | 'FAILED'>('ALL')
  const [yearFilter, setYearFilter] = useState('ALL')
  const [search, setSearch] = useState('')

  const refresh = useCallback(async (initial = false) => {
    if (initial) setLoading(true)
    else setRefreshing(true)
    setError('')
    try {
      const nextConfig = initial ? await loadSiteConfig() : config
      const nextData = await loadDashboardData(nextConfig)
      setConfig(nextConfig)
      setData(nextData)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Invitation data is temporarily unavailable.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [config])

  useEffect(() => { void refresh(true) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const years = useMemo(() => Array.from(new Set(
    data.archive.map((item) => (item.closedAt || item.visitStart).slice(0, 4)).filter(Boolean),
  )).sort((a, b) => b.localeCompare(a)), [data.archive])

  const filteredArchive = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('en-US')
    return data.archive.filter((item) => {
      const year = (item.closedAt || item.visitStart).slice(0, 4)
      return (resultFilter === 'ALL' || item.status === resultFilter)
        && (yearFilter === 'ALL' || year === yearFilter)
        && (!query || [item.inviterName, item.inviteeName, item.invitationId]
          .some((value) => value.toLocaleLowerCase('en-US').includes(query)))
    })
  }, [data.archive, resultFilter, yearFilter, search])

  const formUrl = buildFormUrl(config, selectedInvitationId)
  const formExternalUrl = useMemo(() => {
    if (!formUrl) return ''
    const url = new URL(formUrl)
    url.searchParams.delete('embedded')
    return url.toString()
  }, [formUrl])
  const isFull = data.active.length >= 4

  function reportResult(id: string) {
    setSelectedInvitationId(id)
    window.setTimeout(() => document.getElementById('report')?.scrollIntoView({ behavior: 'smooth' }), 0)
  }

  return (
    <main>
      {config.demoMode && <div className="demo-banner">DEMO MODE — Sample records are shown until Google Workspace is connected.</div>}
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Back to top"><span className="brand-mark">VS</span><span>Visiting Scholar Invitations</span></a>
        <nav aria-label="Primary navigation"><a href="#active">Active</a><a href="#report">Submit update</a><a href="#archive">Archive</a></nav>
      </header>

      <section className="hero" id="top">
        <div className="hero-kicker"><span /> VISITING SCHOLAR PROGRAM</div>
        <h1>Every invitation,<br /><em>clearly in view.</em></h1>
        <p>Keep visiting scholar invitations, expected travel, and spending in one place—so academic exchange can move forward with clarity.</p>
        <div className="hero-actions">
          {!isFull && <a className="button button-primary" href="#report">Add invitation <Plus size={17} /></a>}
          <a className="button button-secondary" href="#active">View invitations <ArrowRight size={17} /></a>
        </div>
        <div className="public-note"><ShieldCheck size={16} /> Invitation details are public to anyone with this URL.</div>
      </section>

      <section className="section active-section" id="active" aria-labelledby="active-title">
        <div className="section-heading">
          <div><span className="eyebrow">CURRENT INVITATIONS</span><h2 id="active-title">Invitations in progress</h2></div>
          <div className="heading-tools">
            <div className="last-updated"><Clock3 size={14} /> Updated {formatTimestamp(data.lastUpdated)}</div>
            <button className="refresh-button" type="button" onClick={() => void refresh()} disabled={refreshing}><RefreshCw size={15} className={refreshing ? 'spin' : ''} /> {refreshing ? 'Refreshing' : 'Refresh'}</button>
            <div className="capacity"><strong>{data.active.length}</strong><span>/ 4</span><small>ACTIVE</small></div>
          </div>
        </div>

        {error && <div className="alert error-alert" role="alert"><AlertCircle size={19} /><div><strong>Unable to load data</strong><span>{error}</span></div><button type="button" onClick={() => void refresh()}>Try again</button></div>}
        {isFull && <div className="alert capacity-alert"><AlertCircle size={19} /><div><strong>All four invitation slots are currently in use.</strong><span>Report an outcome before adding another invitation.</span></div></div>}

        {loading ? (
          <div className="invitation-grid" aria-label="Loading invitation data">{[1, 2, 3, 4].map((slot) => <div className="invitation-card skeleton-card" key={slot} />)}</div>
        ) : (
          <div className="invitation-grid">
            {data.active.map((item, index) => <InvitationCard invitation={item} slot={index + 1} onReport={reportResult} key={item.invitationId} />)}
            {Array.from({ length: Math.max(0, 4 - data.active.length) }, (_, index) => <EmptySlot slot={data.active.length + index + 1} canAdd={!isFull} key={`empty-${index}`} />)}
          </div>
        )}
      </section>

      <section className="report-section" id="report" aria-labelledby="report-title">
        <div className="report-copy">
          <span className="eyebrow">SUBMIT AN UPDATE</span><h2 id="report-title">Report an invitation</h2>
          <p>Sign in with an authorized Google account to add an invitation or report its outcome. Every submission is retained in the original response log.</p>
          <ol>
            <li><span>01</span><div><strong>Submit details</strong><p>Enter dates, flight terms, and estimated expenses.</p></div></li>
            <li><span>02</span><div><strong>Automatic checks</strong><p>The system verifies capacity and ownership before updating.</p></div></li>
            <li><span>03</span><div><strong>Report outcome</strong><p>The original inviter closes the record when a decision is made.</p></div></li>
          </ol>
          {selectedInvitationId && <div className="selected-record"><CheckCircle2 size={18} /> Reporting outcome for <strong>{selectedInvitationId}</strong></div>}
        </div>
        <div className="form-frame-wrap">
          {formUrl ? <><iframe title="Visiting scholar invitation report form" src={formUrl} className="form-frame" key={formUrl} /><a className="external-form-link" href={formExternalUrl} target="_blank" rel="noreferrer">Form not displaying? Open in a new window <ExternalLink size={15} /></a></> : <div className="form-placeholder"><FileText size={32} /><h3>Google Form not connected</h3><p>Complete the Google Workspace setup in the README to display the restricted form here.</p></div>}
        </div>
      </section>

      <section className="section archive-section" id="archive" aria-labelledby="archive-title">
        <div className="section-heading archive-heading"><div><span className="eyebrow">INVITATION ARCHIVE</span><h2 id="archive-title">Invitation archive</h2></div><p>Successful and unsuccessful invitations are retained as a reference for future planning.</p></div>
        <div className="filters" aria-label="Archive filters">
          <label className="search-field"><Search size={16} /><span className="sr-only">Search by name or invitation ID</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or invitation ID" /></label>
          <label><span className="sr-only">Filter by outcome</span><select value={resultFilter} onChange={(event) => setResultFilter(event.target.value as typeof resultFilter)}><option value="ALL">All outcomes</option><option value="SUCCESS">Successful</option><option value="FAILED">Unsuccessful</option></select></label>
          <label><span className="sr-only">Filter by year</span><select value={yearFilter} onChange={(event) => setYearFilter(event.target.value)}><option value="ALL">All years</option>{years.map((year) => <option value={year} key={year}>{year}</option>)}</select></label>
          <span className="result-count">{filteredArchive.length} records</span>
        </div>
        <div className="archive-table-wrap">
          {filteredArchive.length ? <table><thead><tr><th>OUTCOME</th><th>INVITATION</th><th>EXPECTED VISIT</th><th>FLIGHT</th><th>ESTIMATED TOTAL</th><th>CLOSED</th></tr></thead><tbody>{filteredArchive.map((item) => <tr key={item.invitationId}>
            <td data-label="Outcome"><span className={`result-badge ${item.status.toLowerCase()}`}>{item.status === 'SUCCESS' ? <CheckCircle2 size={14} /> : <XCircle size={14} />}{resultLabel(item.status)}</span></td>
            <td data-label="Invitation"><strong>{item.inviteeName}</strong><small>{item.inviterName} · {item.invitationId}</small></td>
            <td data-label="Expected visit">{formatDateRange(item.visitStart, item.visitEnd)}</td>
            <td data-label="Flight">{item.flightOrigin} ↔ {item.flightDestination}<small>{item.cabinClass} · {formatTwd(item.airfareTwd)}</small></td>
            <td data-label="Estimated total"><strong>{formatTwd(item.expectedTotalTwd)}</strong><small>Other {formatTwd(item.otherExpenseTwd)}</small></td>
            <td data-label="Closed">{formatDate(item.closedAt)}</td>
          </tr>)}</tbody></table> : <div className="empty-archive"><Search size={25} /><h3>No matching records</h3><p>Try changing the search or filter criteria.</p></div>}
        </div>
      </section>

      <footer><div><span className="brand-mark">VS</span><strong>{config.organizationName}</strong></div><p>This page is public. If a record is incorrect, the original inviter should update it through the report form.</p><a href="#top">Back to top ↑</a></footer>
    </main>
  )
}
