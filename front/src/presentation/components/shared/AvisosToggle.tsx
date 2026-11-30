import { useEffect, useState } from 'react'
import { BellIcon } from '@phosphor-icons/react'

type Estado = 'no-soportado' | NotificationPermission

const leerEstado = (): Estado =>
  'Notification' in window && 'serviceWorker' in navigator ? Notification.permission : 'no-soportado'

// Pide el permiso de la Notification API y muestra la notificación desde el Service Worker.
export default function AvisosToggle() {
  const [estado, setEstado] = useState<Estado>('no-soportado')

  useEffect(() => setEstado(leerEstado()), [])

  const mostrar = async (titulo: string, cuerpo: string) => {
    const registro = await navigator.serviceWorker.ready
    await registro.showNotification(titulo, {
      body: cuerpo,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: 'avisos',
      data: { url: '/' },
    })
  }

  const activar = async () => {
    const permiso = await Notification.requestPermission()
    setEstado(permiso)
    if (permiso === 'granted') await mostrar('Avisos activados', 'Te avisaremos de productos nuevos y de tus citas.')
  }

  if (estado === 'no-soportado') return null

  if (estado === 'denied') {
    return <p className="text-xs opacity-70">Los avisos están bloqueados en este navegador.</p>
  }

  if (estado === 'granted') {
    return (
      <div className="flex items-center gap-2 text-xs">
        <BellIcon weight="fill" size={16} />
        <span>Avisos activados</span>
        <button
          type="button"
          onClick={() => mostrar('Aviso de prueba', 'Así se ven los avisos de ChecoBarber.')}
          className="underline transition-opacity hover:opacity-60"
        >
          Probar
        </button>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={activar}
      className="flex items-center gap-2 border border-footer-foreground px-3 py-1.5 text-xs transition-opacity hover:opacity-60"
    >
      <BellIcon size={16} />
      Activar avisos
    </button>
  )
}
