import { useRef, useState, type FormEvent } from 'react'
import { useI18n } from '../i18n'
import { checkTicket, submitTicket } from './client'

function statusCode(error: unknown) {
  return error && typeof error === 'object' && 'status' in error ? error.status : undefined
}

export function SupportPanel({ standalone = false }: { standalone?: boolean }) {
  const { t } = useI18n()
  const [pending, setPending] = useState(false)
  const [reference, setReference] = useState('')
  const [message, setMessage] = useState('')
  const [replyEmail, setReplyEmail] = useState('')
  const [error, setError] = useState('')
  const [received, setReceived] = useState('')
  const [lookupResult, setLookupResult] = useState('')
  const submission = useRef<{ id: string; message: string; email: string } | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setReceived('')
    const body = message.trim()
    const email = replyEmail.trim()
    if (body.length < 5) {
      setError('Enter at least five characters.')
      return
    }
    setPending(true)
    setError('')
    try {
      if (!submission.current || submission.current.message !== body || submission.current.email !== email) {
        submission.current = { id: crypto.randomUUID(), message: body, email }
      }
      const receipt = await submitTicket({ request_id: submission.current.id, message: body, reply_email: email || null })
      setReceived(receipt.reference)
      setReference(receipt.reference)
      setLookupResult(receipt.status === 'resolved' ? 'Resolved' : 'Open request')
      setMessage('')
      setReplyEmail('')
      submission.current = null
    } catch (err) {
      const code = statusCode(err)
      setError(code === 429 ? 'Too many requests. Please try again later.'
        : code === 422 ? 'Check your message and reply email.'
          : 'Receipt could not be confirmed. Please try again.')
    } finally {
      setPending(false)
    }
  }

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setLookupResult('')
    try {
      const receipt = await checkTicket(reference.trim().toUpperCase())
      setLookupResult(receipt.status === 'resolved' ? 'Resolved' : 'Open request')
    } catch (err) {
      const code = statusCode(err)
      setLookupResult(code === 404 || code === 422 ? 'Ticket reference not found.'
        : code === 429 ? 'Too many requests. Please try again later.' : 'Status unavailable. Please try again.')
    } finally {
      setPending(false)
    }
  }

  return <fieldset className="access-panel-section support-panel">
    <legend>{standalone ? 'Contact Santadventure' : t('Support')}</legend>
    <details open={standalone || undefined}>
      <summary>{t('Send a support request')}</summary>
      <form onSubmit={submit}>
        <label>{t('Message')}
          <textarea required minLength={5} maxLength={2000} rows={4} value={message} disabled={pending}
            onChange={event => setMessage(event.currentTarget.value)} />
        </label>
        <p>{t('Describe the problem without sharing passwords or other private details.')}</p>
        <label>{t('Reply email (optional)')}
          <input type="email" autoComplete="email" maxLength={254} value={replyEmail} disabled={pending}
            onChange={event => setReplyEmail(event.currentTarget.value)} />
        </label>
        <p>{t('We save your ticket and email your message and optional reply address to Santadventure support.')}</p>
        <button className="access-button" type="submit" disabled={pending}>{pending ? '…' : t('Send request')}</button>
        {error && <p role="alert">{t(error)}</p>}
        <div role="status">{received && t('Request received. Save your reference: {reference}', { reference: received })}</div>
      </form>
    </details>
    <details>
      <summary>{t('Check request status')}</summary>
      <form onSubmit={lookup}>
        <label>{t('Ticket reference')}
          <input required disabled={pending} maxLength={32} value={reference} autoCapitalize="characters" spellCheck={false}
            onChange={event => { setReference(event.currentTarget.value); setLookupResult('') }} />
        </label>
        <button className="access-button" type="submit" disabled={pending}>{t('Check status')}</button>
        <div role="status">{lookupResult && t(lookupResult)}</div>
      </form>
    </details>
  </fieldset>
}
