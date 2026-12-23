import type { Translation } from './types'

export const notificationsMessages = {
  'Tab badge': { en: 'Tab badge', it: 'Badge del tab', fr: 'Pastille de l’onglet', de: 'Tab-Badge', es: 'Globo de la pestaña' },
  'Show unread count': { en: 'Show unread count', it: 'Mostra il numero di non letti', fr: 'Afficher le nombre de non lus', de: 'Anzahl ungelesener Elemente anzeigen', es: 'Mostrar el número de no leídos' },
  'Show the number of unread items on the tab icon.': { en: 'Show the number of unread items on the tab icon.', it: 'Mostra il numero di elementi non letti sull’icona del tab.', fr: 'Afficher le nombre d’éléments non lus sur l’icône de l’onglet.', de: 'Die Anzahl ungelesener Elemente auf dem Tab-Symbol anzeigen.', es: 'Muestra el número de elementos no leídos en el icono de la pestaña.' },
  'Show the number of unread items on the tab icon until private browsing closes.': { en: 'Show the number of unread items on the tab icon until private browsing closes.', it: 'Mostra il numero di elementi non letti sull’icona del tab fino alla chiusura della navigazione privata.', fr: 'Afficher le nombre d’éléments non lus sur l’icône de l’onglet jusqu’à la fermeture de la navigation privée.', de: 'Die Anzahl ungelesener Elemente auf dem Tab-Symbol anzeigen, bis das private Surfen geschlossen wird.', es: 'Muestra el número de elementos no leídos en el icono de la pestaña hasta que se cierre la navegación privada.' },
  '{count} unread': { en: '{count} unread', it: '{count} non letti', fr: '{count} non lus', de: '{count} ungelesen', es: '{count} sin leer' },
  'Unread': { en: 'Unread', it: 'Non letti', fr: 'Non lus', de: 'Ungelesen', es: 'Sin leer' }
} satisfies Record<string, Translation>
