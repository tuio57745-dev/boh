import { useEffect, useRef, useState } from 'react';
import { Copy, Download, Plus, Users, X } from 'lucide-react';
import QRCode from 'qrcode';

interface RoomEntry {
  code: string;
  players: number;
  phase: string;
  mode: string;
}

interface RoomsModalProps {
  currentRoom: string;
  isStandalone?: boolean;
  serverUrl?: string;
  onConnectServer?: (url: string) => void;
  onClose: () => void;
  onJoin: (code: string) => void;
}

const MULTIPLAYER_URL = 'https://ais-pre-tde4d54hswvcjzui4wryl6-1025417044354.europe-west2.run.app/';

export function RoomsModal({
  currentRoom,
  isStandalone,
  serverUrl,
  onConnectServer,
  onClose,
  onJoin,
}: RoomsModalProps) {
  const [rooms, setRooms] = useState<RoomEntry[]>([]);
  const [codeInput, setCodeInput] = useState('');
  const [wsInput, setWsInput] = useState(serverUrl || '');
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    fetch('/api/rooms')
      .then((r) => r.json())
      .then((data: { rooms?: RoomEntry[] }) => {
        if (Array.isArray(data.rooms)) setRooms(data.rooms);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const canvas = qrCanvasRef.current;
    if (!canvas) return;
    QRCode.toCanvas(
      canvas,
      MULTIPLAYER_URL,
      {
        width: 196,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      },
      () => {}
    );
  }, []);

  const copyCode = () => {
    navigator.clipboard?.writeText(currentRoom).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const copyLink = () => {
    navigator.clipboard?.writeText(MULTIPLAYER_URL).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1600);
  };

  const downloadQr = () => {
    const canvas = qrCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'BloxParty-QR.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const createRandomRoom = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    onJoin(code);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 text-slate-100">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-white/12 bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-display text-xl font-extrabold text-amber-300">Stanze Multiplayer</h2>
            <p className="text-xs text-slate-400">
              Inquadra il QR code o condividi il codice stanza per giocare insieme dal vivo
            </p>
          </div>
          <button
            type="button"
            aria-label="Chiudi stanze"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* QR Code invite section */}
          <div className="flex flex-col items-center gap-3 rounded-lg border border-white/10 bg-slate-900 p-4 sm:flex-row">
            <canvas
              ref={qrCanvasRef}
              width={196}
              height={196}
              className="h-[164px] w-[164px] shrink-0 rounded-lg bg-white p-1"
              aria-label="QR code multiplayer BloxParty"
            />
            <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center sm:items-start sm:text-left">
              <div className="font-display text-sm font-extrabold text-white">
                QR Code Multiplayer
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                Scansiona con la fotocamera del telefono per aprire subito il gioco online ed entrare in <span className="font-mono-num font-bold text-amber-300">{currentRoom}</span>.
              </p>
              <div className="w-full truncate rounded border border-white/10 bg-slate-950/70 px-2 py-1 font-mono-num text-[10px] text-sky-300">
                {MULTIPLAYER_URL}
              </div>
              <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                <button
                  type="button"
                  onClick={downloadQr}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Scarica QR
                </button>
                <button
                  type="button"
                  onClick={copyLink}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  {copiedLink ? 'Copiato!' : 'Copia link'}
                </button>
              </div>
            </div>
          </div>

          {/* Current room */}
          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-slate-900 px-4 py-3">
            <div>
              <div className="text-[11px] font-medium text-slate-400">Stanza attuale</div>
              <div className="font-display text-lg font-extrabold tracking-widest text-white">{currentRoom}</div>
            </div>
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-slate-700"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              {copied ? 'Copiato!' : 'Copia codice'}
            </button>
          </div>

          {/* Join / Create */}
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={6}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="Codice stanza (es. ABCD)"
              className="flex-1 rounded-lg border border-white/15 bg-slate-900 px-3 py-2 font-mono-num text-sm tracking-wider text-white placeholder-slate-500 outline-none focus:border-amber-300"
            />
            <button
              type="button"
              disabled={!codeInput}
              onClick={() => {
                onJoin(codeInput);
                onClose();
              }}
              className="cursor-pointer rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40 whitespace-nowrap"
            >
              Entra
            </button>
            <button
              type="button"
              onClick={createRandomRoom}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/60 bg-amber-400/15 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/25 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Nuova
            </button>
          </div>

          {/* Active rooms list */}
          <div>
            <div className="mb-2 text-xs font-semibold text-slate-300">Stanze attive</div>
            <div className="divide-y divide-white/8 rounded-lg border border-white/10 bg-slate-900/60">
              {rooms.length === 0 ? (
                <div className="px-4 py-3 text-xs text-slate-400">Nessun’altra stanza attiva al momento.</div>
              ) : (
                rooms.map((r) => (
                  <div key={r.code} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-sm font-bold text-white">{r.code}</span>
                        <span className="truncate text-xs text-slate-400">{r.mode}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="inline-flex items-center gap-1 font-mono-num text-xs text-slate-300">
                        <Users className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                        {r.players}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onJoin(r.code);
                          onClose();
                        }}
                        className="cursor-pointer rounded-md border border-white/15 bg-slate-800 px-3 py-1 text-xs font-semibold text-white hover:border-amber-300 hover:text-amber-200"
                      >
                        {r.code === currentRoom ? 'Sei qui' : 'Unisciti'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
          {/* Custom server connection when running standalone HTML / file:// */}
          {isStandalone && onConnectServer && (
            <div className="space-y-2 rounded-lg border border-sky-400/25 bg-sky-500/10 p-3.5">
              <div className="font-display text-xs font-bold text-sky-200">
                Server Multiplayer (ws:// / wss://)
              </div>
              <p className="text-[11px] leading-relaxed text-slate-300">
                Da file locale AI Studio blocca il WebSocket diretto: apri il{' '}
                <a
                  href={MULTIPLAYER_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-amber-300 underline hover:text-amber-200"
                >
                  link online
                </a>{' '}
                oppure incolla qui l’indirizzo di un tuo server BloxParty.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={wsInput}
                  onChange={(e) => setWsInput(e.target.value)}
                  placeholder="ws://192.168.1.10:3000/ws"
                  className="flex-1 rounded-lg border border-white/15 bg-slate-950 px-3 py-1.5 font-mono-num text-xs text-white placeholder-slate-500 outline-none focus:border-sky-300"
                />
                <button
                  type="button"
                  onClick={() => {
                    onConnectServer(wsInput);
                    onClose();
                  }}
                  className="cursor-pointer rounded-lg bg-sky-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-sky-300 whitespace-nowrap"
                >
                  Connetti
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
