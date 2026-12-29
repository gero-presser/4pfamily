// Zentrale, erweiterbare Textdatenbank für 4P Pet. Keine KI-Anbindung: alle Texte sind statisch.
import type { Mood, PetNeeds, ActionType } from './pet'

export const items: Record<string, { icon: string; label: string }> = {
  leuchtender_stein: { icon: '💎', label: 'Leuchtender Stein' },
  geheimnisvolle_feder: { icon: '🪶', label: 'Geheimnisvolle Feder' },
  alte_muenze: { icon: '🪙', label: 'Alte Münze' },
  schatzkarte: { icon: '🗺️', label: 'Kleine Schatzkarte' },
  funkelnde_muschel: { icon: '🐚', label: 'Funkelnde Muschel' },
  seltsamer_schluessel: { icon: '🗝️', label: 'Seltsamer Schlüssel' },
  miniaturkompass: { icon: '🧭', label: 'Miniaturkompass' },
  magischer_kristall: { icon: '🔮', label: 'Magischer Kristall' },
  glitzernde_schuppe: { icon: '✨', label: 'Glitzernde Schuppe' },
  knorriger_ast: { icon: '🌿', label: 'Knorriger Ast' },
  kleine_laterne: { icon: '🏮', label: 'Kleine Laterne' },
  bernstein_tropfen: { icon: '🟠', label: 'Bernsteintropfen' },
  windglocke: { icon: '🔔', label: 'Windglocke' },
  sternenstaub: { icon: '🌟', label: 'Sternenstaub' },
  bunter_pilz: { icon: '🍄', label: 'Bunter Pilz' },
  story_stein: { icon: '🕯️', label: 'Höhlenlicht' },
  story_schatzkarte: { icon: '🏆', label: 'Verborgene Schatztruhe' },
  story_schluessel: { icon: '📜', label: 'Uralte Schriftrolle' },
  story_kristall: { icon: '🌈', label: 'Regenbogensplitter' },
  story_feder: { icon: '🪽', label: 'Windflügel-Anhänger' }
}
export const baseItemKeys = Object.keys(items).filter(key => !key.startsWith('story_'))

export const stories: Record<string, { title: string; steps: [string, string, string, string] }> = {
  stein: { title: 'Der leuchtende Stein', steps: [
    '{name} findet einen geheimnisvollen Stein.',
    'Der Stein beginnt sanft zu leuchten.',
    'Im Licht des Steins wird eine kleine Höhle entdeckt.',
    'In der Höhle findet {name} ein besonderes Höhlenlicht.'] },
  schatzkarte: { title: 'Die Schatzkarte', steps: [
    '{name} entdeckt eine kleine Schatzkarte.',
    'Mit etwas Nachdenken entziffert {name} die ersten Zeichen.',
    'Ein Pfad zwischen Wurzeln und Felsen führt zu einem roten Kreuz.',
    'Unter dem Kreuz wartet eine verborgene Schatztruhe!'] },
  schluessel: { title: 'Der seltsame Schlüssel', steps: [
    '{name} findet einen seltsamen Schlüssel.',
    'Der Schlüssel summt leise, wenn er einer Mauer nahe kommt.',
    'Hinter dem Efeu zeigt sich eine winzige Tür.',
    'Die Tür öffnet sich: Eine uralte Schriftrolle liegt dahinter.'] },
  kristall: { title: 'Der magische Kristall', steps: [
    '{name} hebt einen magischen Kristall auf.',
    'Im Sonnenlicht wirft der Kristall bunte Muster an die Wand.',
    'Die Muster zeigen den Weg zu einem stillen Teich.',
    'Am Teich liegt ein funkelnder Regenbogensplitter.'] },
  feder: { title: 'Die geheimnisvolle Feder', steps: [
    '{name} findet eine geheimnisvolle Feder.',
    'Die Feder schwebt bei Wind immer in dieselbe Richtung.',
    'Der Wind führt {name} auf einen kleinen Hügel.',
    'Auf dem Hügel wartet ein Windflügel-Anhänger.'] }
}

