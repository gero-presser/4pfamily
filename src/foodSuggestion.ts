export function isExistingDish(name:string,dishes:string[]){
  const normalized=name.trim().toLocaleLowerCase('de')
  return dishes.some(dish=>dish.trim().toLocaleLowerCase('de')===normalized)
}

export function trimReason(reason:string){
  return reason.trim().split(/\s+/).slice(0,25).join(' ')
}
