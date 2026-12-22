import Link from 'next/link'

/**
 * Nota vicino ai contatti: a cosa servono i dati di chi ci scrive o ci chiama.
 * Non è una casella di consenso: rispondere a una richiesta non lo richiede (art. 6.1.b GDPR).
 * Per pubblicità o newsletter servirebbe invece un consenso separato, mai preselezionato.
 */
export default function PrivacyNote({ lang, className }: { lang: string; className?: string }) {
  const en = lang === 'en'
  return (
    <p className={`privacy-note${className ? ` ${className}` : ''}`}>
      {en
        ? 'If you message or call us, we use your details only to handle your request. '
        : 'Se ci scrivi o ci chiami, usiamo i tuoi dati solo per gestire la tua richiesta. '}
      <Link href="/privacy">{en ? 'Read the privacy notice' : 'Leggi l’informativa privacy'}</Link>
    </p>
  )
}
