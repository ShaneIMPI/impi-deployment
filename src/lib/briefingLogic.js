// Deployment Briefing Pack — defaults and helpers.
// The briefing page turns the event's Posting Sheet into:
//   • a Manager's Event Briefing (overview, deployment summary, command,
//     emergencies, manager duties, briefing script + register), and
//   • cut-out A6 Deployment Briefing Cards, one per officer per post.
// Everything event-specific is stored as one JSON row per event in
// `event_briefings`; duty templates are shared across all events in
// `briefing_role_templates` (see supabase/briefing_migration.sql).

import { buildSlotSectionMap, phaseLabel } from './equipmentLogic'

// ---------------------------------------------------------------------
// Duty templates (the "role" printed on a card). Shared across events.
// ---------------------------------------------------------------------
export const DEFAULT_TEMPLATES = [
  {
    name: 'Access Control',
    color: '#DE1819',
    duties: [
      'Scan every ticket and check the wristband is fitted tight',
      'Refuse entry to intoxicated people and under-18s, and call your supervisor',
      'No re-entry: scanned-out patrons may not come back in',
      'Keep the queue lanes orderly and the barriers closed',
      'Report ticket fraud or fake wristbands to the VOC',
    ],
  },
  {
    name: 'Search',
    color: '#7A1FA2',
    duties: [
      'Search every patron and bag, same gender searches only',
      'Confiscate prohibited items, log them and hand them to the amnesty bin',
      'Weapons or drugs: hold the person, call your supervisor and the VOC',
      'Be polite, firm and consistent: no exceptions',
      'Keep the search lane moving and ask for help early if queues build',
    ],
  },
  {
    name: 'Perimeter',
    color: '#2E8B3E',
    duties: [
      'Patrol your fence section and keep it in sight at all times',
      'Stop and report fence jumpers, cuts or damage immediately',
      'No passing of items through or over the fence',
      'Keep emergency gates clear and closed, but never locked',
      'Report suspicious vehicles or people outside the fence',
    ],
  },
  {
    name: 'Reaction',
    color: '#231F20',
    duties: [
      'Stay at the staging point and be ready to move at once',
      'Respond only when called by the VOC or a supervisor',
      'Use minimum force. Restrain only to protect life or property',
      'Hand detained persons over to SAPS via the VOC',
      'Write an incident report for every response',
    ],
  },
  {
    name: 'Supervisor',
    color: '#1F5FBF',
    duties: [
      'Sign in, brief and post every officer in your zone',
      'Visit each post at least hourly and check that the cards are carried',
      'Arrange relief and breaks so no post is left unmanned',
      'Escalate incidents to the VOC and keep the occurrence book up to date',
      'Run the zone debrief and hand in reports at sign-out',
    ],
  },
  {
    name: 'VIP / Backstage',
    color: '#B8860B',
    duties: [
      'Check accreditation on every entry, with no exceptions for friends or crew',
      'Keep the walkway to the stage clear for artists',
      'Escort artists only when instructed by the VOC',
      'No photos, no fan requests, stay professional',
      'Report any breach of the backstage area immediately',
    ],
  },
  {
    name: 'Parking / Traffic',
    color: '#E8730C',
    duties: [
      'Wear a reflective vest at all times',
      'Direct vehicles to their bays and keep the emergency lane open',
      'Keep e-hailing and drop-off traffic moving and stop double parking',
      'Watch for vehicle break-ins and report them to the VOC',
      'During egress, stop traffic to let pedestrians cross safely',
    ],
  },
  {
    name: 'General Security',
    color: '#5C5C5C',
    duties: [
      'Stay at your post and in uniform, with your PSIRA card visible',
      'Watch the crowd and report anything unsafe or suspicious to the VOC',
      'Keep walkways, exits and fire equipment clear at all times',
      'Help patrons politely and direct them to the right place',
      'Never leave your post without relief from your supervisor',
    ],
  },
  {
    name: 'Event Safety Officer',
    color: '#0E7C86',
    duties: [
      'Do safety walk-throughs before gates open and every 2 hours after that',
      'Check exits, fire equipment, structures and electrical points',
      'Stop any unsafe activity and report it to the security manager',
      'Coordinate with EMS, fire and the venue during any emergency',
      'Record findings for the post-event safety report',
    ],
  },
  {
    name: 'Cleaning',
    color: '#4A7A2A',
    duties: [
      'Keep your area clean and walkways free of litter and spills',
      'Report spills, broken glass and hazards to the VOC immediately',
      'Empty bins before they overflow, especially near the bars and food',
      'Keep toilets stocked and report blockages',
      'Wear gloves and handle sharps only with the sharps kit',
    ],
  },
]

