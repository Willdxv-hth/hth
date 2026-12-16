import { I18nProvider } from '../i18n'
import { SupportPanel } from '../support/SupportPanel'
import { backendConfig } from '../analytics/config'

export function SiteSupport() {
  return <main className="help">
    <div className="help-banner"><div className="bound">
      <h1>Player support</h1>
      <p>Get help with Santadventure or check an existing request.</p>
    </div></div>
    <div className="bound help-grid">
      <section className="form-card">
        {backendConfig ? <I18nProvider><SupportPanel standalone/></I18nProvider>
          : <><h2>Support is offline</h2><p>Use the <a href="https://santadventure.org/support/">online support page</a> to send a request.</p></>}
      </section>
      <aside><h2>Quick answers</h2>
        <details><summary>Why is a day locked?</summary><p>Advent doors open on London dates in December. Use Advent Mode or Play the demo to practise at any time.</p></details>
        <details><summary>How do I move my save?</summary><p>In the game, open Accessibility and choose Export save. On your other device, open Accessibility and choose Import save. Saves are specific to each browser and site address.</p></details>
        <details><summary>Why did my delivery stop?</summary><p>Stay beside the house until unloading finishes. If your sleigh is empty, visit a workshop or an active hub to refill.</p></details>
        <details><summary>How do I get a reply?</summary><p>Include an email address for a personal reply. Keep the reference you receive to check whether the request is open or resolved.</p></details>
      </aside>
    </div>
  </main>
}
