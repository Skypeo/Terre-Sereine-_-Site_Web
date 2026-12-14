/**
 * Reception des formulaires de contact : variante pour les sites faits sur
 * mesure (hors gabarit _template-site), qui passaient par web3forms.
 *
 * Meme principe que _template-site/api/contact.mjs : envoi par Resend, depuis
 * le domaine d'envoi mutualise, vers l'adresse du client. Tout vient de
 * l'environnement Vercel du projet :
 *
 *   RESEND_API_KEY  cle du compte Resend, partagee entre tous les sites
 *   FORM_FROM       expediteur, ex. Nom du client <client@leads.exemple.fr>
 *   FORM_TO         destinataire reel, ex. contact@client.fr
 *   FORM_TO_PF      facultatif : second destinataire, choisi quand le
 *                   formulaire porte le champ cache pole=pf (Ambulances Dore,
 *                   pole pompes funebres). Le visiteur ne peut jamais saisir
 *                   une adresse : il ne choisit qu'entre les deux de Vercel.
 *
 * Ce qui differe du gabarit, pour garder les formulaires tels qu'ils sont :
 * - noms de champs souples (nom/name/lastname, telephone/phone/tel...), et tout
 *   autre champ rempli (date, heure, depart...) recopie dans le message ;
 * - reponse JSON quand la page poste en JavaScript (en-tete Accept JSON, comme
 *   web3forms : { success, message }) ; sinon 303 vers la page indiquee par le
 *   champ cache « merci » (chemin du site uniquement) ;
 * - e-mail facultatif si un telephone valide est donne (formulaire de devis
 *   d'Amedee sans e-mail).
 *
 * Filtre anti-robots identique au gabarit (motifs observes en octobre 2026).
 */

const vues = new Map()
const LIMITE = 5
const FENETRE = 10 * 60 * 1000

function tropSouvent(ip) {
  const t = Date.now()
  const recentes = (vues.get(ip) || []).filter((x) => t - x < FENETRE)
  recentes.push(t)
  vues.set(ip, recentes)
  if (vues.size > 500) for (const [k, v] of vues) if (!v.some((x) => t - x < FENETRE)) vues.delete(k)
  return recentes.length > LIMITE
}

const propre = (v, max = 500) =>
  String(v ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, max)

export function telephoneValide(brut) {
  const t = String(brut).replace(/[\s.\-()/]/g, '')
  if (/^0[1-9]\d{8}$/.test(t)) return true
  if (/^(\+|00)33[1-9]\d{8}$/.test(t)) return true
  if (/^(\+|00)(?!33)[1-9]\d{6,13}$/.test(t)) return true
  return false
}

const MOTS_EN = /\b(the|your|you|our|we|hello|hi|dear|regards|website|services?|business|offer|free|trial|price|pricing|customers?)\b/gi
const MOTS_FR = /\b(je|nous|vous|le|la|les|des|du|pour|mon|ma|mes|est|une?|bonjour|merci|devis|maison|jardin|travaux)\b/gi
const DEMARCHAGE = /\b(telegram|whatsapp|seo|backlinks?|crypto|bitcoin|casino|loan|search index|google search|marketing digital|digital marketing|guest post|link building|1 million|50 000 messages)\b/i
const LIEN = /(https?:\/\/|www\.|(?<![@\w.-])[a-z0-9-]{2,}\.(com|net|org|info|biz|io|co|xyz|live|pro|online|site|top|shop|store|ru|cn|in|us|uk|app|dev|ai)\b)/i

export function motifRobot({ nom, prenom, email, message, commune, telephone = '' }, hoteSite) {
  // Deux robots releves le 14/12/2026 sur 78 demandes du parc client : ils
  // passaient toutes les regles ci-dessous. Aucune vraie demande ne les declenche.
  const chiffres = String(telephone).replace(/\D/g, '')
  if (/(\d)\1{5,}/.test(chiffres)) return 'numero factice'
  if (/^user$/i.test(String(nom).trim()) && !prenom) return 'nom generique'
  if (/^(33|0033|0)61234\d{4}$/.test(chiffres) && String(message).length <= 120) return 'numero en serie 06 12 34'

  if (prenom && nom && prenom.toLowerCase() === nom.toLowerCase()) return 'prenom identique au nom'
  if (/(https?:|www\.|\.\w{2,}\/)/i.test(nom + ' ' + prenom + ' ' + commune)) return 'lien dans le nom ou la commune'
  if (/\d{5,}/.test(nom + prenom) || /[A-Z]{5,}\d{3,}/.test(commune)) return 'nom ou commune aleatoire'

  const etiquette = String(hoteSite || '').replace(/^www\./, '').split('.')[0]
  const domaineEmail = email.split('@')[1] || ''
  if (etiquette.length >= 5 && domaineEmail.includes(etiquette) && !String(hoteSite).endsWith(domaineEmail)) {
    return 'e-mail au nom du site'
  }

  if (message) {
    if (LIEN.test(message)) return 'lien dans le message'
    if (DEMARCHAGE.test(message)) return 'demarchage'
    const en = (message.match(MOTS_EN) || []).length
    const fr = (message.match(MOTS_FR) || []).length
    if (en >= 3 && en > fr * 2) return 'message en anglais'
  }
  return null
}

