import { occasionCelebration, occasionMessage, type Occasion } from './occasions'

export function OccasionCard({ event, today, name, saving, onDismiss }: {
  event: Occasion; today: string; name: string; saving: boolean; onDismiss: (event: Occasion) => void
}) {
  const celebration = occasionCelebration(event, today)
  const symbols = celebration === 'christmas' ? ['🎄', '✨', '❄️']
    : celebration === 'new-year' ? ['🚀', '✨', '🎆']
      : celebration === 'birthday' ? ['🎈', '🎉', '🎂']
        : celebration === 'easter' ? ['🐰', '🥚', '🌸'] : []
  return <aside className={`occasion-notice${event.date === today ? ' occasion-notice-today' : ''}`} aria-label="Besonderer Termin">
    {celebration && <span className={`occasion-celebration celebration-${celebration}`} aria-hidden="true">
      {symbols.map((symbol, index) => <span key={index}>{symbol}</span>)}
    </span>}
    {event.date === today && <span className="occasion-badge">Heute</span>}
    <div className="occasion-row">
      <p>{occasionMessage(event, name, today)}</p>
      <button type="button" aria-label={`${event.label}: Terminhinweis ausblenden`} disabled={saving} onClick={() => onDismiss(event)}>×</button>
    </div>
    {(event.kind === 'holiday' || event.kind === 'school') && <p className="occasion-credit">
      Quelle: <a href="https://www.openholidaysapi.org/" target="_blank" rel="noopener noreferrer">OpenHolidays API</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL</a>
    </p>}
  </aside>
}
