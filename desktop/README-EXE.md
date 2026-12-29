# BloxParty Desktop (`.exe` per Windows)

Questa cartella contiene tutto il necessario per creare **`BloxParty.exe`** su Windows con **multiplayer online funzionante**.

## Come creare `BloxParty.exe` (modo facile)
1. Assicurati di avere [Node.js](https://nodejs.org/) (versione LTS) installato su Windows.
2. Fai doppio clic su **`CREA-EXE.bat`**.
3. Al termine troverai il gioco pronto in **`dist\BloxParty.exe`**.

## Oppure da terminale
```bash
npm install
npm run build:exe
```

## Come funziona il multiplayer nel `.exe`
- All'avvio il programma apre la versione online di BloxParty (`https://ais-pre-tde4d54hswvcjzui4wryl6-1025417044354.europe-west2.run.app/`).
- Se non c'è connessione o il server non risponde, carica automaticamente il file locale **`BloxParty.html`** incluso nel `.exe`.
- Anche `BloxParty.html` da solo ora prova prima a collegarsi al server multiplayer online (`wss://ais-pre-.../ws`) e passa alla modalità offline solo se sei senza rete.

## Note utili
- Per provare l'app desktop senza generare subito il `.exe`, usa `npm start`.
- Puoi puntare a un altro server impostando la variabile `BLOXPARTY_URL` (per Electron) oppure aprendo `BloxParty.html?server=wss://tuo-server/ws`.
- Per avere il server online aggiornato (100 bot, anticheat e CORS), ricordati di cliccare **Pubblica** sull'app.
- Se vuoi un'icona personalizzata per il file `.exe`, metti un file `icon.ico` (256x256) in questa cartella e aggiungi `"icon": "icon.ico"` dentro `"win"` in `package.json`.