// Champs techniques des anciens formulaires, jamais recopies dans le message.
const TECHNIQUES = new Set([
  'access_key', 'subject', 'from_name', 'redirect', 'botcheck', 'site_web',
  'consent', 'rgpd', 'merci', 'pole',
])
const NOM = ['nom', 'name', 'lastname']
const PRENOM = ['prenom', 'firstname']
const TEL = ['telephone', 'phone', 'tel']
const DEMANDE = ['service', 'besoin', 'objet', 'veh', 'demande']
const CONNUS = new Set([...NOM, ...PRENOM, ...TEL, ...DEMANDE, 'email', 'commune', 'message'])

const LIBELLES = {
  date: 'Date souhaitée', heure: 'Heure souhaitée', depart: 'Départ', arrivee: 'Arrivée',
  structure: 'Structure', fonction: 'Fonction', format: 'Format souhaité',
}

// Chemin du site seulement : jamais une adresse externe fournie par le formulaire.
const cheminSur = (v) => (typeof v === 'string' && /^\/(?!\/)[\w\-./#?=&%]*$/.test(v) ? v : null)

export default {
  async fetch(request) {
    const json = (request.headers.get('accept') || '').includes('application/json')
    const ref = (() => {
      try { return new URL(request.headers.get('referer') || '/').pathname } catch { return '/' }
    })()

    let merci = null
    const repondre = (ok, message, statut = 200) => {
      if (json) {
        return new Response(JSON.stringify({ success: ok, message }), {
          status: ok ? 200 : statut,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        })
      }
      const cible = ok ? merci || ref + '?envoye=1' : ref + '?erreur=1'
      return new Response(null, { status: 303, headers: { Location: cible } })
    }
    const OK = () => repondre(true, 'Message envoyé.')

    if (request.method !== 'POST') return repondre(false, 'Méthode non prise en charge.', 405)

    const cle = process.env.RESEND_API_KEY
    const from = process.env.FORM_FROM
    let to = process.env.FORM_TO
    if (!cle || !from || !to) {
      console.error('contact: RESEND_API_KEY, FORM_FROM ou FORM_TO absent')
      return repondre(false, "Le formulaire n'est pas encore configuré. Merci d'appeler directement.", 500)
    }

    const hote = new URL(request.url).host
    const origine = request.headers.get('origin')
    if (origine && origine !== 'null') {
      try {
        if (new URL(origine).host !== hote) {
          console.warn('contact: refuse, origine etrangere', new URL(origine).host)
          return OK()
        }
      } catch {
        return OK()
      }
    }

    let f
    try {
      f = await request.formData()
    } catch {
      return repondre(false, 'Formulaire illisible.', 400)
    }
    const lire = (noms, max) => propre(noms.map((n) => f.get(n)).find((v) => v && String(v).trim()), max)

    merci = cheminSur(f.get('merci'))

    // Pot de miel : on repond comme si tout allait bien.
    if (propre(f.get('botcheck')) || propre(f.get('site_web'))) return OK()

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'inconnue'
    if (tropSouvent(ip)) return repondre(false, 'Trop de messages envoyés. Merci de réessayer plus tard ou d\'appeler directement.', 429)

    const nom = lire(NOM, 120)
    const prenom = lire(PRENOM, 120)
    const email = propre(f.get('email'), 180)
    const telephone = lire(TEL, 40)
    const commune = propre(f.get('commune'), 120)
    const demande = lire(DEMANDE, 120)
    const message = propre(f.get('message'), 4000)

    const emailValide = /^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(email)
    if (!nom) return repondre(false, 'Merci d\'indiquer votre nom.', 400)
    if (email && !emailValide) return repondre(false, 'Adresse e-mail invalide.', 400)
    if (telephone && !telephoneValide(telephone)) return repondre(false, 'Numéro de téléphone invalide.', 400)
    if (!emailValide && !telephone) return repondre(false, 'Merci d\'indiquer un téléphone ou un e-mail.', 400)

    const motif = motifRobot({ nom, prenom, email, message, commune, telephone }, hote)
    if (motif) {
      console.warn('contact: robot ecarte :', motif)
      return OK()
    }

    if (propre(f.get('pole')) === 'pf' && process.env.FORM_TO_PF) to = process.env.FORM_TO_PF

    const autres = []
    for (const [k, v] of f.entries()) {
      if (TECHNIQUES.has(k) || CONNUS.has(k) || typeof v !== 'string') continue
      const val = propre(v, 300)
      if (val) autres.push(`${LIBELLES[k] || k} : ${val}`)
    }

    const corps = [
      `Nom : ${[prenom, nom].filter(Boolean).join(' ')}`,
      `Téléphone : ${telephone || 'non renseigné'}`,
      `E-mail : ${email || 'non renseigné'}`,
      commune ? `Commune : ${commune}` : null,
      demande ? `Demande : ${demande}` : null,
      ...autres,
      '',
      message || '(aucun message)',
      '',
      `Reçu depuis ${hote}${ref !== '/' ? ref : ''}`,
    ].filter((l) => l !== null).join('\n')

    const sujet = propre(f.get('subject'), 150) || `Nouveau message depuis ${hote}`

    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [to],
          ...(emailValide ? { reply_to: email } : {}),
          subject: demande && !sujet.includes(demande) ? `${sujet} : ${demande}` : sujet,
          text: corps,
        }),
      })
      if (!r.ok) {
        console.error('contact: Resend a repondu', r.status, (await r.text()).slice(0, 300))
        return repondre(false, "L'envoi a échoué. Merci de réessayer ou d'appeler directement.", 502)
      }
    } catch (e) {
      console.error('contact: appel Resend impossible', String(e).slice(0, 200))
      return repondre(false, "L'envoi a échoué. Merci de réessayer ou d'appeler directement.", 502)
    }

    return OK()
  },
}
