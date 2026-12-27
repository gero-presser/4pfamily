import {describe,it,expect} from 'vitest'
import {isExistingDish,trimReason} from './foodSuggestion'

describe('Essenstipp',()=>{
  it('erkennt vorhandene Gerichte unabhängig von Groß-/Kleinschreibung',()=>{
    expect(isExistingDish('  pizza  ',['Pizza','Sushi'])).toBe(true)
  })
  it('begrenzt Begründungen auf 25 Wörter',()=>{
    expect(trimReason('eins zwei drei vier fünf sechs').split(' ').length).toBe(6)
    expect(trimReason(Array.from({length:30},(_,i)=>String(i)).join(' ')).split(' ').length).toBe(25)
  })
})