// Picks a sensible duty template from the posting's location and officer
// type. Only a starting point — the user can change it per post.
export function guessTemplate(location, officerType, postingCategory) {
  const s = `${location || ''} ${officerType || ''}`.toLowerCase()
  if (/safety officer/.test(s)) return 'Event Safety Officer'
  if (/clean/.test(s)) return 'Cleaning'
  if (/supervisor|manager/.test(s)) return 'Supervisor'
  if (/reaction|men in black|\bmib\b|response/.test(s)) return 'Reaction'
  if (/search|frisk|wand/.test(s)) return 'Search'
  if (/vip|backstage|artist|green ?room|stage|accreditation/.test(s)) return 'VIP / Backstage'
  if (/gate|access|ticket|scan|entrance|entry|turnstile/.test(s)) return 'Access Control'
  if (/park|traffic|street|road|drop.?off|shuttle/.test(s) || postingCategory === 'parking_street')
    return 'Parking / Traffic'
  if (/perimeter|fence|patrol/.test(s)) return 'Perimeter'
  return 'General Security'
}

// ---------------------------------------------------------------------
// Event-level briefing defaults. [Square brackets] are placeholders and
// are highlighted yellow when printed so nothing gets missed.
// ---------------------------------------------------------------------
export function defaultBriefing() {
  return {
    client: '[Client / organiser]',
    expected: '[Expected crowd, e.g. 8 000 patrons (18+)]',
    riskCategory: '[SAPS risk category]',
    overview:
      '[Describe the event: layout, stages, bars, how patrons arrive, alcohol cut-off, re-entry policy.]',
    timings:
      '[06:00] | Security on site, sign-in and kit issue\n[06:30] | Full team briefing (manager)\n[07:00] | All posts manned, perimeter sweep complete\n[10:00] | Gates open\n[21:30] | Last act ends, egress starts\n[23:00] | Site clear, debrief and sign-out',
    risks:
      'Peak ingress: queues at the gates and crowd pressure at search lanes\nAlcohol-related incidents and fights near the bars\nFence jumpers and ticket fraud\nHeat: dehydration and medical calls in the afternoon\nEgress: pedestrian and vehicle conflict at the exits',
    prohibited:
      'Weapons of any kind, glass, cooler boxes, own alcohol, drugs, drones, umbrellas, aerosols, laser pointers, professional cameras',
    rules: 'No re-entry · Wristband must be visible · Under-18s refused · Zero tolerance on drugs',
    manager: '[Manager name]',
    managerPhone: '[082 000 0000]',
    deputy: '[2IC name]',
    deputyPhone: '[082 000 0000]',
    eso: '[Event Safety Officer]',
    esoPhone: '[082 000 0000]',
    vocLocation: '[VOC location]',
    vocChannel: 'Ch 1',
    supervisors: 'Zone A — [area] | [Supervisor A] | Ch 2\nZone B — [area] | [Supervisor B] | Ch 3\nZone C — [area] | [Supervisor C] | Ch 4',
    radio:
      'Ch 1 VOC / command only · Ch 2–4 zones · Ch 5 medics. Use call signs and keep messages short: "VOC, VOC, this is Post 4". Radio check every hour on the hour.',
    numbers: 'VOC | [Ch 1 / 0XX]\nMedic | [0XX XXX]\nFire | [0XX XXX]\nSAPS | 10111',
    codes:
      'Code Red | Fire / smoke | #C8102E\nCode Blue | Medical emergency | #1F5FBF\nCode Black | Bomb threat / suspect item | #555555\nCode Orange | Evacuate the area | #E8730C\nCode Yellow | Fight / crowd disturbance | #C99700\nCode Green | All clear, resume | #2E8B3E',
    assembly: '[AP1 — location] · [AP2 — location]',
    evacNote: 'Move patrons AWAY from the hazard to the nearest open exit. Follow VOC instructions.',
    dutiesBefore:
      'Walk the site with the ESO: gates, fences, exits, assembly points\nCheck the posting sheet against staff who have signed in, and fill any gaps\nIssue radios, vests, wands and briefing cards. Record serial numbers\nConfirm contact with SAPS, EMS, fire and the venue manager\nSet up the VOC and open the occurrence book',
    dutiesBriefing:
      'Run the briefing script (page 3)\nHand out cards per post. Each officer reads their card back\nTest radios and confirm call signs\nGet every officer to sign the briefing register\nSupervisors deploy their zones and report "posts manned" to the VOC',
    dutiesLive:
      'Run command from the VOC. Walk the site at least every 2 hours\nWatch ingress queues and open extra lanes early\nApprove all use of the reaction team and every SAPS handover\nMake sure breaks are rotated and no post is ever left empty\nLog every incident with its time, location, action and outcome',
    dutiesClose:
      'Re-post staff for egress: exits, road crossing and parking\nSweep the venue for remaining patrons and lost property\nCollect radios, kit and cards. Reconcile against the issue list\nRun the team debrief and collect incident reports\nSend the post-event report to the client within 24 hours',
    script:
      'Welcome and roll call | Check names against the posting sheet. Check uniform, PSIRA card and that everyone is fit for duty.\nThe event | Explain the event, crowd size, gate times and the layout using the site map.\nThe rules | {rules}\nProhibited items | {prohibited}\nKnown risks today | Go through the risk list on page 1 and say which posts each one affects.\nChain of command and radio | Introduce the supervisors and channels. Run a radio check.\nEmergency codes and evacuation | Go through every code, the assembly points and the evacuation rule.\nConduct | No cell phones on post, no drinking, no leaving your post without relief. Minimum force only. Professional at all times.\nHand out the cards | Each officer reads their post, duties and emergency box back to their supervisor.\nQuestions, then deploy | Supervisors confirm to the VOC when all posts are manned.',
    registerRows: 16,
    posts: {},
  }
}

