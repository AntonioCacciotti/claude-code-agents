import { useState } from 'react'
import { calculate, type Operator } from './api'
import './Calculator.css'

function Calculator() {
  // The operand currently shown on the display / being typed.
  const [display, setDisplay] = useState('0')
  // First operand, captured once an operator is pressed.
  const [storedOperand, setStoredOperand] = useState<number | null>(null)
  // Operator pending between the two operands.
  const [operator, setOperator] = useState<Operator | null>(null)
  // True when the next digit/decimal press should start a brand new
  // number instead of appending to what's on the display (right after an
  // operator is pressed, or right after a result/error is shown).
  const [awaitingFreshEntry, setAwaitingFreshEntry] = useState(false)
  // True when `display` currently holds an error message rather than a number.
  const [isError, setIsError] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const resetAll = () => {
    setDisplay('0')
    setStoredOperand(null)
    setOperator(null)
    setAwaitingFreshEntry(false)
    setIsError(false)
  }

  const handleDigit = (digit: string) => {
    if (isLoading) return
    if (awaitingFreshEntry) {
      setDisplay(digit)
      setAwaitingFreshEntry(false)
      setIsError(false)
      return
    }
    setDisplay((prev) => (prev === '0' ? digit : prev + digit))
  }

  const handleDecimal = () => {
    if (isLoading) return
    if (awaitingFreshEntry) {
      setDisplay('0.')
      setAwaitingFreshEntry(false)
      setIsError(false)
      return
    }
    setDisplay((prev) => (prev.includes('.') ? prev : prev + '.'))
  }

  const handleOperator = (nextOperator: Operator) => {
    if (isLoading || isError) return
    const current = Number.parseFloat(display)
    if (Number.isNaN(current)) return
    setStoredOperand(current)
    setOperator(nextOperator)
    setAwaitingFreshEntry(true)
  }

  const handleClear = () => {
    resetAll()
  }

  const handleEquals = async () => {
    if (isLoading || isError) return
    if (operator === null || storedOperand === null) return

    const operand2 = Number.parseFloat(display)
    if (Number.isNaN(operand2)) return

    setIsLoading(true)
    const outcome = await calculate(storedOperand, operand2, operator)
    setIsLoading(false)

    setStoredOperand(null)
    setOperator(null)
    setAwaitingFreshEntry(true)

    if (outcome.ok) {
      setIsError(false)
      setDisplay(String(outcome.result))
    } else {
      setIsError(true)
      setDisplay(outcome.error)
    }
  }

  const pendingExpression =
    operator !== null && storedOperand !== null
      ? `${storedOperand} ${operator}`
      : ' '

  return (
    <div className="calculator">
      <div className="calculator__display-area">
        <div className="calculator__pending" aria-hidden="true">
          {pendingExpression}
        </div>
        <output
          className={`calculator__display${isError ? ' calculator__display--error' : ''}`}
          aria-live="polite"
        >
          {isLoading ? 'Calculating…' : display}
        </output>
      </div>

      <div className="calculator__keypad">
        <button
          type="button"
          className="key key--clear key--span-3"
          onClick={handleClear}
          disabled={isLoading}
        >
          C
        </button>
        <button
          type="button"
          className="key key--operator"
          aria-label="Divide"
          onClick={() => handleOperator('/')}
          disabled={isLoading}
          aria-pressed={operator === '/'}
        >
          ÷
        </button>

        <button type="button" className="key" onClick={() => handleDigit('7')} disabled={isLoading}>
          7
        </button>
        <button type="button" className="key" onClick={() => handleDigit('8')} disabled={isLoading}>
          8
        </button>
        <button type="button" className="key" onClick={() => handleDigit('9')} disabled={isLoading}>
          9
        </button>
        <button
          type="button"
          className="key key--operator"
          aria-label="Multiply"
          onClick={() => handleOperator('*')}
          disabled={isLoading}
          aria-pressed={operator === '*'}
        >
          ×
        </button>

        <button type="button" className="key" onClick={() => handleDigit('4')} disabled={isLoading}>
          4
        </button>
        <button type="button" className="key" onClick={() => handleDigit('5')} disabled={isLoading}>
          5
        </button>
        <button type="button" className="key" onClick={() => handleDigit('6')} disabled={isLoading}>
          6
        </button>
        <button
          type="button"
          className="key key--operator"
          aria-label="Subtract"
          onClick={() => handleOperator('-')}
          disabled={isLoading}
          aria-pressed={operator === '-'}
        >
          −
        </button>

        <button type="button" className="key" onClick={() => handleDigit('1')} disabled={isLoading}>
          1
        </button>
        <button type="button" className="key" onClick={() => handleDigit('2')} disabled={isLoading}>
          2
        </button>
        <button type="button" className="key" onClick={() => handleDigit('3')} disabled={isLoading}>
          3
        </button>
        <button
          type="button"
          className="key key--operator"
          aria-label="Add"
          onClick={() => handleOperator('+')}
          disabled={isLoading}
          aria-pressed={operator === '+'}
        >
          +
        </button>

        <button type="button" className="key key--span-2" onClick={() => handleDigit('0')} disabled={isLoading}>
          0
        </button>
        <button type="button" className="key" aria-label="Decimal point" onClick={handleDecimal} disabled={isLoading}>
          .
        </button>
        <button
          type="button"
          className="key key--equals"
          aria-label="Equals"
          onClick={handleEquals}
          disabled={isLoading || operator === null}
        >
          =
        </button>
      </div>
    </div>
  )
}

export default Calculator
