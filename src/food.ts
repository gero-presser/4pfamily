export type Rating={rating:number}
export function averageRatings(ratings:Rating[]){
  if(ratings.length===0)return null
  return ratings.reduce((sum,r)=>sum+r.rating,0)/ratings.length
}
