# AI Trading System — Research Desk (PAPER)

## Mandato
- Capitale unico virtuale; importo inserito dall'utente. Nessun deposito, chiave privata, ordine reale o cambio a live.
- SOL/USD spot long-only, leva 1x. BTC/USD ed ETH/USD sono esclusivamente dataset di confronto.
- Max posizione 5% del patrimonio; stop netto simulato -8%, target +16%, rischio nominale iniziale <=1% del patrimonio (gap e prezzi mancanti possono peggiorare l'esito).
- Blocco nuove entrate a -3% dal primo valore verificabile del giorno UTC. Kill switch permanente a -10% dal massimo o capitale iniziale (più prudente del -15% nell'immagine). Le uscite sono simulate su prezzi osservati, non stop depositati su un exchange.
- Una posizione e massimo una nuova entrata al giorno. Niente leva, short, martingala, mediazioni al ribasso o aumenti automatici.

## Pipeline implementata
1. Download candele giornaliere pubbliche Coinbase Exchange: 1461 giorni completi per SOL, BTC, ETH; pagine da 250 giorni, UTC, controllo prezzi, volume, duplicati e lacune. Fonte e orario nel checkpoint. Non vengono ricostruite candele mancanti.
2. Ricerca wallet GeckoTerminal in sola lettura. I wallet non generano più ingressi privi dei sette gate.
3. Prima ipotesi: breakout 20/30/40 giorni, regime trend con media a 50 giorni crescente. Le tre varianti sono predefinite, non ottimizzate sul futuro.
4. Walk-forward 365 giorni di selezione e successivi 90 di test; segnale da candela chiusa, ingresso storico all'apertura successiva; stop/target e uscita temporale. Se stop e target sono entrambi nel range della stessa candela, si assume stop prima. Fill reali non dimostrati.
5. Sette gate: ragione, stress a costi doppi (0,5% fee + 1% slippage per lato come ipotesi prudente), walk-forward, robustezza varianti/regimi/asset, Monte Carlo e Sharpe deflazionato approssimato, benchmark buy & hold e ingressi casuali con stesse uscite, 50 chiusure OOS per strategia swing. L'approssimazione statistica assume indipendenza e 50 tentativi: non è una validazione accademica indipendente.
6. Nessun ingresso senza 7/7 gate, score >=8/10, segnale attuale, prezzi concordanti Coinbase/Kraken e calendario macro valido. Il punteggio è condizionato ai controlli live; nessun setup può essere forzato. Ingresso entro i primi 15 minuti UTC dopo chiusura candela.
7. Se un gate fallisce, registrazione nel graveyard; niente riesame entro 30 giorni salvo cambio regime. Dopo 20 chiusure paper, confronto con percentile 5 delle medie R bootstrap; sospensione se inferiore.
8. Report e registro CSV scaricabili dalla dashboard. Nessun ordine reale.

## Fonti e calendario
- https://api.exchange.coinbase.com/products/SOL-USD/candles
- https://api.exchange.coinbase.com/products/SOL-USD/ticker
- https://api.kraken.com/0/public/Ticker?pair=SOLUSD
- https://api.geckoterminal.com/api/v2/networks/solana/pools
- CPI: https://www.bls.gov/schedule/2027/01_sched_list.htm
- FOMC: https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm
Calendario statico verificato per il periodo 15 dicembre 2026–31 gennaio 2027: blocco CPI da -30 a +45 minuti, blocco giorno UTC FOMC (prudenziale). Oltre questa finestra nuove entrate bloccate finché il calendario non viene aggiornato. Nessun calendario dinamico o feed macro completo.

## Limiti e prossimi passi
- Prima famiglia di strategie; funding, open interest, liquidazioni, mean reversion e rotazione non ancora implementati. Nessun universo storico completo di token delistati. Le prove sono circoscritte a tre coppie spot; non dimostrano un edge generale.
- Il backtest giornaliero non riproduce latenza, microstruttura, esecuzione del book, eventi macro storici o tutti i controlli live; lo slippage è stimato. Rendimenti passati e test tecnici non garantiscono profitti. Nessuna autorizzazione al live.
- Render gratuito può dormire, perdere il filesystem e interrompere sessioni; massimo 24 ore, ripresa manuale se checkpoint disponibile. Nessun lavoro notturno garantito, Telegram, schedulazione di briefing o storico permanente. Report su richiesta, orari UTC.
- Nessun nuovo servizio a pagamento. Le eventuali integrazioni di exchange, VPS, nuove strategie o ampliamento dell'universo richiedono revisione separata.
