import { useEffect, useState } from 'react'
import { db } from './db'

export function ReviewModeration() {
  const [items, setItems] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [page, setPage] = useState(0)
  const [more, setMore] = useState(false)
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState(null)
  const [response, setResponse] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    const refresh = () => { if (!document.hidden) setVersion(value => value + 1) }
    const timer = window.setInterval(refresh, 15000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    setLoaded(false)
    setError('')
    db.from('guest_reviews').select('*').order('created_at',{ascending:false})
      .order('id',{ascending:false}).range(page*25,page*25+25).abortSignal(controller.signal)
      .then(({data,error}) => {
        if (controller.signal.aborted) return
        setItems(data?.slice(0,25) ?? [])
        setMore((data?.length ?? 0)>25)
        setError(error ? 'Could not load feedback.' : '')
        setLoaded(true)
      })
    return () => controller.abort()
  }, [page,version])

  async function moderate(item, action) {
    if (busy) return
    if (action === 'delete' && !window.confirm(`Permanently delete the review from ${item.name}? This also removes its response and cannot be undone.`)) return
    setBusy(true)
    setError('')
    setNotice('')
    const operation = action === 'delete' ? db.from('guest_reviews').delete()
      : db.from('guest_reviews').update({published:!item.published})
    const {error} = await operation.eq('id',item.id).select('id').single()
    setBusy(false)
    if (error) setError('Could not update this submission. Please try again.')
    else {
      setNotice(action === 'delete' ? 'Review deleted.' : item.published ? 'Review hidden from the website.' : 'Review is now visible on the website.')
      if (editing === item.id) setEditing(null)
      setVersion(value => value+1)
      if (action === 'delete' && items.length === 1 && page > 0) setPage(value => value - 1)
    }
  }

  async function saveResponse(event, item, remove = false) {
    event.preventDefault()
    if (busy) return
    const value = remove ? null : response.trim()
    if (!remove && (!value || value.length > 2000)) {
      setError('Enter a response between 1 and 2,000 characters.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const {error} = await db.from('guest_reviews').update({staff_response:value}).eq('id',item.id).select('id').single()
      if (error) throw error
      setEditing(null)
      setNotice(remove ? 'Response removed.' : item.published ? 'Response published below the review.' : 'Response saved. It will appear when the review is shown.')
      setVersion(value => value + 1)
    } catch {
      setError('Could not save the response. Please try again.')
    } finally { setBusy(false) }
  }

  return <section aria-labelledby="moderation-title" className="review-moderation">
    <h2 id="moderation-title">Manage reviews</h2>
    <p className="caption">Respond publicly, hide a review from the website, or permanently delete it.</p>
    <button className="plain" disabled={busy} onClick={() => setVersion(value => value+1)}>Refresh reviews</button>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!loaded ? <p role="status">Loading feedback…</p> : items.length === 0 && !error ? <p>No submissions on this page.</p> : null}
    {loaded && items.map(item => <article key={item.id}>
      <p className="caption">{item.kind === 'feedback' ? 'Private feedback' : item.published ? 'Published review' : 'Unpublished review'} · {item.rating}/5</p>
      <h3>{item.name}</h3><p className="request-message">{item.message}</p>
      {item.staff_response && <div className="review-response"><strong>Response from Prestige</strong><p>{item.staff_response}</p></div>}
      <div className="reply-actions">
        {item.kind === 'review' && <>
          <button className="button" disabled={busy} onClick={() => { setEditing(item.id); setResponse(item.staff_response || ''); setError(''); setNotice('') }}>{item.staff_response ? 'Edit response' : 'Respond to review'}</button>
          <button className="plain" disabled={busy} onClick={() => moderate(item,'publish')}>{item.published ? 'Hide review' : 'Show review'}</button>
        </>}
        <button className="plain review-delete" disabled={busy} onClick={() => moderate(item,'delete')}>Delete review</button>
      </div>
      {editing === item.id && <form className="review-response-form" onSubmit={event => saveResponse(event,item)}>
        <label htmlFor={`response-${item.id}`}>Response to {item.name}</label>
        <textarea id={`response-${item.id}`} value={response} onChange={event => setResponse(event.target.value)} maxLength={2000} rows={4} required disabled={busy}/>
        <p className="caption">Your response is public when this review is visible. Do not include private contact or booking details.</p>
        <div className="reply-actions"><button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save response'}</button>
          <button type="button" className="plain" disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
          {item.staff_response && <button type="button" className="plain review-delete" disabled={busy} onClick={event => saveResponse(event,item,true)}>Remove response</button>}
        </div>
      </form>}
    </article>)}
    <div className="pagination"><button className="plain" disabled={!page || busy} onClick={() => setPage(p => p-1)}>Previous</button><span>Page {page+1}</span><button className="plain" disabled={!more || busy} onClick={() => setPage(p => p+1)}>Next</button></div>
  </section>
}
