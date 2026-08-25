import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ServerTime from './ServerTime'
import { fetchServerTime, type ServerTimeOutcome } from './api'

vi.mock('./api', () => ({
  fetchServerTime: vi.fn(),
}))

const mockedFetchServerTime = vi.mocked(fetchServerTime)

// Creates a promise the test can resolve/reject on demand, so we can
// observe the in-flight loading state before completing the fetch.
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const SUCCESS_OUTCOME: ServerTimeOutcome = {
  ok: true,
  time: { currentTime: '2026-08-25T12:00:00.000Z', unixTimestamp: 1787745600 },
}

const ERROR_OUTCOME: ServerTimeOutcome = {
  ok: false,
  error: 'Unable to reach server time service',
}

describe('ServerTime', () => {
  beforeEach(() => {
    mockedFetchServerTime.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows an accessible loading state on initial render', () => {
    const { promise } = deferred<ServerTimeOutcome>()
    mockedFetchServerTime.mockReturnValue(promise)

    render(<ServerTime />)

    expect(screen.getByRole('status')).toHaveTextContent(/loading/i)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('replaces the loading state with the success state once the fetch resolves', async () => {
    mockedFetchServerTime.mockResolvedValue(SUCCESS_OUTCOME)

    render(<ServerTime />)

    await waitFor(() => {
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })

    expect(screen.getByText('2026-08-25T12:00:00.000Z')).toBeInTheDocument()
    const expectedLocal = new Date('2026-08-25T12:00:00.000Z').toLocaleString()
    expect(screen.getByText(expectedLocal)).toBeInTheDocument()
  })

  it('renders a role="alert" error state with a human-readable message on failure', async () => {
    mockedFetchServerTime.mockResolvedValue(ERROR_OUTCOME)

    render(<ServerTime />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/unable to reach server time service/i)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('distinguishes error from success via role, not just text styling', async () => {
    mockedFetchServerTime.mockResolvedValue(ERROR_OUTCOME)
    render(<ServerTime />)

    const alert = await screen.findByRole('alert')
    expect(alert.getAttribute('role')).toBe('alert')
    // A success render would not expose a role="alert" node at all.
    expect(screen.queryByRole('alert', { hidden: true })).toBe(alert)
  })

  it('exposes the Refresh button by accessible name and it is keyboard-focusable', async () => {
    mockedFetchServerTime.mockResolvedValue(SUCCESS_OUTCOME)
    const user = userEvent.setup()
    render(<ServerTime />)

    await screen.findByRole('button', { name: /refresh/i })
    const button = screen.getByRole('button', { name: /refresh/i })

    await user.tab()
    expect(button).toHaveFocus()
  })

  it('disables the Refresh button while a refresh is in flight and re-enables after', async () => {
    mockedFetchServerTime.mockResolvedValueOnce(SUCCESS_OUTCOME)
    const user = userEvent.setup()
    render(<ServerTime />)

    const button = await screen.findByRole('button', { name: /^refresh$/i })
    expect(button).toBeEnabled()

    const { promise, resolve } = deferred<ServerTimeOutcome>()
    mockedFetchServerTime.mockReturnValueOnce(promise)

    await user.click(button)

    expect(screen.getByRole('button')).toBeDisabled()
    expect(screen.getByRole('status')).toBeInTheDocument()

    resolve(SUCCESS_OUTCOME)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^refresh$/i })).toBeEnabled()
    })
  })

  it('recovers to the success state when Refresh is retried after a prior error', async () => {
    mockedFetchServerTime.mockResolvedValueOnce(ERROR_OUTCOME)
    const user = userEvent.setup()
    render(<ServerTime />)

    await screen.findByRole('alert')

    mockedFetchServerTime.mockResolvedValueOnce(SUCCESS_OUTCOME)
    const button = screen.getByRole('button', { name: /refresh/i })
    await user.click(button)

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
    expect(screen.getByText('2026-08-25T12:00:00.000Z')).toBeInTheDocument()
  })

  it('does not glitch into a stuck or duplicated state on a rapid double-click of Refresh', async () => {
    mockedFetchServerTime.mockResolvedValueOnce(SUCCESS_OUTCOME)
    render(<ServerTime />)

    const button = await screen.findByRole('button', { name: /^refresh$/i })

    mockedFetchServerTime.mockResolvedValue(SUCCESS_OUTCOME)

    // Fire two clicks back-to-back with no await in between (true rapid
    // double-click, unlike userEvent.click which awaits pointer sequencing
    // and would let the first fetch settle before the second click lands).
    fireEvent.click(button)
    fireEvent.click(button)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^refresh$/i })).toBeEnabled()
    })

    // The button disables synchronously (before the fetch's microtask
    // resolves), so the second click should be a no-op: only one extra
    // fetch beyond the initial mount fetch.
    expect(mockedFetchServerTime).toHaveBeenCalledTimes(2) // initial mount + one refresh
    expect(screen.getAllByText('2026-08-25T12:00:00.000Z')).toHaveLength(1)
  })
})
