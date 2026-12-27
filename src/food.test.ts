import {describe,it,expect} from 'vitest'
import {averageRatings} from './food'

describe('Essen-Durchschnitt',()=>{
 it('ignoriert keine abgegebenen Bewertungen',()=>expect(averageRatings([])).toBeNull())
 it('berechnet Durchschnitt abgegebener Bewertungen',()=>expect(averageRatings([{rating:5},{rating:4},{rating:3}])).toBe(4))
 it('behandelt 0 als abgegebene Bewertung',()=>expect(averageRatings([{rating:0},{rating:5}])).toBe(2.5))
})
