// The stations printed on the dial: name, line, stream, the id in radio-browser.info, which knows the new address if a stream moves, then the kind of music and the country.
export const STATIONS = [
  ["Hindi Gold", "Old film songs", "https://azuracast.vibesounds.in:8010/radio.mp3", "7dd71b85-139b-4362-81b1-4206133a517c", "old", "India"],
  ["Bollywood 90s", "Cassette years", "https://www.desizoneradio.com/relay3", "8d500dcb-6352-4009-aae2-5a095021ff2a", "hindi", "India"],
  ["Bollywood 2000s", "School bus songs", "https://drive.uber.radio/uber/bollywood2000s/icecast.audio", "33ec3f1d-b86a-45ab-a8c6-c6940ac77753", "hindi", "India"],
  ["Bollywood 2010s", "Hostel nights", "https://drive.uber.radio/uber/bollywood2010s/icecast.audio", "0db90d9a-4ecc-450c-b8fa-695405b24587", "hindi", "India"],
  ["Mirchi Top 20", "What is new", "https://drive.uber.radio/uber/bollywoodnow/icecast.audio", "0e2c2465-333c-4c40-b90e-286993b2aae4", "hindi", "India"],
  ["Bombay Beats", "Hindi and pop", "https://strmreg.1.fm/bombaybeats_mobile_mp3", "4433ce8a-e642-4e2a-91ba-0cd9f4666949", "hindi", "India"],
  ["Bol Punjabi", "For the highway", "https://bolpunjabi-ekamsoftware.radioca.st/stream", "f482a97f-8bfb-469f-8b99-e7e5b20af40f", "punjabi", "India"],
  ["Lyca Ghazals", "Slow and late", "https://listen-lycaradio.sharp-stream.com/lyca_gold_2.mp3", "d3e32971-5f94-4b86-b977-97d513ebcd23", "ghazal", "United Kingdom"],
  ["Sufi Soul", "After midnight", "https://radio.sufisoulradio.com/listen/sufi_soul_radio_main/radio.mp3", "693bcc6c-1f85-4379-ae67-c495c3930f95", "ghazal", "India"],
  ["Radio Nepal", "From Kathmandu", "https://stream1.radionepal.gov.np/live/", "d9b11ab6-74f0-4be0-a104-2e68c1ee3c4f", "world", "Nepal"],
  ["Lofi Beats", "For work", "https://lofi-beats.stream.laut.fm/lofi-beats", "93bc647b-4641-48ff-962e-6e43783f2679", "lofi", "Germany"],
  ["Chillhop", "No words", "https://streams.ilovemusic.de/iloveradio17.mp3", "c1484aa5-b758-47a1-b098-69db58d6fb78", "lofi", "Germany"],
  ["Plaza", "Empty mall, 1986", "https://radio.plaza.one/mp3", "e35e3676-58e2-48ba-94bf-e32cc024b7cb", "electronic", "Japan"],
  ["Swiss Jazz", "Never talks", "https://stream.srg-ssr.ch/srgssr/rsj/aac/192", "766a0b33-3936-458b-ab92-db8500dccaf9", "jazz", "Switzerland"],
  ["Classic Vinyl", "With the crackle", "https://icecast.walmradio.com:8443/classic", "d1a54d2e-623e-4970-ab11-35f7b56c5ec3", "jazz", "United States"],
  ["FIP Paris", "Anything at all", "https://icecast.radiofrance.fr/fip-hifi.aac", "a349e1e9-2844-443a-973b-09a02fa12c8e", "world", "France"],
].map(([title, by, url, id, mood, place]) => ({ kind: "station", title, by, url, id, mood, place }));
