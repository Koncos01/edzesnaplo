import { useAppUpdate } from '../pwa/useAppUpdate'

export function UpdateBanner() {
  const { updateReady, applyUpdate } = useAppUpdate()
  if (!updateReady) return null
  return (
    <button type="button" className="update-button" onClick={applyUpdate}>
      Új verzió elérhető
    </button>
  )
}
