import { useId } from 'react'
import type { Mood, Personality } from './pet'

export type PetAnimation = 'idle' | 'hop' | 'sleep' | 'look' | 'feed' | 'cuddle' | 'play' | 'levelup'
export type PetCharacterProps = {
  stage: number
  mood: Mood
  personality?: Partial<Personality>
  animation?: PetAnimation
  size?: number
  label?: string
}

const C = { blue: '#2563EB', light: '#60A5FA', navy: '#1E3A8A', teal: '#2DD4BF', cream: '#FFF3DF', orange: '#F59E0B' }
const traitOrder = ['adventure_score', 'trust_score', 'comfort_score', 'calmness_score'] as const
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function personalityWeights(p: Partial<Personality> = {}) {
  const values = traitOrder.map(k => Math.max(0, p[k] ?? 0))
  const total = values.reduce((a, b) => a + b, 0)
  const weights = values.map(v => (total > 0 ? v / total : 0.25))
  const ranked = traitOrder.map((key, i) => ({ key, value: values[i], weight: weights[i] })).filter(t => t.value > 0).sort((a, b) => b.value - a.value)
  return { weights: { adventure: weights[0], trust: weights[1], comfort: weights[2], calm: weights[3] }, ranked }
}

const fx: Partial<Record<PetAnimation, string>> = { feed: '🍖', cuddle: '💙', play: '✨', levelup: '⭐' }

