import { useEffect, useRef, useState } from 'react';
import {
  Activity, AlertCircle, ArrowUpRight, Bookmark, Download, ExternalLink, EyeOff, FolderOpen, History, Pause, Play, Plus, Power,
  Printer, Puzzle, RefreshCw, RotateCcw, Search, Settings, ShieldCheck, ShieldOff, X
} from 'lucide-react';
import type { BrowserState, DownloadInfo, ToolbarMenuAction, ToolbarPopupKind } from '../../electron/preload';
import VpnPanel from './VpnPanel';
import { downloadFileMeta } from './download-file';
import type { LanguageCode } from '../../electron/languages';
import { DEFAULT_ACCENT_COLOR } from '../../electron/customization-settings';
import { translate } from '../i18n';

type Props = { kind: ToolbarPopupKind };

const numberFormat = new Intl.NumberFormat('it-IT');

function formatBytes(bytes: number) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const amount = new Intl.NumberFormat('it-IT', { maximumFractionDigits: index ? 1 : 0 })
    .format(bytes / Math.pow(1024, index));
  return `${amount} ${units[index]}`;
}

function formatRemainingTime(seconds: number) {
  if (seconds >= 3600) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return minutes ? `${hours} ore e ${minutes} min` : `${hours} ore`;
  }
  if (seconds >= 60) return `${Math.ceil(seconds / 60)} min`;
  return `${Math.max(1, seconds)} sec`;
}

function downloadStatus(download: DownloadInfo) {
  const size = formatBytes(download.receivedBytes);
  if (download.state === 'completed') return `${size} · Fine`;
  if (download.state === 'cancelled') return 'Operazione annullata';
  if (download.state === 'interrupted') return download.receivedBytes ? `${size} · Interrotto` : 'Download interrotto';
  if (download.paused) return `${size} · In pausa`;
  const total = download.totalBytes > 0
    ? `${size} di ${formatBytes(download.totalBytes)}`
    : `${size} scaricati`;
  const remaining = download.remainingSeconds === null
    ? 'calcolo del tempo rimanente…'
    : `${formatRemainingTime(download.remainingSeconds)} rimanenti`;
  return `${total} · ${remaining}`;
}

