import { useEffect, useState } from 'react'
import type { SwMessage, SwStatus } from './messages'

function ask(worker: ServiceWorker, message: SwMessage): Promise<SwStatus> {
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = (event) => resolve(event.data as SwStatus)
    worker.postMessage(message, [channel.port2])
  })
}

const newestWorker = (reg: ServiceWorkerRegistration) => reg.waiting ?? reg.active

/** Frissítést keres induláskor és előtérbe kerüléskor. Magától sosem vált verziót. */
export function useAppUpdate() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>()
  const [updateReady, setUpdateReady] = useState(false)

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    let stopped = false
    let reg: ServiceWorkerRegistration | undefined

    const refreshStatus = async () => {
      const worker = reg && newestWorker(reg)
      if (!worker) return
      const status = await ask(worker, 'status')
      if (!stopped) setUpdateReady(status.updateReady)
    }

    const watchInstalling = () => {
      const worker = reg?.installing
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed') void refreshStatus()
      })
    }

    const onVisible = () => {
      // Net nélkül a keresés hibát dob: ilyenkor egyszerűen marad a mostani verzió.
      if (document.visibilityState === 'visible') reg?.update().catch(() => {})
    }

    const start = async () => {
      const base = import.meta.env.BASE_URL
      const found = await navigator.serviceWorker.register(`${base}sw.js`, {
        scope: base,
        updateViaCache: 'none',
      })
      if (stopped) return
      reg = found
      setRegistration(found)
      found.addEventListener('updatefound', watchInstalling)
      watchInstalling()
      await refreshStatus()
      onVisible()
    }

    start().catch((error) => console.error('A net nélküli mód nem indult el:', error))
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      reg?.removeEventListener('updatefound', watchInstalling)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const applyUpdate = async () => {
    const worker = registration && newestWorker(registration)
    if (!worker) return
    await ask(worker, 'use-this-version')
    window.location.reload()
  }

  return { updateReady, applyUpdate }
}
