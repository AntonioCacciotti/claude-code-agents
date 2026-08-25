import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchServerTime } from './api'

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response
}

describe('fetchServerTime', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('resolves ok:true with mapped fields on a valid 200 response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          current_time: '2026-08-25T12:00:00.000Z',
          unix_timestamp: 1787745600.123,
        }),
      ),
    )

    const result = await fetchServerTime()

    expect(result).toEqual({
      ok: true,
      time: {
        currentTime: '2026-08-25T12:00:00.000Z',
        unixTimestamp: 1787745600.123,
      },
    })
  })

  it('resolves ok:false with the server-provided message on a non-200 with a valid error body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(500, { error: 'Server is on fire' })),
    )

    const result = await fetchServerTime()

    expect(result).toEqual({ ok: false, error: 'Server is on fire' })
  })

  it('falls back to a generic message on a non-200 with a malformed error body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(500, { unexpected: 'shape' })),
    )

    const result = await fetchServerTime()

    expect(result).toEqual({ ok: false, error: 'Something went wrong' })
  })

  it('falls back to a generic message on a non-200 with an error field of the wrong type', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(500, { error: 12345 })),
    )

    const result = await fetchServerTime()

    expect(result).toEqual({ ok: false, error: 'Something went wrong' })
  })

  it('resolves ok:false distinctly when fetch rejects (network failure)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    const result = await fetchServerTime()

    expect(result).toEqual({ ok: false, error: 'Unable to reach server time service' })
  })

  it('resolves ok:false when the 200 body is missing current_time', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(200, { unix_timestamp: 1787745600 })),
    )

    const result = await fetchServerTime()

    expect(result).toEqual({
      ok: false,
      error: 'Received an unexpected response from the server',
    })
  })

  it('resolves ok:false when the 200 body has a wrong-typed unix_timestamp', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          current_time: '2026-08-25T12:00:00.000Z',
          unix_timestamp: '1787745600',
        }),
      ),
    )

    const result = await fetchServerTime()

    expect(result).toEqual({
      ok: false,
      error: 'Received an unexpected response from the server',
    })
  })

  it('resolves ok:false when the 200 body is entirely malformed (null)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, null)))

    const result = await fetchServerTime()

    expect(result).toEqual({
      ok: false,
      error: 'Received an unexpected response from the server',
    })
  })

  it('resolves ok:false when response.json() itself throws (invalid JSON body)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.reject(new SyntaxError('Unexpected end of JSON input')),
      } as unknown as Response),
    )

    const result = await fetchServerTime()

    expect(result).toEqual({ ok: false, error: 'Unable to reach server time service' })
  })
})
