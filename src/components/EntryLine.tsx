import type { Ref } from 'react'
import { describeEntry, fmt } from '../describeEntry'
import type { ParseResult, ParsedEntry } from '../parser/parseLine'

export function EntryText({ entry }: { entry: ParsedEntry }) {
  const { title, detail } = describeEntry(entry)
  return (
    <span>
      <strong>{title}:</strong> {detail}
    </span>
  )
}

/** Az értelmezett sor vagy a hibaüzenet. */
export function ParsePreview({ result }: { result: ParseResult | null }) {
  if (!result) return null
  return result.ok ? (
    <p>
      <EntryText entry={result.entry} />
    </p>
  ) : (
    <p className="hint">{result.error}</p>
  )
}

/** Naponta egy lépésszám lehet, ezért a felülírást előre jelezzük. */
export function StepsNotice({ current }: { current: number | undefined }) {
  if (current === undefined) return null
  return <p className="hint">Erre a napra már van: {fmt(current)} lépés. Mentéskor az új kerül a helyére.</p>
}

type LineInputProps = {
  id: string
  value: string
  onChange: (value: string) => void
  inputRef?: Ref<HTMLInputElement>
  onFocusChange?: (focused: boolean) => void
}

/** Szövegmező, amelybe az iPhone nem javít bele. */
export function LineInput({ id, value, onChange, inputRef, onFocusChange }: LineInputProps) {
  return (
    <input
      id={id}
      ref={inputRef}
      onFocus={() => onFocusChange?.(true)}
      onBlur={() => {
        // Kis késéssel, hogy a javaslatra koppintás előtt ne tűnjön el a lista.
        setTimeout(() => onFocusChange?.(document.activeElement?.id === id), 250)
      }}
      type="text"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder="húzódzkodás 4x8 +10"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      enterKeyHint="done"
      aria-describedby={`${id}-preview`}
    />
  )
}