export const dailyEvents: readonly string[] = [
  '{name} hat heute einen besonders flauschigen Schmetterling verfolgt.',
  '{name} hat einen Regentropfen auf der Nase balanciert.',
  '{name} hat ein Lied aus drei Tönen erfunden.',
  '{name} hat sich zwischen den Kissen ein Versteck gebaut.',
  '{name} hat den eigenen Schwanz gejagt und knapp verloren.',
  '{name} hat den Mond durchs Fenster begrüßt.',
  '{name} hat ein kleines Feuerfunkeln geniest.',
  '{name} hat ein Blatt für ein Segelboot gehalten.',
  '{name} hat heimlich Flugübungen im Wohnzimmer gemacht.',
  '{name} hat einem Käfer höflich Platz gemacht.',
  '{name} hat Schatten an der Wand gejagt.',
  '{name} hat eine Pfütze mit Anlauf übersprungen.',
  '{name} hat zufrieden in der Sonne gedöst.',
  '{name} hat einen Stapel Socken bewacht.',
  '{name} hat ein Geheimnis in den Wind geflüstert.',
  '{name} hat versucht, eine Wolke zu zählen.',
  '{name} hat den Familienrhythmus mitgesummt.',
  '{name} hat einen Stern besonders lange angeschaut.',
  '{name} hat ein Wettrennen gegen den eigenen Schatten gewonnen.',
  '{name} hat die Flügel aufgeplustert und sehr wichtig geguckt.',
  '{name} hat ein Gänseblümchen sorgfältig inspiziert.',
  '{name} hat eine Schatzsuche im Garten gespielt.',
  '{name} hat leise geschnurrt, als es dämmerte.',
  '{name} hat ein Echo zum Antworten gebracht.',
  '{name} hat die Ohren gespitzt: Irgendwo klimperte etwas.',
  '{name} hat einen Tannenzapfen feierlich getauft.',
  '{name} hat eine Rolle vorwärts versucht und fast geschafft.',
  '{name} hat ein Stück Himmel im Schlamm gespiegelt gesehen.',
  '{name} hat neue Geräusche aus der Küche sortiert.',
  '{name} hat ein Abenteuer geträumt und im Schlaf gelächelt.'
]

export type GreetingContext = { userName: string; petName: string; level: number; hasItems: boolean; hasStory: boolean; actedToday: boolean; stage: number; mood: Mood; activeDays: number }
type Line = { text: string; when?: (c: GreetingContext) => boolean }

export const greetings: readonly Line[] = [
  { text: '{user}! Schön, dass du da bist.' },
  { text: 'Hallo {user}! Was machen wir heute?' },
  { text: 'Hey {user}, ich habe dich schon erwartet.' },
  { text: '{user}! Lust, heute etwas zu entdecken?' },
  { text: 'Da ist ja {user}! Ich bin {pet}, schön dich zu sehen.', when: c => c.level <= 1 },
  { text: 'Hallo {user}, wir kennen uns noch nicht lange – ich freue mich auf dich!', when: c => c.level <= 1 },
  { text: '{user}! Schön, dass wir uns langsam kennenlernen.', when: c => c.level === 1 },
  { text: 'Hallo {user}, unsere Freundschaft wächst!', when: c => c.level >= 2 },
  { text: '{user}! Ich habe schon auf unser nächstes Spiel gewartet.', when: c => c.level >= 2 },
  { text: 'Mein Freund {user} ist da! Heute wird ein guter Tag.', when: c => c.level >= 3 },
  { text: '{user}, bei dir fühle ich mich richtig vertraut.', when: c => c.level >= 3 },
  { text: '{user}! Mit dir macht alles doppelt so viel Spaß.', when: c => c.level >= 4 },
  { text: 'Beste Freunde erkennt man am Schwanzwedeln – {user}, schau!', when: c => c.level >= 4 },
  { text: '{user}, wir sind unzertrennlich. Das gefällt mir sehr.', when: c => c.level >= 5 },
  { text: '{user}! Schau mal, was ich gefunden habe!', when: c => c.hasItems },
  { text: 'Hallo {user}! Meine Sammlung wächst – magst du sie dir ansehen?', when: c => c.hasItems },
  { text: '{user}, die Geschichte geht bestimmt bald weiter!', when: c => c.hasStory },
  { text: '{user}, wir haben schon {days} gemeinsame Tage erlebt!', when: c => c.activeDays > 0 },
  { text: '{user}, du hast heute schon etwas für mich getan – danke!', when: c => c.actedToday },
  { text: 'Schön, dass du vorbeischaust, {user}. Ich bleibe gern bei dir.', when: c => c.actedToday }
]

export type ReactionContext = { needs: PetNeeds; mood: Mood; stage: number; actedToday: boolean; membersActedToday: number; hasItems: boolean; lastAction?: ActionType }
type Reaction = { text: string; when: (c: ReactionContext) => boolean }

