import { useState } from 'react';
import { Activity, AlertCircle, Shield, ShieldCheck, ShieldOff, X } from 'lucide-react';
import type { SitePrivacyState } from '../../electron/preload';
import type { SitePermissionName } from '../../electron/storage';
import type { LanguageCode } from '../../electron/languages';
import { translate } from '../i18n';

type Props = {
  language: LanguageCode;
  state: SitePrivacyState;
  onClose: () => void;
  onPermissionChange: (permission: SitePermissionName, allowed: boolean | null) => Promise<boolean>;
  onAdBlockChange: (excluded: boolean) => Promise<boolean>;
};

const permissionLabels: Record<SitePermissionName, string> = {
  media: 'Fotocamera e microfono',
  geolocation: 'Posizione',
  notifications: 'Notifiche',
  'clipboard-read': 'Lettura appunti',
  midiSysex: 'Dispositivi MIDI'
};
const permissionNames = Object.keys(permissionLabels) as SitePermissionName[];

export default function SitePrivacyPanel({ state, language, onClose, onPermissionChange, onAdBlockChange }: Props) {
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const t = (text: string) => translate(language, text);
  const blockedCount = state.blockedRequestCount;

  const updatePermission = async (permission: SitePermissionName, value: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const saved = await onPermissionChange(permission, value === 'ask' ? null : value === 'allow');
      setFeedback(saved ? '' : 'Impossibile aggiornare il permesso. Riprova sul sito attivo.');
    } catch (error) {
      console.error('[Umbrella] Could not update site permission:', error);
      setFeedback('Impossibile aggiornare il permesso.');
    } finally {
      setBusy(false);
    }
  };

  const updateAdBlock = async (excluded: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const saved = await onAdBlockChange(excluded);
      setFeedback(saved ? '' : 'Impossibile aggiornare l’eccezione del sito.');
    } catch (error) {
      console.error('[Umbrella] Could not update site ad-block exception:', error);
      setFeedback('Impossibile aggiornare l’eccezione del sito.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="site-privacy-panel" role="dialog" aria-label={t('Privacy e permessi del sito')}>
      <header className="site-privacy-header">
        <span className="site-privacy-icon"><Shield size={17} /></span>
        <div><strong>{t('Privacy del sito')}</strong><small>{state.origin}</small></div>
        <button className="icon-button" aria-label={t('Chiudi pannello privacy')} onClick={onClose}><X size={16} /></button>
      </header>

      <section className={`site-protection-summary ${!state.adBlockEnabled ? 'is-disabled' : state.adBlockExcluded ? 'is-paused' : 'is-active'}`}>
        <span className="site-protection-summary-icon">
          {!state.adBlockEnabled ? <ShieldOff size={17} /> : state.adBlockExcluded ? <AlertCircle size={17} /> : <ShieldCheck size={17} />}
        </span>
        <div className="site-protection-summary-copy">
          <strong>Protezione annunci e tracker</strong>
          <small>{!state.adBlockEnabled ? 'Il blocco globale è disattivato' : state.adBlockExcluded ? 'La protezione è in pausa per questo sito' : 'Questo sito è protetto da Umbrella'}</small>
        </div>
        <span className="site-protection-status">{!state.adBlockEnabled ? 'Spenta' : state.adBlockExcluded ? 'In pausa' : 'Attiva'}</span>
      </section>

      <section className="site-privacy-section">
        <div className="site-privacy-section-heading">
          <h3>{t('Protezione da tracker')}</h3>
          <small>CONTROLLO DEL SITO</small>
        </div>
        <label className="setting-toggle site-privacy-adblock">
          <span>
            <strong>{t('Protezione su questo sito')}</strong>
            <small>{t(state.adBlockEnabled ? state.adBlockExcluded ? 'Escluso per questo sito' : 'Attiva su questo sito' : 'Attiva prima la protezione globale')}</small>
          </span>
          <input
            type="checkbox"
            checked={state.adBlockEnabled && !state.adBlockExcluded}
            disabled={!state.adBlockEnabled || busy}
            onChange={(event) => void updateAdBlock(!event.target.checked)}
          /><i />
        </label>
        <div className="site-privacy-stats">
          <div>
            <span>Richieste bloccate</span>
            <strong>{blockedCount.toLocaleString('it-IT')}</strong>
          </div>
          <div>
            <span>Quota bloccata</span>
            <strong>{state.blockedPagePercent}%</strong>
          </div>
        </div>
        <p className="site-privacy-note">{t('La modifica può richiedere il ricaricamento della pagina.')}</p>
        <div className="site-tracker-heading">
          <strong>Domini bloccati</strong>
          <small>{state.blockedTrackers.length}</small>
        </div>
        {state.blockedTrackers.length
          ? <ul className="tracker-list">{state.blockedTrackers.slice(0, 6).map(({ hostname, count }) => <li key={hostname}><span><ShieldOff size={12} />{hostname}</span><small>{count}</small></li>)}</ul>
          : <div className="site-tracker-empty">
              {state.adBlockEnabled ? <Activity size={14} /> : <ShieldOff size={14} />}
              <span>{t('Nessuna richiesta bloccata rilevata in questa sessione.')}</span>
            </div>}
        <p className="site-privacy-note">{t('Conteggi temporanei e locali; non vengono inviati.')}</p>
      </section>

      <section className="site-privacy-section site-permissions-section">
        <div className="site-privacy-section-heading">
          <h3>{t('Permessi')}</h3>
          <small>ACCESSO AL DISPOSITIVO</small>
        </div>
        <div className="site-permission-list">
          {permissionNames.map((permission) => {
            const value = state.permissions[permission];
            return <label className="site-permission-row" key={permission}>
              <span>{t(permissionLabels[permission])}</span>
              <select disabled={busy} aria-label={`${t('Permesso')}: ${t(permissionLabels[permission])}`} value={value === undefined ? 'ask' : value ? 'allow' : 'block'} onChange={(event) => void updatePermission(permission, event.target.value)}>
                <option value="ask">{t('Chiedi')}</option>
                <option value="allow">{t('Consenti')}</option>
                <option value="block">{t('Blocca')}</option>
              </select>
            </label>;
          })}
        </div>
        <p className="site-privacy-note">{t('Le modifiche valgono per questa origine. Un sito già aperto potrebbe dover essere ricaricato.')}</p>
      </section>
      {feedback && <p className="site-privacy-feedback" role="status">{feedback}</p>}
    </aside>
  );
}
