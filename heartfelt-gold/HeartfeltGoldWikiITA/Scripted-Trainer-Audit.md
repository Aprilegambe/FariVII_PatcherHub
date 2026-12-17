# Verifica degli allenatori da script di Heartfelt Gold v1.0.15

Verificata la ROM di release v31 (9483b74b21d8771b0442cd2d3bb2cc176789c4902d42139b8763a796eb14f1a2). Tutti i 1.139 banchi di script, 578 membri evento e 627 header di mappa corrispondono all'esportazione DSPRE v28 Test usata per la build.

Trovati 201 riferimenti a lotte nel disassemblato di 51 banchi. Tutti i 134 ID di squadra letterali distinti sono presenti nella guida della storia o in quella delle rivincite. Percorsi alternativi delle scene e offset di script condivisi possono ripetere un riferimento a una squadra. Il banco 0953 usa variabili per i normali allenatori sulla mappa. La chiamata di Victoria nel banco comune 0003 non ha un header di mappa diretto, quindi si usa la sua normale collocazione nella Palestra di Fiordoropoli.

## Controlli sulla progressione

- **Vittorie in Palestra e nella Lega.** Gli script aggiornano il limite di livello dopo le vittorie in Palestra e in alcune vittorie della Lega. Le schede della guida mostrano questi valori. Diverse diramazioni di lotte bonus curano la squadra prima della sfida facoltativa.

- **Covo del Team Rocket.** Gli header 247–249 collegano interrato 1–3. Gli script d'allarme dell'interrato 1 chiamano le Reclute 223 e 224. Altre nove squadre sono legate a oggetti allenatore sui tre piani. Petrel si trova all'interrato 3. La lotta alla porta del generatore, interrato 2, chiama Ariana e la Recluta 499, ciascuna con tre Pokémon, con Lance 675 come alleato del giocatore. Il gruppo segue il percorso nel covo. L'ordine facoltativo degli allenatori può variare.
- **Teatro della Danza di Amarantopoli.** L'header 86 e il banco 0928 collegano entrambe le visite. Lo script 4 chiama la Recluta 601 alla prima visita. Tutte le diramazioni successive chiamano Zuki → Naoko → Miki → Sayo → Kuni. Il dialogo fa riferimento al superamento della prova dell'Antro del Drago e alla sconfitta del Team Rocket a Fiordoropoli. La guida colloca le cinque lotte dopo le otto Medaglie di Johto, prima dei Percorsi 26–27.
- **Occupazione di Fiordoropoli.** Gli allenatori della Torre Radio e del Tunnel di Fiordoropoli (interrato 2 / Magazzino) compaiono nell'irruzione dopo Pryce. Le squadre da script includono Petrel, le tre varianti dei Pokémon iniziali di Silver e Archer.
- **Seguito con Silver.** Nel banco 0007 di Monte Luna, `0x40FC` viene impostato a 1. L'attivazione della lotta in coppia all'Antro del Drago usa quello stato e la sua vittoria lo imposta a 2. Il banco 0819 dell'ingresso della Lega controlla quella progressione e i valori del giorno della settimana 1 o 3. Queste lotte successive sono raggruppate con la fase di Monte Luna, con i luoghi effettivi delle lotte indicati sulle schede.
- **Rivincite delle Palestre.** Il banco 0832 (header 398) chiama tutte le 16 squadre di rivincita delle Palestre alla Palestra Lotta di Zafferanopoli. Il CSV e l'HTML delle rivincite mostrano la Palestra Lotta e mantengono per riferimento la fase originale della Palestra di ogni squadra.

La verifica conferma gli operandi degli script e le associazioni con le mappe. Le diramazioni condizionali e gli eventi facoltativi sono stati letti dal sorgente; la verifica non ha giocato ogni attivazione.

## Inventario degli script sul campo