export function PetCharacter({ stage, mood, personality, animation = 'idle', size = 220, label }: PetCharacterProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const s = clamp(Math.round(stage), 1, 5)
  const { weights, ranked } = personalityWeights(personality)
  const sleeping = animation === 'sleep'
  const wingScale = clamp([0, 0.62, 0.74, 0.9, 0.98, 1.08][s] + (weights.adventure - 0.25) * 0.35, 0.5, 1.25)
  const tailScale = [0, 0.78, 0.9, 1, 1.06, 1.14][s]
  const earScale = [0, 0.86, 1, 1.04, 1.08, 1.12][s]
  const bodyW = 1 + (weights.comfort - 0.25) * 0.22
  const figureScale = [0, 0.88, 0.92, 0.96, 0.99, 1][s]
  const top = ranked[0]?.key
  const second = ranked[1]?.key
  const traits = new Set<string>()
  if (top && s >= 3) traits.add(top)
  if (second && s >= 4) traits.add(second)
  const mouthOpen = mood === 'enthusiastic' || animation === 'feed' || animation === 'play'
  const lid = sleeping ? 1 : mood === 'tired' ? 0.5 : mood === 'calm' ? 0.22 : 0
  const brow = {
    enthusiastic: ['M66 61 Q78 53 91 61', 'M109 61 Q122 55 134 62'],
    content: ['M66 62 Q78 55 91 63', 'M109 64 L134 62'],
    calm: ['M67 64 L91 64', 'M109 64 L133 64'],
    tired: ['M66 69 L91 64', 'M109 64 L134 69']
  }[mood]
  const id = (n: string) => `${n}-${uid}`

  return (
    <svg className={`pet-svg pet-anim-${animation} pet-stage-${s} pet-mood-${mood}`} viewBox="0 0 200 200" width={size} height={size} role="img" aria-label={label ?? `Familienwesen, Stufe ${s}, ${mood}`} focusable="false">
      <defs>
        <linearGradient id={id('body')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.light} /><stop offset=".35" stopColor={C.blue} /><stop offset="1" stopColor="#1D4FC4" /></linearGradient>
        <linearGradient id={id('tail')} gradientUnits="userSpaceOnUse" x1="160" y1="50" x2="140" y2="160"><stop offset="0" stopColor={C.teal} /><stop offset=".22" stopColor={C.teal} /><stop offset=".28" stopColor={C.light} /><stop offset=".75" stopColor={C.blue} /><stop offset="1" stopColor={C.navy} /></linearGradient>
        <linearGradient id={id('wing')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={C.blue} /><stop offset="1" stopColor={C.teal} /></linearGradient>
        <radialGradient id={id('belly')} cx=".5" cy=".35" r=".8"><stop offset="0" stopColor="#FFF9EE" /><stop offset="1" stopColor="#F6DDB4" /></radialGradient>
        <clipPath id={id('eyeL')}><ellipse cx="79" cy="79" rx="10.5" ry="11.5" /></clipPath>
        <clipPath id={id('eyeR')}><ellipse cx="121" cy="79" rx="10.5" ry="11.5" /></clipPath>
      </defs>

      <ellipse className="pet-shadow" cx="100" cy="184" rx="54" ry="8" fill="#0f172a" opacity=".16" />

      <g className="pet-figure" style={{ transformOrigin: '100px 184px' }}>
        <g transform={`translate(100 184) scale(${figureScale}) translate(-100 -184)`}>
          {/* Schwanz */}
          <g transform={`translate(132 150) scale(${tailScale}) translate(-132 -150)`}>
            <g className="pet-tail" style={{ transformOrigin: '132px 150px' }}>
              <path d="M128 160 C 164 176, 200 150, 193 112 C 190 90, 176 80, 166 58 C 160 74, 154 90, 142 102 C 154 114, 148 136, 126 144 Z" fill={`url(#${id('tail')})`} stroke={C.navy} strokeWidth="3" strokeLinejoin="round" />
              <path d="M150 140 C 168 140, 182 128, 183 112 C 176 124, 164 128, 150 128 Z" fill={C.light} opacity=".55" />
              <path d="M166 58 C 172 66, 178 70, 184 72 C 180 66, 178 60, 180 52 C 174 54, 170 54, 166 58Z" fill={C.teal} stroke={C.navy} strokeWidth="2.4" strokeLinejoin="round" />
              {s >= 2 && <path d="M152 142 C 164 148, 180 142, 188 128" fill="none" stroke={C.orange} strokeWidth="5" strokeLinecap="round" />}
              {s >= 5 && <path d="M174 82 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" fill={C.cream} stroke={C.orange} strokeWidth="1.5" />}
            </g>
          </g>

          {/* Flügel */}
          {[false, true].map(mirror => (
            <g key={mirror ? 'wl' : 'wr'} transform={mirror ? 'translate(200 0) scale(-1 1)' : undefined}>
              <g transform={`translate(128 118) scale(${wingScale}) translate(-128 -118)`}>
                <g className={mirror ? 'pet-wing pet-wing-left' : 'pet-wing'} style={{ transformOrigin: '128px 118px' }}>
                  <path d="M128 120 C 140 104, 154 92, 160 70 C 164 77, 170 79, 176 76 C 174 87, 178 95, 186 99 C 176 99, 172 105, 174 113 C 164 108, 154 115, 146 129 Z" fill={`url(#${id('wing')})`} stroke={C.navy} strokeWidth="3" strokeLinejoin="round" />
                  <path d="M130 120 C 142 102, 154 90, 160 71 M133 123 C 150 108, 166 102, 185 99" fill="none" stroke={C.navy} strokeWidth="2" strokeLinecap="round" opacity=".7" />
                  {traits.has('adventure_score') && <path d="M150 112 l6 -8 5 8 6 -8" fill="none" stroke={C.orange} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
                </g>
              </g>
            </g>
          ))}

          {/* Beine hinten und vorn */}
          <ellipse cx="62" cy="162" rx="16" ry="15" fill={C.blue} stroke={C.navy} strokeWidth="3" />
          <ellipse cx="138" cy="162" rx="16" ry="15" fill={C.blue} stroke={C.navy} strokeWidth="3" />
          <ellipse cx="58" cy="178" rx="13" ry="6.5" fill={C.light} stroke={C.navy} strokeWidth="3" />
          <ellipse cx="142" cy="178" rx="13" ry="6.5" fill={C.light} stroke={C.navy} strokeWidth="3" />

          <g className="pet-breath" style={{ transformOrigin: '100px 180px' }}>
            {/* Körper */}
            <g transform={`translate(100 0) scale(${bodyW} 1) translate(-100 0)`}>
              <path d="M57 148 C 54 120, 76 104, 100 104 C 124 104, 146 120, 143 148 C 142 170, 124 180, 100 180 C 76 180, 58 170, 57 148 Z" fill={`url(#${id('body')})`} stroke={C.navy} strokeWidth="3.4" strokeLinejoin="round" />
              <path d="M75 150 C 75 130, 87 121, 100 121 C 113 121, 125 130, 125 150 C 125 167, 114 174, 100 174 C 86 174, 75 167, 75 150 Z" fill={`url(#${id('belly')})`} />
              <path d="M82 142 Q100 148 118 142 M80 153 Q100 160 120 153 M84 164 Q100 169 116 164" fill="none" stroke="#E8C98F" strokeWidth="2" strokeLinecap="round" />
              {traits.has('comfort_score') && <path d="M90 116 C 94 124, 98 120, 100 128 C 102 120, 106 124, 110 116" fill={C.cream} stroke={C.navy} strokeWidth="2" strokeLinejoin="round" />}
              {traits.has('adventure_score') && <path d="M80 116 Q100 130 120 116 L118 124 Q100 138 82 124 Z" fill={C.orange} stroke={C.navy} strokeWidth="2.2" strokeLinejoin="round" />}
              {traits.has('trust_score') && <path d="M100 130 l3 6 7 1 -5 5 1 7 -6 -3 -6 3 1 -7 -5 -5 7 -1z" fill={C.teal} stroke={C.navy} strokeWidth="1.6" strokeLinejoin="round" />}
              {traits.has('calmness_score') && <g fill={C.teal} stroke={C.navy} strokeWidth="1.4"><circle cx="70" cy="138" r="3.2" /><circle cx="130" cy="138" r="3.2" /><circle cx="66" cy="150" r="2.4" /><circle cx="134" cy="150" r="2.4" /></g>}
            </g>
            <ellipse cx="82" cy="177" rx="14" ry="7" fill={C.light} stroke={C.navy} strokeWidth="3" />
            <ellipse cx="118" cy="177" rx="14" ry="7" fill={C.light} stroke={C.navy} strokeWidth="3" />
            <path d="M76 178 v4 M82 178 v5 M88 178 v4 M112 178 v4 M118 178 v5 M124 178 v4" stroke={C.navy} strokeWidth="2" strokeLinecap="round" />

            {/* Kopf */}
            <g className="pet-head" style={{ transformOrigin: '100px 112px' }}>
              {s >= 5 && (
                <g fill={C.cream} stroke={C.navy} strokeWidth="2.6" strokeLinejoin="round">
                  <path d="M86 50 C 78 36, 80 22, 92 12 C 92 26, 96 38, 98 50 Z" /><path d="M114 50 C 122 36, 120 22, 108 12 C 108 26, 104 38, 102 50 Z" />
                  <path d="M92 12 C 92 16, 91 20, 90 24 C 94 22, 96 18, 96 15 Z" fill={C.orange} stroke="none" /><path d="M108 12 C 108 16, 109 20, 110 24 C 106 22, 104 18, 104 15 Z" fill={C.orange} stroke="none" />
                </g>
              )}
              {s === 4 && (
                <g fill={C.cream} stroke={C.navy} strokeWidth="2.6" strokeLinejoin="round">
                  <path d="M87 50 C 84 40, 86 32, 92 26 C 94 34, 96 42, 97 50 Z" /><path d="M113 50 C 116 40, 114 32, 108 26 C 106 34, 104 42, 103 50 Z" />
                </g>
              )}
              {/* Ohren */}
              <g transform={`translate(82 58) scale(${earScale}) translate(-82 -58)`}>
                <g className="pet-ear" style={{ transformOrigin: '82px 58px' }}>
                  <path d="M60 68 C 52 46, 54 26, 62 14 C 78 26, 90 40, 92 56 Z" fill={C.blue} stroke={C.navy} strokeWidth="3.2" strokeLinejoin="round" />
                  <path d="M65 56 C 62 44, 63 34, 67 27 C 75 35, 81 43, 83 53 Z" fill={C.teal} opacity=".85" />
                </g>
              </g>
              <g transform={`translate(118 58) scale(${earScale}) translate(-118 -58)`}>
                <g className="pet-ear pet-ear-bent" style={{ transformOrigin: '118px 58px' }}>
                  <path d="M108 56 C 116 42, 130 32, 142 30 C 152 28, 160 32, 168 42 C 158 40, 152 44, 150 52 C 148 60, 142 66, 140 68 Z" fill={C.blue} stroke={C.navy} strokeWidth="3.2" strokeLinejoin="round" />
                  <path d="M120 54 C 126 46, 134 40, 142 38 C 148 38, 152 40, 156 43 C 150 44, 146 48, 145 54 Z" fill={C.teal} opacity=".85" />
                </g>
              </g>
              {/* Kopfform */}
              <path d="M52 92 C 48 62, 74 42, 100 42 C 126 42, 152 62, 148 92 C 154 100, 146 110, 137 107 C 128 116, 114 119, 100 119 C 86 119, 72 116, 63 107 C 54 110, 46 100, 52 92 Z" fill={`url(#${id('body')})`} stroke={C.navy} strokeWidth="3.4" strokeLinejoin="round" />
              {(traits.has('trust_score') || s >= 2) && <path d="M52 96 l-6 3 7 1 M148 96 l6 3 -7 1" fill="none" stroke={C.navy} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}
              {traits.has('comfort_score') && <path d="M54 98 C 58 106, 66 108, 70 106 M146 98 C 142 106, 134 108, 130 106" fill="none" stroke={C.cream} strokeWidth="3.4" strokeLinecap="round" />}
              {traits.has('trust_score') && <g fill={C.teal} opacity=".9"><ellipse cx="64" cy="98" rx="5" ry="3.4" /><ellipse cx="136" cy="98" rx="5" ry="3.4" /></g>}
              {s >= 5 && <path d="M100 55 l5 7 -5 7 -5 -7z" fill={C.teal} stroke={C.navy} strokeWidth="2" strokeLinejoin="round" />}
              {s >= 3 && s < 5 && <path d="M95 56 Q100 50 105 56" fill="none" stroke={C.teal} strokeWidth="3.4" strokeLinecap="round" />}
              {traits.has('calmness_score') && <g fill={C.teal}><circle cx="92" cy="60" r="1.8" /><circle cx="100" cy="57" r="1.8" /><circle cx="108" cy="60" r="1.8" /></g>}
              {/* Schnauze */}
              <path d="M78 99 C 80 90, 90 86, 100 86 C 110 86, 120 90, 122 99 C 124 109, 112 117, 100 117 C 88 117, 76 109, 78 99 Z" fill={`url(#${id('belly')})`} stroke={C.navy} strokeWidth="2.6" strokeLinejoin="round" />
              <path d="M94 91 C 94 88, 106 88, 106 91 C 106 96, 100 98, 100 98 C 100 98, 94 96, 94 91 Z" fill={C.navy} />
              <circle cx="98" cy="90.4" r="1.2" fill="#fff" opacity=".7" />
              {mouthOpen ? (
                <g><path d="M90 103 Q100 118 110 103 Q100 106 90 103 Z" fill={C.navy} stroke={C.navy} strokeWidth="2" strokeLinejoin="round" /><path d="M95 109 Q100 113 105 109 Q100 106 95 109 Z" fill={C.orange} /></g>
              ) : sleeping ? (
                <path d="M94 105 Q100 108 106 105" fill="none" stroke={C.navy} strokeWidth="2.6" strokeLinecap="round" />
              ) : mood === 'tired' ? (
                <path d="M94 106 Q100 104 106 106" fill="none" stroke={C.navy} strokeWidth="2.6" strokeLinecap="round" />
              ) : (
                <path d="M100 98 L100 101 M90 102 Q95 108 100 101 Q105 108 110 102" fill="none" stroke={C.navy} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              )}
              {mood !== 'tired' && !sleeping && <path d="M110 102 q4 -3 6 -6" fill="none" stroke={C.navy} strokeWidth="2.2" strokeLinecap="round" />}
              {/* Augen */}
              {sleeping ? (
                <path d="M69 80 Q79 88 89 80 M111 80 Q121 88 131 80" fill="none" stroke={C.navy} strokeWidth="3.4" strokeLinecap="round" />
              ) : (
                <>
                  <g className="pet-eyes" style={{ transformOrigin: '100px 79px' }}>
                    {[79, 121].map((cx, i) => (
                      <g key={cx}>
                        <ellipse cx={cx} cy="79" rx="10.5" ry="11.5" fill="#fff" stroke={C.navy} strokeWidth="2.6" />
                        <g className={animation === 'look' ? 'pet-pupils' : undefined}>
                          <circle cx={cx + 1.5} cy="80" r="7.4" fill={C.teal} stroke={C.navy} strokeWidth="1.2" />
                          <circle cx={cx + 1.5} cy="80.5" r="4.4" fill={C.navy} />
                          <circle cx={cx + 4} cy="76" r="2.5" fill="#fff" />
                          {mood === 'enthusiastic' && <circle cx={cx - 1} cy="84" r="1.2" fill="#fff" />}
                        </g>
                        {lid > 0 && <g clipPath={`url(#${id(i === 0 ? 'eyeL' : 'eyeR')})`}><rect x={cx - 12} y="66" width="24" height={23 * lid} fill={C.blue} stroke={C.navy} strokeWidth="2" /></g>}
                      </g>
                    ))}
                  </g>
                </>
              )}
              {/* Augenbrauen (leicht schelmisch: links höher) */}
              <path d={sleeping ? 'M67 66 Q78 62 90 66 M110 66 Q122 62 133 66' : `${brow[0]} ${brow[1]}`} fill="none" stroke={C.navy} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        </g>
      </g>

      {sleeping && <g className="pet-zzz" fill={C.navy} fontWeight="800" fontFamily="system-ui, sans-serif"><text x="138" y="52" fontSize="16">z</text><text x="150" y="38" fontSize="20">Z</text></g>}
      {fx[animation] && <text className="pet-fx" x="100" y="40" fontSize="30" textAnchor="middle" aria-hidden="true">{fx[animation]}</text>}
      {animation === 'levelup' && <circle className="pet-ring" cx="100" cy="110" r="60" fill="none" stroke={C.teal} strokeWidth="5" />}
    </svg>
  )
}

export function PetEgg({ size = 200, hatching = false, label = 'Geheimnisvolles Ei' }: { size?: number; hatching?: boolean; label?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <svg className={`pet-svg pet-egg${hatching ? ' pet-egg-hatching' : ''}`} viewBox="0 0 200 200" width={size} height={size} role="img" aria-label={label} focusable="false">
      <defs>
        <radialGradient id={`egg-${uid}`} cx=".38" cy=".3" r=".9"><stop offset="0" stopColor="#FFF9EE" /><stop offset=".55" stopColor={C.cream} /><stop offset="1" stopColor="#E9C98F" /></radialGradient>
      </defs>
      <ellipse cx="100" cy="184" rx="48" ry="7" fill="#0f172a" opacity=".16" />
      <g className="pet-egg-body" style={{ transformOrigin: '100px 182px' }}>
        <path d="M100 22 C 144 22, 168 90, 168 128 C 168 164, 138 184, 100 184 C 62 184, 32 164, 32 128 C 32 90, 56 22, 100 22 Z" fill={`url(#egg-${uid})`} stroke={C.navy} strokeWidth="3.4" />
        <g fill={C.blue} opacity=".9"><circle cx="72" cy="86" r="9" /><circle cx="128" cy="112" r="11" /><circle cx="80" cy="140" r="7" /><circle cx="116" cy="62" r="6" /></g>
        <g fill={C.teal}><circle cx="108" cy="150" r="6" /><circle cx="62" cy="116" r="5" /><circle cx="136" cy="76" r="5" /></g>
        <path d="M60 52 C 70 38, 82 32, 92 30" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".7" />
        {hatching && <path d="M70 100 l12 -10 10 14 12 -12 12 14 14 -10" fill="none" stroke={C.navy} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />}
      </g>
    </svg>
  )
}
