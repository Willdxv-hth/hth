import { useEffect, useState } from 'react'
import { listTickets, updateTicket, type SupportTicket } from '../support/client'
import { ApiError } from './client'

type InboxProps = { token: string; onExpired: () => void }

function Tickets({ token, onExpired }: InboxProps) {
  const [offset, setOffset] = useState(0)
  const [refresh, setRefresh] = useState(0)
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setTickets([])
    setHasMore(false)
    void listTickets(token, offset, controller.signal).then(result => {
      if (controller.signal.aborted) return
      setTickets(result.tickets)
      setHasMore(result.has_more)
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return
      if (cause instanceof ApiError && cause.status === 401) onExpired()
      else setError('The support inbox could not be loaded.')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [token, offset, refresh, onExpired])

  async function changeStatus(ticket: SupportTicket) {
    setUpdating(true)
    setError('')
    try {
      const updated = await updateTicket(token, ticket.reference, ticket.status === 'open' ? 'resolved' : 'open')
      setTickets(current => current.map(row => row.reference === updated.reference ? updated : row))
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onExpired()
      else setError('The new status could not be confirmed. Refresh the inbox and try again.')
    } finally {
      setUpdating(false)
    }
  }
  return <div id="dashboard-tickets">
    {loading && <p role="status">Loading tickets…</p>}
    {error && <p className="live-dashboard__form-error" role="alert">{error}</p>}
    {!loading && !error && !tickets.length && <p className="live-dashboard__empty">No tickets on this page.</p>}
    <ul className="live-dashboard__tickets">{tickets.map(ticket => <li key={ticket.reference}>
      <h4>{ticket.reference} · {ticket.status}</h4>
      <p><time dateTime={ticket.created_at}>{new Date(ticket.created_at).toLocaleString()}</time></p>
      <p className="live-dashboard__message">{ticket.message}</p>
      {ticket.reply_email && <p>Reply email · {ticket.reply_email}</p>}
      <p>Notification · {ticket.delivery_status} ({ticket.attempts} attempts)</p>
      <button type="button" className="live-dashboard__button" disabled={updating} onClick={() => { void changeStatus(ticket) }}>
        {ticket.status === 'open' ? 'Resolve' : 'Reopen'} {ticket.reference}
      </button>
    </li>)}</ul>
    <nav className="live-dashboard__inbox-actions" aria-label="Ticket pages">
      {offset > 0 && <button className="live-dashboard__button" disabled={loading || updating} onClick={() => setOffset(offset - 20)}>Previous page</button>}
      <button className="live-dashboard__button" disabled={loading || updating} onClick={() => setRefresh(current => current + 1)}>Refresh inbox</button>
      {hasMore && <button className="live-dashboard__button" disabled={loading || updating} onClick={() => setOffset(offset + 20)}>Next page</button>}
    </nav>
  </div>
}

export function TicketInbox(props: InboxProps) {
  const [open, setOpen] = useState(false)
  return <section className="live-dashboard__panel live-dashboard__sessions" aria-labelledby="dashboard-support">
    <div className="live-dashboard__session-heading">
      <div className="live-dashboard__panel-heading"><h3 id="dashboard-support">Support tickets</h3></div>
      <button type="button" aria-expanded={open} className="live-dashboard__button" onClick={() => setOpen(!open)}>{open ? 'Close inbox' : 'Open inbox'}</button>
    </div>
    {open && <Tickets {...props}/>}
  </section>
}
