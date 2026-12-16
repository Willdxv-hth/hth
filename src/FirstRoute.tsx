import { useEffect, useMemo, useState } from 'react'
import { regions } from './data/regions'
import { buildingArt, entityArt, featureArt, santaArt } from './game/art'
import { useI18n } from './i18n'
import { regionStats, type GameSave } from './state/gameState'

// Reuse the map sprites so the route stays recognisable when its operator changes.
export function CottageRoute({ save }: { save: GameSave }) {
  const { t, format, entityText } = useI18n()
  const route = regionStats(save, 1)
  const index = regions[0].entities.findIndex(e => e.kind === 'delivery')
  const cottage = regions[0].entities[index]
  const art = useMemo(() => ({
    house: buildingArt('house', regions[0], index).toDataURL(),
    santa: santaArt('right', 0).toDataURL(),
    elf: entityArt('mentor').toDataURL(),
  }), [index])
  return <div className="cottage">
    <div className="route-scene" aria-hidden="true">
      <img src={art.house} alt=""/>
      <img className={route.rate > 0 ? 'walking' : ''} src={route.hub ? art.elf : art.santa} alt=""/>
    </div>
    <div><strong>{entityText(cottage).name}</strong>
      <p>{route.hub ? t('Elves run this route while you travel.') : t('You delivered here. Build a hub so elves handle new orders.')}</p>
      {route.hub > 0 && <b>{t('Regional orders')} · {format(route.orders)} · {format(route.rate, 1)}/s</b>}
    </div>
  </div>
}

export function CrookedTree({ finish }: { finish: () => void }) {
  const { t } = useI18n()
  const [offset, setOffset] = useState(-2)
  useEffect(() => {
    function adjust(event: KeyboardEvent) {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault()
        setOffset(value => Math.max(-2, Math.min(2, value + (event.key === 'ArrowRight' ? 1 : -1))))
      } else if (event.key === 'Enter' && !offset && !event.repeat) {
        event.preventDefault()
        finish()
      }
    }
    window.addEventListener('keydown', adjust)
    return () => window.removeEventListener('keydown', adjust)
  }, [offset, finish])
  const tree = useMemo(() => featureArt('*', regions[0], offset * 3).toDataURL(), [offset])
  return <div className="tree-puzzle">
    <img src={tree} width="96" alt=""/>
    <p role="status">{t(offset < 0 ? 'Star left of centre' : offset > 0 ? 'Star right of centre' : 'Star centred!')}</p>
    <button className="btn" disabled={offset === -2} onClick={() => setOffset(offset - 1)}>← {t('Left')}</button>
    <button className="btn btn-primary" disabled={offset !== 0} onClick={finish}>Enter · {t('Tie the star')}</button>
    <button className="btn" disabled={offset === 2} onClick={() => setOffset(offset + 1)}>{t('Right')} →</button>
  </div>
}
