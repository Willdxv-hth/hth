import { request } from '../analytics/client'

export type TicketStatus = 'open' | 'resolved'

export interface Receipt {
  reference: string
  status: TicketStatus
}

export interface SupportTicket extends Receipt {
  created_at: string
  message: string
  reply_email: string | null
  delivery_status: 'queued' | 'retry' | 'sent' | 'failed' | 'disabled'
  attempts: number
}

interface Submission {
  request_id: string
  message: string
  reply_email: string | null
}

export function submitTicket(body: Submission) {
  return request<Receipt>('/v1/support/tickets?email_copy=true', { method: 'POST', body })
}

export function checkTicket(reference: string) {
  return request<Receipt>('/v1/support/status', { method: 'POST', body: { reference } })
}

export function listTickets(token: string, offset = 0, signal?: AbortSignal) {
  return request<{ tickets: SupportTicket[]; has_more: boolean }>(`/v1/admin/tickets?offset=${offset}`, { token, signal })
}

export function updateTicket(token: string, reference: string, status: TicketStatus) {
  return request<SupportTicket>(`/v1/admin/tickets/${encodeURIComponent(reference)}`, {
    method: 'PATCH', token, body: { status },
  })
}
