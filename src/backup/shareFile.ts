export type ShareResult = 'shared' | 'downloaded' | 'cancelled'

/**
 * A megosztás menüt nyitja meg; ahol ez nem elérhető, letölti a fájlt.
 * Közvetlenül a koppintásból kell hívni, előtte várakozás nélkül: az iPhone
 * csak így engedi megnyitni a menüt.
 */
export async function shareFile(name: string, content: string, type = 'application/json'): Promise<ShareResult> {
  const file = new File([content], name, { type })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      throw error
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return 'downloaded'
}
