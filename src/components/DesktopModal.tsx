import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  Loader2,
  MonitorDown,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { DEFAULT_SERVER_URL } from '../game/protocol';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface DesktopModalProps {
  onClose: () => void;
  onDownloadHtml: () => void;
  downloadingHtml: boolean;
  isStandalone: boolean;
  initialTab?: 'exe' | 'phone';
}

const PHONE_URL = `${DEFAULT_SERVER_URL}/`;

export function DesktopModal({
  onClose,
  onDownloadHtml,
  downloadingHtml,
  isStandalone,
  initialTab,
}: DesktopModalProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [tab, setTab] = useState<'exe' | 'phone'>(
    initialTab || (isIOS || isAndroid ? 'phone' : 'exe')
  );
  const [downloadingExe, setDownloadingExe] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (tab !== 'phone') return;
    const canvas = qrCanvasRef.current;
    if (!canvas) return;
    QRCode.toCanvas(
      canvas,
      PHONE_URL,
      {
        width: 148,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0f172a', light: '#ffffff' },
      },
      () => {}
    );
  }, [tab]);

  const handleDownloadExeKit = async () => {
    if (downloadingExe) return;
    setDownloadingExe(true);
    setStatus('Preparazione BloxParty-Windows-EXE.zip...');
    try {
      const urls = isStandalone
        ? [`${DEFAULT_SERVER_URL}/api/bloxparty-exe-kit`]
        : ['/api/bloxparty-exe-kit', `${DEFAULT_SERVER_URL}/api/bloxparty-exe-kit`];

      let blob: Blob | null = null;
      for (const url of urls) {
        try {
          const res = await fetch(url, {
            cache: 'no-store',
            credentials: url.startsWith('/') ? 'include' : 'omit',
          });
          if (!res.ok) continue;
          const buf = await res.arrayBuffer();
          const bytes = new Uint8Array(buf);
          if (bytes.length > 1000 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
            blob = new Blob([buf], { type: 'application/zip' });
            break;
          }
        } catch {
          // try next URL
        }
      }

      if (!blob) {
        setStatus('Impossibile scaricare ora. Riprova tra poco o controlla la connessione.');
        return;
      }

      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = 'BloxParty-Windows-EXE.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
      setStatus('Kit scaricato! Estrai lo ZIP su Windows e apri CREA-EXE.bat.');
    } finally {
      setDownloadingExe(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 text-slate-100">
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-sky-400/35 bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2">
            {tab === 'phone' ? (
              <Smartphone className="h-5 w-5 text-emerald-300" aria-hidden="true" />
            ) : (
              <MonitorDown className="h-5 w-5 text-sky-300" aria-hidden="true" />
            )}
            <h2 className="font-display text-lg font-extrabold text-white">
              {tab === 'phone' ? 'BloxParty su Telefono' : 'BloxParty per PC (.exe)'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Chiudi finestra download"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mode switch tabs */}
        <div className="grid grid-cols-2 gap-1 border-b border-white/10 bg-slate-900/60 p-2">
          <button
            type="button"
            onClick={() => {
              setStatus(null);
              setTab('exe');
            }}
            className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold transition-colors ${
              tab === 'exe'
                ? 'bg-sky-400 text-slate-950'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <MonitorDown className="h-4 w-4" aria-hidden="true" />
            PC (.exe)
          </button>
          <button
            type="button"
            onClick={() => {
              setStatus(null);
              setTab('phone');
            }}
            className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold transition-colors ${
              tab === 'phone'
                ? 'bg-emerald-400 text-slate-950'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            Telefono
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {tab === 'exe' ? (
            <>
              <div className="flex items-start gap-2.5 rounded-lg border border-emerald-400/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                <span>
                  <strong>BloxParty.exe</strong> apre la versione online con multiplayer vero
                  (ricordati di premere <strong>Publish</strong> per aggiornarla). Il file{' '}
                  <strong>BloxParty.html</strong> aperto da PC va in locale perché AI Studio blocca
                  i WebSocket da <code>file://</code>, ma puoi collegare un server <code>ws://</code>{' '}
                  nelle Stanze.
                </span>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={downloadingExe}
                  onClick={handleDownloadExeKit}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-sky-400 px-4 py-3 text-sm font-black text-slate-950 transition-colors hover:bg-sky-300 disabled:opacity-60"
                >
                  {downloadingExe ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  {downloadingExe ? 'Preparazione ZIP...' : 'Scarica Kit Windows (.exe)'}
                </button>

                {!isStandalone && (
                  <button
                    type="button"
                    disabled={downloadingHtml}
                    onClick={onDownloadHtml}
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-100 transition-colors hover:bg-slate-800 disabled:opacity-60"
                  >
                    <FileCode2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                    {downloadingHtml
                      ? 'Preparazione HTML...'
                      : 'Scarica BloxParty.html (file unico)'}
                  </button>
                )}
              </div>

              {status && (
                <div className="rounded-lg border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-center text-xs font-semibold text-amber-200">
                  {status}
                </div>
              )}

              <div className="space-y-1.5 rounded-lg border border-white/10 bg-slate-900/70 p-3.5 text-xs text-slate-300">
                <div className="font-display text-xs font-bold text-amber-300">
                  Come creare BloxParty.exe su Windows:
                </div>
                <p>
                  <strong className="text-white">1.</strong> Estrai lo ZIP scaricato.
                </p>
                <p>
                  <strong className="text-white">2.</strong> Fai doppio clic su{' '}
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-sky-300">
                    CREA-EXE.bat
                  </span>{' '}
                  (serve Node.js LTS).
                </p>
                <p>
                  <strong className="text-white">3.</strong> Apri{' '}
                  <span className="font-mono-num text-[11px] font-bold text-emerald-300">
                    dist\BloxParty.exe
                  </span>{' '}
                  e gioca online!
                </p>
              </div>
            </>
          ) : (
            <>
              {/* One-tap install button when supported (Android Chrome / Edge) */}
              {isInstalled ? (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-3 text-xs font-bold text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  BloxParty è già installata come app su questo dispositivo!
                </div>
              ) : isInstallable ? (
                <button
                  type="button"
                  onClick={() => {
                    install().catch(() => {});
                  }}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-400 px-4 py-3 text-sm font-black text-slate-950 transition-colors hover:bg-emerald-300"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Installa App sul telefono
                </button>
              ) : (
                <div className="flex items-start gap-2.5 rounded-lg border border-emerald-400/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span>
                    I comandi touch (joystick, salto e camera) e il multiplayer online sono già
                    pronti! Scansiona il QR code qui sotto dal telefono e aggiungilo alla schermata
                    Home.
                  </span>
                </div>
              )}

              {/* QR code to open straight on phone */}
              <div className="flex flex-col items-center gap-2 rounded-lg border border-white/10 bg-slate-900 p-3.5 sm:flex-row sm:gap-4">
                <canvas
                  ref={qrCanvasRef}
                  width={148}
                  height={148}
                  className="h-[132px] w-[132px] shrink-0 rounded-lg bg-white p-1"
                  aria-label="QR code BloxParty telefono"
                />
                <div className="space-y-1.5 text-center sm:text-left">
                  <div className="font-display text-sm font-extrabold text-white">
                    Apri sul telefono
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    Inquadra con la fotocamera del telefono: parte subito con schermo intero e
                    multiplayer online (dopo aver premuto <strong>Publish</strong>).
                  </p>
                </div>
              </div>

              {/* Android guide */}
              <div className="space-y-1 rounded-lg border border-white/10 bg-slate-900/70 p-3 text-xs text-slate-300">
                <div className="font-display text-xs font-bold text-emerald-300">
                  Android (Chrome)
                </div>
                <p>
                  <strong className="text-white">1.</strong> Apri il link in Chrome.
                </p>
                <p>
                  <strong className="text-white">2.</strong> Tocca <strong className="text-white">⋮</strong>{' '}
                  in alto a destra → <strong className="text-white">Installa app</strong> (o{' '}
                  <em>Aggiungi a schermata Home</em>).
                </p>
              </div>

              {/* iPhone / iPad guide */}
              <div className="space-y-1 rounded-lg border border-white/10 bg-slate-900/70 p-3 text-xs text-slate-300">
                <div className="font-display text-xs font-bold text-sky-300">
                  iPhone / iPad (Safari)
                </div>
                <p>
                  <strong className="text-white">1.</strong> Apri il link in Safari.
                </p>
                <p>
                  <strong className="text-white">2.</strong> Tocca{' '}
                  <strong className="text-white">Condividi</strong> (quadrato con freccia) →{' '}
                  <strong className="text-white">Aggiungi alla schermata Home</strong>.
                </p>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-400">
                Vuoi un vero file <strong className="text-slate-200">.apk</strong> per Android? Puoi
                generarlo gratis in 2 minuti inserendo il link pubblicato su{' '}
                <strong className="text-slate-200">pwabuilder.com</strong>.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
