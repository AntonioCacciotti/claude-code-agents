import { useCallback, useEffect, useState } from 'react'
import { fetchServerTime, type ServerTime as ServerTimeData } from './api'
import './ServerTime.css'

type Status =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'success'; time: ServerTimeData }

function ServerTime() {
  const [status, setStatus] = useState<Status>({ kind: 'loading' })

  // Performs the fetch and records the outcome. Does not itself flip the
  // status to "loading" — the initial render already starts in that state,
  // and the refresh handler sets it explicitly before calling this.
  const runFetch = useCallback(async () => {
    const outcome = await fetchServerTime()
    if (outcome.ok) {
      setStatus({ kind: 'success', time: outcome.time })
    } else {
      setStatus({ kind: 'error', message: outcome.error })
    }
  }, [])

  useEffect(() => {
    // Fetching on mount and setting state on completion is the intended
    // pattern here (no data-fetching library in this project) — the
    // eventual setState happens after an await, not synchronously.
    // oxlint-disable-next-line react/set-state-in-effect
    runFetch()
  }, [runFetch])

  const handleRefresh = useCallback(() => {
    setStatus({ kind: 'loading' })
    runFetch()
  }, [runFetch])

  const isLoading = status.kind === 'loading'

  return (
    <section className="server-time" aria-labelledby="server-time-heading">
      <h2 id="server-time-heading" className="server-time__heading">
        Current server time
      </h2>

      <div className="server-time__display-area">
        {status.kind === 'loading' && (
          <p className="server-time__status" role="status">
            Loading current time…
          </p>
        )}

        {status.kind === 'error' && (
          <p className="server-time__status server-time__status--error" role="alert">
            Couldn&rsquo;t load the current time: {status.message}
          </p>
        )}

        {status.kind === 'success' && (
          <div className="server-time__result" aria-live="polite">
            <p className="server-time__local">
              {new Date(status.time.currentTime).toLocaleString()}
            </p>
            <p className="server-time__iso">{status.time.currentTime}</p>
          </div>
        )}
      </div>

      <button
        type="button"
        className="server-time__refresh"
        onClick={handleRefresh}
        disabled={isLoading}
      >
        {isLoading ? 'Refreshing…' : 'Refresh'}
      </button>
    </section>
  )
}

export default ServerTime
