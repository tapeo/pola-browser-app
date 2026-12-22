import type { Translation } from './types'

export const permissionsMessages = {
  Permissions: { en: 'Permissions', it: 'Permessi', fr: 'Autorisations', de: 'Berechtigungen', es: 'Permisos' },
  Camera: { en: 'Camera', it: 'Fotocamera', fr: 'Caméra', de: 'Kamera', es: 'Cámara' },
  Microphone: { en: 'Microphone', it: 'Microfono', fr: 'Microphone', de: 'Mikrofon', es: 'Micrófono' },
  Notifications: { en: 'Notifications', it: 'Notifiche', fr: 'Notifications', de: 'Benachrichtigungen', es: 'Notificaciones' },
  Location: { en: 'Location', it: 'Posizione', fr: 'Localisation', de: 'Standort', es: 'Ubicación' },
  Clipboard: { en: 'Clipboard', it: 'Appunti', fr: 'Presse-papiers', de: 'Zwischenablage', es: 'Portapapeles' },
  'Screen sharing': { en: 'Screen sharing', it: 'Condivisione schermo', fr: 'Partage d’écran', de: 'Bildschirmfreigabe', es: 'Compartir pantalla' },
  Ask: { en: 'Ask', it: 'Chiedi', fr: 'Demander', de: 'Fragen', es: 'Preguntar' },
  'your screen': { en: 'your screen', it: 'il tuo schermo', fr: 'votre écran', de: 'deinen Bildschirm', es: 'tu pantalla' },
  'Pola asks every time unless you choose Allow or Block.': { en: 'Pola asks every time unless you choose Allow or Block.', it: 'Pola chiede ogni volta, a meno che tu non scelga Consenti o Blocca.', fr: 'Pola demande à chaque fois, sauf si vous choisissez Autoriser ou Bloquer.', de: 'Pola fragt jedes Mal, außer du wählst Erlauben oder Blockieren.', es: 'Pola pregunta cada vez, salvo que elijas Permitir o Bloquear.' },
  'Applies to this site in this profile.': { en: 'Applies to this site in this profile.', it: 'Vale per questo sito in questo profilo.', fr: 'S’applique à ce site dans ce profil.', de: 'Gilt für diese Website in diesem Profil.', es: 'Se aplica a este sitio en este perfil.' },
  'Applies to this site until private browsing closes.': { en: 'Applies to this site until private browsing closes.', it: 'Vale per questo sito fino alla chiusura della navigazione privata.', fr: 'S’applique à ce site jusqu’à la fermeture de la navigation privée.', de: 'Gilt für diese Website, bis das private Surfen geschlossen wird.', es: 'Se aplica a este sitio hasta que se cierre la navegación privada.' },
  'Share your screen': { en: 'Share your screen', it: 'Condividi lo schermo', fr: 'Partager votre écran', de: 'Bildschirm teilen', es: 'Compartir pantalla' },
  'Choose a screen or window to share.': { en: 'Choose a screen or window to share.', it: 'Scegli uno schermo o una finestra da condividere.', fr: 'Choisissez un écran ou une fenêtre à partager.', de: 'Wähle einen Bildschirm oder ein Fenster zum Teilen.', es: 'Elige una pantalla o una ventana para compartir.' },
  Screens: { en: 'Screens', it: 'Schermi', fr: 'Écrans', de: 'Bildschirme', es: 'Pantallas' },
  Windows: { en: 'Windows', it: 'Finestre', fr: 'Fenêtres', de: 'Fenster', es: 'Ventanas' },
  'Loading screens and windows…': { en: 'Loading screens and windows…', it: 'Caricamento di schermi e finestre…', fr: 'Chargement des écrans et des fenêtres…', de: 'Bildschirme und Fenster werden geladen…', es: 'Cargando pantallas y ventanas…' },
  'No screens or windows available.': { en: 'No screens or windows available.', it: 'Nessuno schermo o finestra disponibile.', fr: 'Aucun écran ou fenêtre disponible.', de: 'Keine Bildschirme oder Fenster verfügbar.', es: 'No hay pantallas ni ventanas disponibles.' },
  'Could not list screens and windows.': { en: 'Could not list screens and windows.', it: 'Impossibile elencare schermi e finestre.', fr: 'Impossible de lister les écrans et les fenêtres.', de: 'Bildschirme und Fenster konnten nicht aufgelistet werden.', es: 'No se pudieron enumerar pantallas y ventanas.' }
} satisfies Record<string, Translation>