const lowest = (n: PetNeeds) => Math.min(n.food, n.affection, n.energy, n.curiosity)
export const reactions: readonly Reaction[] = [
  { text: 'Mein Bauch knurrt ein bisschen. Etwas Leckeres wäre schön!', when: c => c.needs.food === lowest(c.needs) && c.needs.food < 50 },
  { text: 'Ein bisschen Kuscheln wäre jetzt wunderbar.', when: c => c.needs.affection === lowest(c.needs) && c.needs.affection < 50 },
  { text: 'Ich bin müde, aber mit euch ist es gemütlich.', when: c => c.needs.energy === lowest(c.needs) && c.needs.energy < 50 },
  { text: 'Heute würde ich gerne etwas entdecken!', when: c => c.needs.curiosity === lowest(c.needs) && c.needs.curiosity < 50 },
  { text: 'Mmh, das war lecker! Danke!', when: c => c.lastAction === 'feed' },
  { text: 'Das war so kuschelig. Ich fühle mich geborgen.', when: c => c.lastAction === 'cuddle' },
  { text: 'Ahh, ausruhen tut gut. Jetzt bin ich wieder fit.', when: c => c.lastAction === 'rest' },
  { text: 'Das war ein tolles Spiel! Mehr davon!', when: c => c.lastAction === 'play' },
  { text: 'Mir geht es richtig gut. Ihr seid die Besten!', when: c => c.mood === 'enthusiastic' },
  { text: 'Ich bin zufrieden und gut gelaunt.', when: c => c.mood === 'content' },
  { text: 'Ein ruhiger Tag. Das mag ich auch.', when: c => c.mood === 'calm' },
  { text: 'Gähn … aber ich freue mich, dass ihr da seid.', when: c => c.mood === 'tired' },
  { text: 'Ihr habt euch heute schon alle gekümmert – danke!', when: c => c.membersActedToday >= 3 },
  { text: 'Heute war schon jemand für mich da. Das freut mich!', when: c => c.membersActedToday >= 1 },
  { text: 'Heute hat sich noch niemand gemeldet – ich warte gern.', when: c => c.membersActedToday === 0 },
  { text: 'Dein Zug ist noch offen – ich freue mich auf dich!', when: c => !c.actedToday },
  { text: 'Danke für heute! Bis morgen.', when: c => c.actedToday },
  { text: 'Ich schaue mir meine Fundstücke an. So viele Schätze!', when: c => c.hasItems },
  { text: 'Ich bin noch klein, aber ich lerne jeden Tag dazu.', when: c => c.stage === 1 },
  { text: 'Als Entdecker sehe ich überall Abenteuer.', when: c => c.stage === 2 },
  { text: 'Ein Gefährte hilft immer – das bin ich.', when: c => c.stage === 3 },
  { text: 'Als Abenteurer habe ich schon einiges erlebt.', when: c => c.stage === 4 },
  { text: 'Ich bin ein legendäres Wesen – dank euch!', when: c => c.stage === 5 }
]

export const autoCareText = (missing: number, applied: number) =>
  applied > 0 ? `Während ${missing === 1 ? 'ein Familienmitglied fehlte' : `${missing} Familienmitglieder fehlten`}, hat das Wesen automatisch für sich gesorgt.`
    : 'Das Wesen hat gut für sich selbst gesorgt.'

export const needLabels = { food: 'Nahrung', affection: 'Zuneigung', energy: 'Energie', curiosity: 'Neugier' } as const
export const needColors = { food: '#F59E0B', affection: '#60A5FA', energy: '#2DD4BF', curiosity: '#2563EB' } as const
export const needIcons = { food: '🍖', affection: '💙', energy: '⚡', curiosity: '🔍' } as const
export const actionLabels: Record<ActionType, string> = { feed: 'Füttern', cuddle: 'Kuscheln', rest: 'Ausruhen', play: 'Spielen' }
export const actionIcons: Record<ActionType, string> = { feed: '🍖', cuddle: '🤗', rest: '😴', play: '🎲' }
export const actionPast: Record<ActionType, string> = { feed: 'hat gefüttert', cuddle: 'hat gekuschelt', rest: 'hat zum Ausruhen eingeladen', play: 'hat gespielt' }
export const traitLabels = { adventure_score: 'Abenteuerlust', trust_score: 'Vertrauen', comfort_score: 'Gemütlichkeit', calmness_score: 'Gelassenheit' } as const
export const stageNames = ['', 'Jungtier', 'Entdecker', 'Gefährte', 'Abenteurer', 'Legendäres Wesen'] as const
export const moodLabels: Record<Mood, string> = { enthusiastic: 'Begeistert', content: 'Zufrieden', calm: 'Ruhig', tired: 'Müde' }
export const relationshipLabels = ['Noch unbekannt', 'Bekanntschaft', 'Freundschaft', 'Vertraut', 'Beste Freunde', 'Unzertrennlich'] as const

export const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''))

