import { transports } from '../simulation/config'

type Translate = (message:string, params?:Record<string,string|number>)=>string
export function dayBenefit(day:number, t:Translate) {
  const vehicle = transports.find(v=>v.unlockDay===day)
  if(vehicle) return t('Workshop · {item} for {cost} canes',{item:t(vehicle.name),cost:vehicle.cost})
  const bonus: Record<number,[string,number]> = {
    6:['Production',6],11:['Production',12],15:['Production',45],
    9:['Fleet',12],17:['Fleet',35],21:['Fleet',100],
    12:['Storage',500],23:['Storage',2000],
  }
  if(day===25) return t('Completion report')
  const change=bonus[day]
  if(change) return t(change[0])+' +'+change[1]+(change[0]==='Storage'?'':'/s')
  return t('Build delivery hub')+' · +'+(15+day*3)+' '+t('Candy Canes')
}