| Banco | Header di mappa e area | ID avversari | ID alleati |
| --- | --- | --- | --- |
| 0003 | Comune / nessun header di mappa diretto | 5 | — |
| 0007 | 107 Monte Luna (D02R0101) | 285, 286, 287 | — |
| 0015 | 457 Palestra 15 (D11R0106) | 259, 689, 690, 691, 692, 693, 694, 757 | — |
| 0018 | 156 Torre Germoglio (D15R0103) | 290 | — |
| 0023 | 7 Torre Bruciata (D18R0101) | 263, 267, 270 | — |
| 0029 | 112 Torre Radio (D23R0101) | 185 | — |
| 0032 | 188 Torre Radio (D23R0104) | 200 | — |
| 0033 | 189 Torre Radio (D23R0105) | 487 | — |
| 0034 | 190 Torre Radio (D23R0106) | 485 | — |
| 0060 | 177 Pozzo Slowpoke (D26R0102) | 486 | — |
| 0089 | 247 Covo del Team Rocket (D35R0102) | 223, 224 | — |
| 0090 | 248 Covo del Team Rocket (D35R0103) | 479, 499 | 675 |
| 0091 | 249 Covo del Team Rocket (D35R0104) | 488 | — |
| 0096 | 201 Fiordoropoli (D37R0104) | 271, 288, 289 | — |
| 0098 | 252 Monte Mortaio (D38R0104) | 158 | — |
| 0107 | 465 Grotta di Monte Argento (D41R0108) | 260 | — |
| 0110 | 179 Via Vittoria (D43R0103) | 264, 268, 272 | — |
| 0111 | 253 Antro del Drago (D44R0102) | 733, 734 | 735, 736, 737 |
| 0114 | 298 Cascate Tohjo (D45R0102) | 700 | — |
| 0158 | 309 S.S. Aqua (P01R0303) | 238 | — |
| 0215 | 28 Percorso 24 (R24) | 353 | — |
| 0216 | 29 Percorso 25 (R25) | 361 | — |
| 0237 | 38 Percorso 34 (R34) | 118, 120, 417 | — |
| 0743 | 496 Palestra 16 (T02GYM0101) | 261, 758 | — |
| 0752 | 473 Palestra 14 (T03GYM0101) | 253, 751 | — |
| 0760 | 427 Palestra 13 (T04GYM0101) | 254, 752 | — |
| 0778 | 365 Palestra 9 (T06GYM0101) | 255, 753 | — |
| 0786 | 395 Palestra 11 (T07GYM0101) | 256, 754 | — |
| 0809 | 480 Palestra 12 (T08GYM0101) | 83, 84, 136, 183, 257, 755 | — |
| 0819 | 300 Lega Pokémon (T10R0101) | 489, 490, 491 | — |
| 0820 | 301 Lega Pokémon (T10R0201) | 245, 702, 746, 759 | — |
| 0821 | 302 Lega Pokémon (T10R0301) | 247, 703, 747, 760 | — |
| 0822 | 303 Lega Pokémon (T10R0401) | 418, 704, 748, 761 | — |
| 0823 | 304 Lega Pokémon (T10R0501) | 246, 705, 749, 762 | — |
| 0824 | 305 Lega Pokémon (T10R0601) | 244, 701, 750, 763 | — |
| 0829 | 410 Palestra 10 (T11GYM0101) | 258, 756 | — |
| 0832 | 398 Zafferanopoli (T11R0101) | 712, 713, 714, 715, 716, 717, 718, 719, 720, 721, 722, 723, 724, 725, 726, 727 | — |
| 0850 | 67 Fiorpescopoli (T21) | 495, 496, 497 | — |
| 0859 | 135 Palestra 1 (T22GYM0101) | 20, 738 | — |
| 0866 | 74 Azalina (T23) | 1, 266, 269 | — |
| 0869 | 180 Palestra 2 (T23GYM0102) | 21, 739 | — |
| 0875 | 75 Cianwood (T24) | 498 | — |
| 0877 | 139 Palestra 5 (T24GYM0101) | 34, 742 | — |
| 0886 | 137 Palestra 3 (T25GYM0101) | 30, 740 | — |
| 0913 | 138 Palestra 6 (T26GYM0101) | 33, 743 | — |
| 0914 | 226 Olivinopoli (T26PC0101) | 728 | — |
| 0922 | 80 Palestra 4 (T27GYM0101) | 31, 741 | — |
| 0928 | 86 Amarantopoli (T27R0501) | 160, 161, 162, 163, 164, 601 | — |
| 0932 | 140 Palestra 7 (T28GYM0101) | 32, 744 | — |
| 0943 | 141 Palestra 8 (T30GYM0101) | 35, 745 | — |
| 0953 | Comune / nessun header di mappa diretto | variabile `0x8004`, variabile `0x8005` | — |
