# Verifica degli strumenti, Release v22

Verifica in sola lettura dell'estrazione DSPRE denominata Release-v2. Non stabilisce che ogni strumento sia raggiungibile durante il gioco normale.

- 578 file evento, 627 header di mappa, 1139 banchi di script espansi letti.
- 244 righe di oggetti strumento visibili e 174 righe di strumenti nascosti negli header di mappa.
- 59 sezioni di script con una routine di consegna strumento o un comando diretto di strumento.
- 5 sezioni di interazione sono collegate a oggetti a terra posizionati; le altre non hanno un collegamento di posizionamento verificato.
- 2 righe di oggetti strumento posizionati non hanno un'identità dello strumento confermata.

Le Poké Ball strumento visibili con numeri di script 7000–7999 codificano l'ID dello strumento. Le raccolte nascoste usano la tabella degli strumenti nascosti installata in `files/a/0/2/8`, membro 18. Gli script locali sono stati controllati per variabili di strumento e per `CommonScript 2001`. I file evento riutilizzati possono produrre più righe di header di mappa.

## Oggetti posizionati non risolti

- Evento 0017, header 20, banco di script 0199, voce 7: nessuna consegna diretta di strumento trovata in quella voce.
- Evento 0036, header 39, banco di script 0240, voce 6: nessuna consegna diretta di strumento trovata in quella voce.

## Aree di provenienza degli incontri statici

Le aree di provenienza derivano dai passaggi (warp) di evento diretti in ingresso verso l'header di mappa dell'incontro. Un passaggio mancante è indicato esplicitamente; teletrasporti da script e condizioni di sblocco non sono stati dedotti.

## File prodotti

- `Release-v22-Ground-Pickups.csv`: raccolte visibili e nascoste legate alla mappa.
- `Release-v22-Script-Item-Interactions.csv`: sezioni di script di consegna strumenti, con stato del collegamento.
- `Static-Encounters.csv`: include area di provenienza e prove del collegamento.
- `Item-Locations.csv`: guida storica conservata separatamente.