// "a | b | c" lines -> [[a,b,c], ...]; blank lines dropped.
export function rows(text) {
  return String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split('|').map((p) => p.trim()))
}
export function lines(text) {
  return String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

function fmtMinutes(m) {
  if (m === null || m === undefined) return ''
  const mm = ((m % 1440) + 1440) % 1440
  return `${String(Math.floor(mm / 60)).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`
}

// Turns the Posting Sheet (line items + slots) into one "post" per
// LINE ITEM, with its day/shift, officer type and the officers posted.
export function buildPosts(lineItems, slots) {
  const lineItemsById = {}
  lineItems.forEach((li) => (lineItemsById[li.id] = li))
  const sectionBySlot = buildSlotSectionMap(slots, lineItemsById)
  const posts = []
  const byLineItem = {}
  slots.forEach((slot) => {
    const li = lineItemsById[slot.line_item_id]
    if (!li || li.row_type !== 'LINE ITEM') return
    if (!byLineItem[li.id]) {
      const sec = sectionBySlot[slot.id] || {}
      const start = fmtMinutes(sec.start)
      const end = fmtMinutes(sec.end)
      const shift =
        start && end
          ? `${start}–${end}`
          : [li.start_time, li.end_time].filter(Boolean).join('–') || 'See supervisor'
      byLineItem[li.id] = {
        lineItemId: li.id,
        location: li.posting_location || li.officer_type_name || 'Post',
        officerType: li.officer_type_name || '',
        postingCategory: sec.posting_category || li.posting_category || 'general',
        sectionId: sec.sectionId || '__none__',
        sectionLabel: sec.sectionLabel || '',
        phase: sec.phase || 'event_day',
        phaseLabel: phaseLabel(sec.phase),
        dayLabel: sec.day?.label || '',
        shift,
        officers: [],
      }
      posts.push(byLineItem[li.id])
    }
    const name = [slot.first_name, slot.last_name].filter(Boolean).join(' ').trim()
    byLineItem[li.id].officers.push({ slotId: slot.id, name, psira: slot.psira_number || '' })
  })
  return posts
}

// Distinct sections (day / shift) in posting-sheet order, for the filter.
export function sectionsOf(posts) {
  const seen = new Map()
  posts.forEach((p) => {
    if (!seen.has(p.sectionId)) {
      const label =
        p.sectionLabel ||
        [p.phaseLabel, p.dayLabel, p.shift].filter(Boolean).join(' · ') ||
        'Postings'
      seen.set(p.sectionId, { id: p.sectionId, label })
    }
  })
  return [...seen.values()]
}
