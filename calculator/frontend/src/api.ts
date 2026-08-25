export type Operator = '+' | '-' | '*' | '/'

export type CalculateOutcome =
  | { ok: true; result: number }
  | { ok: false; error: string }

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  'http://localhost:8000'

/**
 * Sends the two operands and the operator to the backend and returns the
 * outcome. All arithmetic happens server-side — this function never
 * computes a result itself.
 */
export async function calculate(
  operand1: number,
  operand2: number,
  operator: Operator,
): Promise<CalculateOutcome> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operand1, operand2, operator }),
    })

    const data: unknown = await response.json()

    if (!response.ok) {
      const message =
        typeof data === 'object' &&
        data !== null &&
        'error' in data &&
        typeof (data as { error: unknown }).error === 'string'
          ? (data as { error: string }).error
          : 'Something went wrong'
      return { ok: false, error: message }
    }

    const result =
      typeof data === 'object' && data !== null && 'result' in data
        ? (data as { result: unknown }).result
        : undefined

    if (typeof result !== 'number') {
      return { ok: false, error: 'Received an unexpected response from the server' }
    }

    return { ok: true, result }
  } catch {
    return { ok: false, error: 'Unable to reach calculator service' }
  }
}
