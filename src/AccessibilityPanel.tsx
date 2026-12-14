import { Icon } from './art'
import { languageOptions, useI18n } from './i18n'
import type { Settings } from './state/saveManager'
import './accessibility.css'
import { supportEmail, supportHref } from './analytics/config'

type AccessibilityPanelProps = {
  settings: Settings
  change: (settings: Settings) => void
  fullscreen: boolean
  toggleFullscreen: () => void
  fullscreenAvailable?: boolean
  download?: () => void
  upload?: (file: File) => void
  liveStats?: { sharing: boolean; change: (value: boolean) => void }
}

export function AccessibilityPanel({
  settings, change, fullscreen, toggleFullscreen, fullscreenAvailable = true, download, upload, liveStats,
}: AccessibilityPanelProps) {
  const { t, language, locale, setLanguage } = useI18n()
  const percentage = new Intl.NumberFormat(locale, { style: 'percent' })
  const fullscreenText = fullscreenAvailable ? (fullscreen ? 'Exit fullscreen' : 'Enter fullscreen') : 'Fullscreen unavailable'

  return (
    <div className="accessibility-panel">
      <fieldset className="access-panel-section access-language">
        <legend>
          <Icon name="map" size={16} />
          {t('Language')}
        </legend>
        <div className="access-language-choices">
          {languageOptions.map(option => (
            <label className="access-language-choice" key={option.id}>
              <input
                type="radio"
                name="access-language"
                checked={language === option.id}
                onChange={() => setLanguage(option.id)}
                value={option.id}
              />
              <span className="access-choice-label">
                <span className="access-language-code" aria-hidden="true">{option.id.toUpperCase()}</span>
                <span lang={option.id}>{option.name}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="access-panel-controls">
        <fieldset className="access-panel-section">
          <legend>
            <Icon name="compass" size={16} />
            {t('Display')}
          </legend>
          <div className="access-panel-rows">
            <div className="access-panel-row access-fullscreen-row">
              <span>{t('Fullscreen')}</span>
              <button type="button" className="access-button" disabled={!fullscreenAvailable} onClick={toggleFullscreen}>
                <span className="access-expand-icon" aria-hidden="true"><i /><i /><i /><i /></span>
                {t(fullscreenText)}
              </button>
            </div>
            {([['reducedMotion', 'Reduced motion'], ['highContrast', 'High contrast']] as const).map(([key, title]) => (
              <label className="access-panel-row access-switch-row" key={key}>
                <span>{t(title)}</span>
                <span className="access-switch-control">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={settings[key]}
                    onChange={event => change({ ...settings, [key]: event.currentTarget.checked })}
                  />
                  <span className="access-switch-track" aria-hidden="true" />
                  <span className="access-switch-state" aria-hidden="true">{t(settings[key] ? 'On' : 'Off')}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="access-panel-section">
          <legend>
            <Icon name="volume" size={16} />
            {t('Audio')}
          </legend>
          <div className="access-panel-rows">
            {([['music', 'Music'], ['sfx', 'Sound effects']] as const).map(([key, title]) => (
              <label className="access-level-row" key={key}>
                <span>{t(title)}</span>
                <output aria-hidden="true">{percentage.format(settings[key])}</output>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".05"
                  value={settings[key]}
                  aria-valuetext={percentage.format(settings[key])}
                  onChange={event => change({ ...settings, [key]: event.currentTarget.valueAsNumber })}
                />
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {liveStats && <fieldset className="access-panel-section">
        <legend>{t('Live activity')}</legend>
        <label className="access-panel-row access-switch-row">
          <span>{t('Share anonymous live activity')}</span>
          <span className="access-switch-control">
            <input type="checkbox" role="switch" checked={liveStats.sharing} onChange={event => liveStats.change(event.currentTarget.checked)}/>
            <span className="access-switch-track" aria-hidden="true" />
            <span className="access-switch-state" aria-hidden="true">{t(liveStats.sharing ? 'On' : 'Off')}</span>
          </span>
        </label>
        <p>{t('Shares your current region, progress and device category while you interact. No name, email or full save is sent.')}</p>
      </fieldset>}

      {supportHref && <fieldset className="access-panel-section">
        <legend>{t('Support')}</legend>
        <a className="access-button" href={supportHref}>{t('Email support')} · {supportEmail}</a>
      </fieldset>}

      {(download || upload) && (
        <fieldset className="access-panel-section access-saves">
          <legend>
            <Icon name="book" size={16} />
            {t('Saved game')}
          </legend>
          <div className="access-save-actions">
            {download && <button className="access-button" type="button" onClick={download}>{t('Export save')}</button>}
            {upload && (
              <label className="access-button access-file-label">
                {t('Import save')}
                <input type="file" accept=".json,application/json" onChange={event => {
                  const file = event.currentTarget.files?.[0]
                  event.currentTarget.value = ''
                  if (file) upload(file)
                }} />
              </label>
            )}
          </div>
        </fieldset>
      )}
    </div>
  )
}
