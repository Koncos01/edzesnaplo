import { describeEntry } from '../describeEntry'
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

type LineInputProps = {
  id: string
  value: string
  onChange: (value: string) => void
}

/** Szövegmező, amelybe az iPhone nem javít bele. */
export function LineInput({ id, value, onChange }: LineInputProps) {
  return (
    <input
      id={id}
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
