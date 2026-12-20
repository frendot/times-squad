# Times Squad v1.4 Audio Credits

Every sound effect and music loop in Times Squad is a **real recording of real instruments or acoustic foley** (zero synthesizers, zero Web Audio oscillators, zero AI/TTS voices).

## Per-World & Boss Music Loops (12 Loops, 24.0 s Seamless, -18 LUFS)

All 12 loops are trimmed to 24.0 s with a 1.0 s equal-power crossfade, 35 Hz high-pass filter, -18 LUFS loudness normalization, and dual-format stereo encoding (80 kbps AAC `.m4a` + 56 kbps Opus `.ogg`).

| Loop ID | World / Role | Source Title | Performer | Licence | Source URL |
|---|---|---|---|---|---|
| `mus_x2` | Spring Meadow (x2) | "Blacksmith" - Celtic Aire - United States Air Force Band | US Air Force Band, Celtic Aire | PD-USGov | https://commons.wikimedia.org/wiki/File:Blacksmith_-_Celtic_Aire_-_United_States_Air_Force_Band.mp3 |
| `mus_x10` | Tropical Island (x10) | "Uno Mas" - Airmen of Note - United States Air Force Band | US Air Force Band, Airmen of Note (with Ken Green) | PD-USGov | https://commons.wikimedia.org/wiki/File:Uno_Mas_-_Airmen_of_Note_-_United_States_Air_Force_Band.mp3 |
| `mus_x5` | Moon (x5) | "Kuri" - Shades of Blue - United States Air Force Band of Mid-America | US Air Force Band of Mid-America, Shades of Blue | PD-USGov | https://commons.wikimedia.org/wiki/File:Kuri_-_Shades_of_Blue_-_United_States_Air_Force_Band_of_Mid-America.mp3 |
| `mus_x3` | Cloud Land (x3) | "Tarantella" - Air Force Strings - United States Air Force Band | US Air Force Band, Air Force Strings | PD-USGov | https://commons.wikimedia.org/wiki/File:Tarantella_-_Air_Force_Strings_-_United_States_Air_Force_Band.mp3 |
| `mus_x4` | Red Canyon (x4) | US Navy Band Country Current full set (Spirit of the Suwannee Music Park, April 1996) | US Navy Band Country Current | CC0-1.0 | https://archive.org/details/us-navy-band-country-current-full-set-sosmp-april-1996-edit |
| `mus_x9` | Night City (x9) | "Small Note Boogaloo" - Airmen of Note - United States Air Force Band | US Air Force Band, Airmen of Note | PD-USGov | https://commons.wikimedia.org/wiki/File:Small_Note_Boogaloo_-_Airmen_of_Note_-_United_States_Air_Force_Band.mp3 |
| `mus_x6` | Saturn (x6) | "Convergence" - Airmen of Note - United States Air Force Band | US Air Force Band, Airmen of Note | PD-USGov | https://commons.wikimedia.org/wiki/File:Convergence_-_Airmen_of_Note_-_United_States_Air_Force_Band.mp3 |
| `mus_x8` | Snow Land (x8) | "Johnny Jump Up" - Celtic Aire - United States Air Force Band | US Air Force Band, Celtic Aire | PD-USGov | https://commons.wikimedia.org/wiki/File:Johnny_Jump_Up_-_Celtic_Aire_-_United_States_Air_Force_Band.mp3 |
| `mus_x7` | Robot Factory (x7) | "Skyscrapers" - Airmen of Note - United States Air Force Band | US Air Force Band, Airmen of Note | PD-USGov | https://commons.wikimedia.org/wiki/File:Skyscrapers_-_Airmen_of_Note_-_United_States_Air_Force_Band.mp3 |
| `mus_rb` | Rainbow Finale (rb) | "The Circus Bee" (Henry Fillmore) - United States Marine Corps Band | US Marine Corps Band (Timothy W. Foley, Director) | PD-USGov | https://commons.wikimedia.org/wiki/File:The_Circus_Bee.ogg |
| `mus_boss` | Showdown Boss Theme | "The Gladiator" (John Philip Sousa) - U.S. Marine Band | US Marine Band (Lt. Col. Michael J. Colburn, conducting) | PD-USGov | https://commons.wikimedia.org/wiki/File:The_Gladiator_-_U.S._Marine_Band.ogg |
| `mus_boss_od` | Boss Phase-2 Overdrive | "When Johnny Comes Marching Home" - Percussion - United States Air Force Band | Percussionists of the US Air Force, Marine, Army and Coast Guard Bands | PD-USGov | https://commons.wikimedia.org/wiki/File:When_Johnny_Comes_Marching_Home_-_Percussion_-_United_States_Air_Force_Band.opus |

## Sound Effects

All sound effects are CC0-1.0 real recordings documented in `src/audio/manifest.json`.

## Voice Pipeline (`src/audio/voices.json`)

All 54 voice clip IDs per language (EN + Swiss DE) are wired through `src/audio/voices.json`. When a consented real-human recording is not present, Times Squad falls back cleanly to a non-blocking on-screen text-pop callout.