export default function ToolbarPopup({ kind }: Props) {
  const [state, setState] = useState<BrowserState | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const rootRef = useRef<HTMLElement | null>(null);
  const firstMenuActionRef = useRef<HTMLButtonElement | null>(null);
  const language: LanguageCode = state?.settings.language ?? 'it';
  const t = (text: string) => translate(language, text);

  // Ask the main process for a window as tall as this panel's content, so an
  // almost empty popup stays short instead of occupying a fixed tall box.
  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    let frame = 0;
    const report = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const current = rootRef.current;
        if (!current) return;
        const height = kind === 'menu'
          ? current.scrollHeight + current.offsetHeight - current.clientHeight
          : current.getBoundingClientRect().height;
        const roundedHeight = Math.ceil(height);
        if (roundedHeight > 0) void window.umbrella.resizeToolbarPopup(roundedHeight);
      });
    };
    const observer = new ResizeObserver(report);
    observer.observe(node);
    report();
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [kind]);

  useEffect(() => {
    let active = true;
    let receivedState = false;
    const unsubscribe = window.umbrella.onState((nextState) => {
      receivedState = true;
      setState(nextState);
    });
    void window.umbrella.getState().then((nextState) => {
      if (active && !receivedState) setState(nextState);
    }).catch((error: unknown) => {
      console.error('[Umbrella] Could not load toolbar popup state:', error);
      if (active) setMessage('Impossibile caricare le informazioni.');
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') void window.umbrella.closeToolbarPopup();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, []);

  useEffect(() => {
    if (kind === 'menu') firstMenuActionRef.current?.focus();
  }, [kind]);

  useEffect(() => {
    document.documentElement.dataset.theme = state?.settings.theme ?? 'dark';
    document.documentElement.style.setProperty('--accent', state?.settings.accent ?? DEFAULT_ACCENT_COLOR);
    document.documentElement.style.setProperty('--accent-soft', 'color-mix(in srgb, var(--accent) 15%, transparent)');
    document.documentElement.style.setProperty('--accent-border', 'color-mix(in srgb, var(--accent) 38%, transparent)');
  }, [state?.settings.theme, state?.settings.accent]);

  const close = () => {
    void window.umbrella.closeToolbarPopup().catch((error: unknown) => {
      console.error('[Umbrella] Could not close toolbar popup:', error);
      setMessage('Impossibile chiudere il menu.');
    });
  };

  const sitePrivacy = state?.sitePrivacy;
  const activeTab = state?.tabs.find((tab) => tab.id === state.activeTabId);
  const blockedTrackers = sitePrivacy?.blockedTrackers ?? [];
  const downloads = [...(state?.downloads ?? [])].reverse().slice(0, 5);
  const activeDownloads = (state?.downloads ?? []).filter((download) => download.state === 'progressing').length;
  const completedDownloads = (state?.downloads ?? []).filter((download) => download.state === 'completed').length;
  const protectionEnabled = !!state?.settings.adBlockEnabled;
  const siteExcluded = !!sitePrivacy?.adBlockExcluded;
  const siteLabel = sitePrivacy?.origin
    ? new URL(sitePrivacy.origin).hostname
    : activeTab?.incognito ? 'Scheda privata' : 'Nessun sito aperto';

  const toggleGlobalProtection = async () => {
    if (busy || !state) return;
    setBusy(true);
    setMessage('');
    try {
      await window.umbrella.updateSettings({ adBlockEnabled: !protectionEnabled });
      setState(await window.umbrella.getState());
    } catch (error) {
      console.error('[Umbrella] Could not toggle the ad blocker:', error);
      setMessage('Impossibile modificare il blocco annunci.');
    } finally {
      setBusy(false);
    }
  };

  const toggleSiteProtection = async () => {
    if (!sitePrivacy?.origin || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const saved = await window.umbrella.setSiteAdBlockExcluded(sitePrivacy.origin, !siteExcluded);
      if (!saved) setMessage('Impossibile modificare la protezione per questo sito.');
      else setState(await window.umbrella.getState());
    } catch (error) {
      console.error('[Umbrella] Could not toggle site ad blocking:', error);
      setMessage('Impossibile modificare la protezione per questo sito.');
    } finally {
      setBusy(false);
    }
  };

  const reloadPage = () => {
    void window.umbrella.reload();
    close();
  };
  const runMenuAction = async (action: ToolbarMenuAction) => {
    try {
      const completed = await window.umbrella.toolbarMenuAction(action);
      if (!completed) {
        setMessage(action === 'restore-tab'
          ? 'Non ci sono schede chiuse da ripristinare.'
          : action === 'print'
            ? 'Nessuna pagina disponibile da stampare.'
            : 'Impossibile completare questa azione.');
      }
    } catch (error) {
      console.error('[Umbrella] Could not run toolbar menu action:', error);
      setMessage('Impossibile completare questa azione.');
    }
  };

  return (
    <main ref={rootRef} className={`toolbar-popup-root ${kind === 'menu' ? 'is-menu' : kind === 'adblock' ? 'is-adblock' : kind === 'vpn' ? 'is-vpn' : 'is-downloads'}`}>
      {kind !== 'menu' && <header className="toolbar-popup-header">
        <strong>{t(kind === 'downloads' ? 'Cronologia dei download recenti' : kind === 'vpn' ? 'Umbrella VPN' : 'Protezione del sito')}</strong>
        <button className="icon-button popup-close" aria-label="Chiudi menu" onClick={close}><X size={15} /></button>
      </header>}

      {kind === 'menu' ? <nav className="toolbar-popup-menu" aria-label={t('Altre opzioni')}>
        <button ref={firstMenuActionRef} onClick={() => void runMenuAction('new-tab')}><Plus size={15} /><span>{t('Nuova scheda')}</span><kbd>Ctrl+T</kbd></button>
        <button onClick={() => void runMenuAction('new-private-tab')}><EyeOff size={15} /><span>{t('Nuova scheda in incognito')}</span><kbd>Ctrl+Maiusc+N</kbd></button>
        <div className="toolbar-popup-menu-separator" />
        <button onClick={() => void runMenuAction('history')}><History size={15} /><span>{t('Cronologia')}</span><kbd>Ctrl+H</kbd></button>
        <button onClick={() => void runMenuAction('downloads')}><Download size={15} /><span>{t('Download')}</span><kbd>Ctrl+J</kbd></button>
        <button onClick={() => void runMenuAction('bookmarks')}><Bookmark size={15} /><span>{t('Preferiti')}</span></button>
        <button onClick={() => void runMenuAction('extensions')}><Puzzle size={15} /><span>{t('Estensioni')}</span></button>
        <button onClick={() => void runMenuAction('restore-tab')}><RotateCcw size={15} /><span>{t('Ripristina scheda chiusa')}</span><kbd>Ctrl+Maiusc+T</kbd></button>
        <div className="toolbar-popup-menu-separator" />
        <button onClick={() => void runMenuAction('find')}><Search size={15} /><span>{t('Cerca nella pagina')}</span><kbd>Ctrl+F</kbd></button>
        <button onClick={() => void runMenuAction('print')}><Printer size={15} /><span>{t('Stampa...')}</span><kbd>Ctrl+P</kbd></button>
        <div className="toolbar-popup-menu-separator" />
        <button onClick={() => void runMenuAction('appearance')}><Settings size={15} /><span>{t('Personalizza Umbrella')}</span></button>
        <button onClick={() => void runMenuAction('settings')}><Settings size={15} /><span>{t('Impostazioni')}</span></button>
      </nav> : kind === 'vpn' ? <VpnPanel language={language} /> : kind === 'downloads' ? <>
        <div className="download-popover-summary">
          <div><strong>{activeDownloads}</strong><span>In corso</span></div>
          <div><strong>{completedDownloads}</strong><span>Completati</span></div>
          <div><strong>{state?.downloads.length ?? 0}</strong><span>Totali</span></div>
        </div>
        {downloads.length
          ? <div className="download-popover-list">{downloads.map((download) => {
            const meta = downloadFileMeta(download.filename);
            const Icon = meta.icon;
            const progress = download.totalBytes > 0
              ? Math.min(100, Math.round((download.receivedBytes / download.totalBytes) * 100))
              : 0;
            const complete = download.state === 'completed';
            const failed = download.state === 'cancelled' || download.state === 'interrupted';
            const active = download.state === 'progressing';
            return <div className={`download-popover-item ${complete ? 'is-complete' : failed ? 'is-failed' : download.paused ? 'is-paused' : 'is-active'}`} key={download.id}>
              <span className={`download-file-icon tone-${meta.tone}`} title={meta.label}><Icon size={16} /></span>
              <div className="download-popover-info">
                <strong title={download.filename}>{download.filename}</strong>
                <small className={failed ? 'is-error' : complete ? 'is-complete' : download.paused ? 'is-paused' : ''}>
                  {downloadStatus(download)}
                </small>
                {active && <div
                  className={`download-progress-track ${download.totalBytes <= 0 && !download.paused ? 'is-indeterminate' : ''}`}
                  role="progressbar"
                  aria-label={`Download di ${download.filename}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  {...(download.totalBytes > 0 ? { 'aria-valuenow': progress } : {})}
                >
                  <span style={{ width: download.totalBytes > 0 ? `${progress}%` : download.paused ? '0%' : '32%' }} />
                </div>}
              </div>
              <div className="download-popover-actions">
                {active && <button
                  className="icon-button download-popover-action"
                  title={download.paused ? 'Riprendi' : 'Metti in pausa'}
                  aria-label={download.paused ? `Riprendi ${download.filename}` : `Metti in pausa ${download.filename}`}
                  onClick={() => void window.umbrella.downloadAction(download.id, download.paused ? 'resume' : 'pause')}
                >{download.paused ? <Play size={14} /> : <Pause size={14} />}</button>}
                {active && <button
                  className="icon-button download-popover-action danger-hover"
                  title="Annulla download"
                  aria-label={`Annulla ${download.filename}`}
                  onClick={() => void window.umbrella.downloadAction(download.id, 'cancel')}
                ><X size={14} /></button>}
                {complete && <button
                  className="icon-button download-popover-action"
                  title="Apri file"
                  aria-label={`Apri ${download.filename}`}
                  onClick={() => void window.umbrella.downloadAction(download.id, 'open')}
                ><ArrowUpRight size={14} /></button>}
                {complete && <button
                  className="icon-button download-popover-action"
                  title="Mostra nella cartella"
                  aria-label={`Mostra ${download.filename} nella cartella`}
                  onClick={() => void window.umbrella.downloadAction(download.id, 'show')}
                ><FolderOpen size={14} /></button>}
                {failed && <span className="download-popover-error" title="Download non riuscito"><AlertCircle size={15} /></span>}
              </div>
            </div>;
          })}</div>
          : <div className="download-popover-empty-state">
            <span><ArrowUpRight size={17} /></span>
            <strong>{t('Nessun download recente')}</strong>
            <p>{t('I file che scarichi compariranno qui con dimensione e stato.')}</p>
          </div>}
        <button className="download-history-link" onClick={() => {
          void window.umbrella.openDownloadsHistory().then((opened) => {
            if (!opened) setMessage('Impossibile aprire la cronologia dei download.');
          }).catch((error: unknown) => {
            console.error('[Umbrella] Could not open download history:', error);
            setMessage('Impossibile aprire la cronologia dei download.');
          });
        }}>{t('Apri tutti i download')} <ExternalLink size={14} /></button>
      </> : (() => {
        const status = !protectionEnabled
          ? 'Disattivata'
          : !state?.adBlockReady
            ? state?.adBlockError ? 'Errore filtri' : 'Avvio filtri'
            : siteExcluded ? 'In pausa su questo sito' : 'Protezione attiva';
        const statusTone = !protectionEnabled || state?.adBlockError
          ? 'is-off'
          : siteExcluded || !state?.adBlockReady ? 'is-warning' : 'is-on';
        return <>
          <section className={`adblock-overview ${statusTone}`}>
            <div className="adblock-overview-heading">
              <span className="adblock-overview-icon">
                {statusTone === 'is-on' ? <ShieldCheck size={18} /> : <ShieldOff size={18} />}
              </span>
              <div>
                <strong>Protezione annunci e tracker</strong>
                <small>{siteLabel}</small>
              </div>
              <span className={`adblock-status-pill ${statusTone}`}>{status}</span>
            </div>
            <div className="adblock-global-control">
              <div>
                <strong>Protezione globale</strong>
                <small>Applica i filtri alle pagine del browser</small>
              </div>
              <button
                className={`adblock-global-toggle ${protectionEnabled ? 'is-on' : 'is-off'}`}
                aria-pressed={protectionEnabled}
                aria-label={protectionEnabled ? 'Disattiva protezione globale' : 'Attiva protezione globale'}
                disabled={busy}
                onClick={() => void toggleGlobalProtection()}
              >
                <Power size={15} />
                {protectionEnabled ? 'Attiva' : 'Disattivata'}
              </button>
            </div>
          </section>

          {protectionEnabled && !state?.adBlockReady
            ? <div className={`adblock-engine-state ${state?.adBlockError ? 'is-error' : ''}`} role="status">
                <span>{state?.adBlockError ? <AlertCircle size={17} /> : <Activity size={17} />}</span>
                <div>
                  <strong>{state?.adBlockError ? 'Filtri non disponibili' : 'Preparazione della protezione'}</strong>
                  <p>{state?.adBlockError ? 'Controlla la connessione e riavvia la protezione.' : 'Umbrella sta caricando le liste di blocco.'}</p>
                </div>
              </div>
            : protectionEnabled && <section className="adblock-stats-grid" aria-label="Statistiche AdBlock">
                <div className="adblock-stat-card">
                  <span>Bloccati qui</span>
                  <strong>{numberFormat.format(sitePrivacy?.blockedRequestCount ?? 0)}</strong>
                  <small>{sitePrivacy?.blockedPagePercent ?? 0}% delle richieste</small>
                </div>
                <div className="adblock-stat-card">
                  <span>Domini connessi</span>
                  <strong>{numberFormat.format(sitePrivacy?.connectedDomainCount ?? 0)}</strong>
                  <small>di {numberFormat.format(sitePrivacy?.knownDomainCount ?? 0)} rilevati</small>
                </div>
                <div className="adblock-stat-card is-total">
                  <span>Bloccati in totale</span>
                  <strong>{numberFormat.format(sitePrivacy?.blockedTotal ?? 0)}</strong>
                  <small>{sitePrivacy?.blockedTotalPercent ?? 0}% delle richieste</small>
                </div>
              </section>}

          {protectionEnabled && blockedTrackers.length > 0 && <section className="adblock-tracker-section">
            <div className="adblock-tracker-heading"><strong>Richieste bloccate</strong><small>{blockedTrackers.length} domini</small></div>
            <ul className="adblock-tracker-list">
              {blockedTrackers.slice(0, 4).map(({ hostname, count }) => <li key={hostname}>
                <span><ShieldOff size={12} />{hostname}</span><strong>{numberFormat.format(count)}</strong>
              </li>)}
            </ul>
          </section>}

          {protectionEnabled && sitePrivacy?.origin
            ? <button
              className={`adblock-site-action ${siteExcluded ? 'is-excluded' : ''}`}
              disabled={busy}
              onClick={() => void toggleSiteProtection()}
            >{siteExcluded
              ? <><ShieldCheck size={14} /> Riattiva la protezione su questo sito</>
              : <><ShieldOff size={14} /> Metti in pausa su questo sito</>}</button>
            : !sitePrivacy?.origin && <p className="adblock-popover-note">
              {activeTab?.incognito
                ? t('Le eccezioni per sito non sono disponibili nelle schede private.')
                : t('Apri un sito per vedere e modificare la protezione.')}
            </p>}

          <button className="adblock-reload" onClick={reloadPage}><RefreshCw size={13} /> {t('Ricarica la pagina')}</button>
        </>;
      })()}
      {message && <p className="toolbar-popup-message" role="status">{message}</p>}
    </main>
  );
}
