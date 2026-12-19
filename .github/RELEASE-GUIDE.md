# FariVII PatcherHub — Update Manager

Gestisci gli aggiornamenti di Boundless Black 2, Heartfelt Gold e Platinum Reforged
da GitHub, anche dal telefono. Non occorre caricare o modificare file nel branch
`main` prima dell'uscita.

## 1. Prepara la release (privata)

1. Apri [New release](https://github.com/Mancussso/FariVII_PatcherHub/releases/new)
   usando Chrome o Safari. Se necessario, attiva **Sito desktop**.
2. In **Choose a tag** crea un nuovo tag univoco, ad esempio
   `boundless-1.1.0-v16`. Lascia **Target: main**.
3. Scrivi titolo e changelog; allega solo i file che desideri rendere pubblici
   con quella release. Sono supportati **.bps** e **.xdelta**, ciascuno sotto 100 MiB.
   I nomi possono essere scelti liberamente, usando lettere/numeri/punti/trattini/underscore.
4. Premi **Save draft**, non Publish release. Copia il tag e i nomi esatti degli allegati.

## 2. Testa e programma

Apri [Actions → FariVII - Update Manager](https://github.com/Mancussso/FariVII_PatcherHub/actions/workflows/release-manager.yml).
Premi **Run workflow** e lascia il branch `main`.

| Campo | Esempio |
| --- | --- |
| operation | test |
| release_tag | boundless-1.1.0-v16 |
| game | boundless-black-2 |
| version | 1.1.0 v16 |
| publish_at | (vuoto per test) |
| english_asset | (vuoto = inglese invariato) |
| italian_asset | BB2_1.1.0_ITA_v16.bps |
| definitive_asset | BB2_1.1.0_DEFINITIVE_v16.bps |

Premi Run workflow. Apri il run e verifica che sia verde. Il test scarica e
verifica le patch, simula tutti gli aggiornamenti nel runner e non pubblica nulla.
Per testare una bozza senza tag (solo test) puoi anche indicare `id:<ID della release>`.
In una repository pubblica nomi dei run e log di Actions possono essere visibili;
non inserire dati riservati nei campi. I file allegati alla bozza rimangono privati
fino alla pubblicazione.

Per programmare, ripeti gli stessi campi ma scegli **programma** e indica
`publish_at` nel formato `AAAA-MM-GG HH:MM`, ad esempio
`2026-12-19 22:00` (data futura, ora italiana). Anche se il telefono è spento,
GitHub controlla le release in scadenza ogni cinque minuti.

- **pubblica-ora**: esegue l'aggiornamento subito, senza data.
- **annulla**: indica il tag della bozza; gli altri campi non sono necessari.
  La bozza resta privata. Non annullare una pubblicazione già trasferita su main.
- Per riprogrammare, ripeti **programma** con il nuovo orario.
- Non premere manualmente Publish release: saltare il manager non aggiorna la Hub.
- Un solo aggiornamento programmato per gioco; annullalo prima di programmarne un altro.
- Tutti gli allegati della bozza diventano pubblici quando la release è pubblicata.
  Solo i file indicati nei campi vengono importati nel patcher.

## 3. Cosa avviene all'uscita

Il manager ricontrolla gli allegati (dimensione, SHA-256 se presente, formato e
checksum BPS), sostituisce le patch selezionate, aggiorna riferimenti,
dimensioni del download, nomi, versioni e istruzioni iOS. I file non selezionati
restano invariati. Il percorso contiene un prefisso hash per evitare conflitti
con file in cache; su iOS il download conserva il nome dell'allegato originale.
I CRC32 delle ROM originali non cambiano. L'ora di aggiornamento del patcher
continua ad essere calcolata dall'ultimo commit nella cartella PATCH.

Dopo il commit su main, il manager richiede un build di GitHub Pages tramite API,
attende che si completi e pubblica la release. Se il deploy fallisce dopo il commit,
la bozza rimane programmata e il manager tenta nuovamente senza duplicare il commit.
Il deploy non è garantito al minuto esatto: possono verificarsi ritardi dei runner
e di GitHub Pages. I controlli sugli allegati non garantiscono la compatibilità
tra patch: testa prima le nuove patch sulla ROM corretta.

## Configurazione e manutenzione

GitHub Pages deve usare **Settings → Pages → Deploy from a branch → main / (root)**.
Quando il codice del manager viene aggiornato su main, parte una verifica non
distruttiva della configurazione e dell’accesso API.
Il workflow richiede `contents: write` e `pages: write` sul token integrato di
GitHub Actions; non occorrono token personali. Se Actions è disabilitato,
riabilitalo nelle impostazioni della repository. Nel caso di errori controlla
i log del run; il primo test non invia richieste di deploy.

Dopo l'adozione del manager, non rinominare o sostituire le patch direttamente
nel branch main: la configurazione in `.github/release-state.json` deve essere
mantenuta coerente con i percorsi effettivi. Le release non programmate non
vengono pubblicate. In una repository pubblica le schedulazioni possono essere
disattivate da GitHub dopo 60 giorni di inattività.
