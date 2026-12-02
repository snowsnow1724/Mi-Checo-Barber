import { useEffect, useState } from 'react'
import { DownloadSimpleIcon } from '@phosphor-icons/react'
import { Button } from '@/presentation/components/ui/button'

// El evento beforeinstallprompt no está en los tipos estándar de TypeScript
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

// Botón propio de "Instalar app". Solo aparece cuando el navegador dice que la app es instalable
// (Chrome/Edge/Android). En iOS Safari no existe este evento: ahí se usa Compartir > Agregar a inicio.
export default function BotonInstalar() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    // Si ya se abrió como app instalada, no tiene sentido ofrecerla
    if (window.matchMedia('(display-mode: standalone)').matches) return

    const onBeforeInstall = (e: Event) => {
      e.preventDefault() // evita el mini-aviso automático; el prompt lo lanza este botón
      setPromptEvent(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => setPromptEvent(null)

    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (!promptEvent) return null

  const instalar = async () => {
    await promptEvent.prompt()
    await promptEvent.userChoice
    // El evento solo se puede usar una vez; si el usuario cancela, Chrome lo vuelve a disparar más adelante
    setPromptEvent(null)
  }

  return (
    <Button type="button" variant="outline" size="lg" onClick={instalar} aria-label="Instalar la app de ChecoBarber">
      <DownloadSimpleIcon weight="bold" />
      <span className="hidden sm:inline">Instalar app</span>
    </Button>
  )
}
