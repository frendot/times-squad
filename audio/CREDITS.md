# Times Squad v1.6 Audio Credits

Every sound effect and music loop in Times Squad is a **100% real recording of real acoustic instruments or foley** — **zero synthesizers, zero Web Audio oscillators, zero MIDI, zero AI/TTS voices, zero vocals/singing, and zero military marching brass**.

## Per-World & Boss Instrumental Music Loops (12 Loops, ~23.0 s Seamless, -20 LUFS)

All 12 loops are 100% wordless, light acoustic/chamber instrumental real recordings trimmed with a 1.0 s equal-power crossfade, 35 Hz high-pass filter, -20 LUFS loudness normalization, and dual-format stereo encoding (80 kbps AAC `.m4a` + 56 kbps Opus `.ogg`).

| Loop ID | World / Role | Work | Performer / Instrumentation | Licence | Source URL |
|---|---|---|---|---|---|
| `mus_x2` | Spring Meadow (x2) | Haydn — String Quartet in D major, Op. 64 No. 5 'The Lark', I. Allegro Moderato | Musopen String Quartet (acoustic strings) | PDM-owner | https://commons.wikimedia.org/wiki/File%3AHaydn_StringQuartetInDMajorOp.64_JosephHaydn-StringQuartetInDOp.645H363Lark-01-AllegroModerato.ogg |
| `mus_x10` | Tropical Island (x10) | Grieg — Peer Gynt Suite No. 1, Op. 46, III. Anitra's Dance | Musopen Symphony Orchestra (pizzicato strings & triangle) | CC0 | https://commons.wikimedia.org/wiki/File%3AGrieg%2C_Peer_Gynt_Suite_No._1%2C_Op._46_-_III._Anitra's_Dance.ogg |
| `mus_x5` | Moon (x5) | Mozart — Serenade No. 13 in G major, K. 525, II. Romanze | Musopen (acoustic strings) | Public domain | https://commons.wikimedia.org/wiki/File%3AMozart_-_Serenade_No._13_for_strings_in_G_major%2C_K._525_-_Romanze.ogg |
| `mus_x3` | Cloud Land (x3) | Mendelssohn — A Midsummer Night's Dream, Op. 61, Scherzo | European Archive (light woodwinds & strings) | Public domain | https://commons.wikimedia.org/wiki/File%3AA_Midsummer_Night's_Dream_Op._61_Scherzo_(Mendelssohn)_European_Archive.ogg |
| `mus_x4` | Red Canyon (x4) | J. S. Bach — Partita No. 3 in E major, BWV 1006, I. Preludio | Gordon Rowland (solo acoustic classical guitar) | Public domain | https://commons.wikimedia.org/wiki/File%3AJohann_Sebastian_Bach_-_partita_no._3_in_e_major%2C_bwv_1006_-_1._preludio.ogg |
| `mus_x9` | Night City (x9) | Chopin — Grande valse brillante in E-flat major, Op. 18 | Musopen (solo acoustic piano) | CC0 | https://commons.wikimedia.org/wiki/File%3AChopin_-_Grande_valse_brillante_in_E_flat_major%2C_Op._18.ogg |
| `mus_x6` | Saturn (x6) | Handel — Suite No. 5 in E major, HWV 430 'The Harmonious Blacksmith' | Musopen (solo acoustic harpsichord) | CC0 | https://commons.wikimedia.org/wiki/File%3AHandel_-_Suites_for_Harpsichord_-_No.5_in_E_major_-_The_Harmonious_Blacksmith.ogg |
| `mus_x8` | Snow Land (x8) | Albinoni — Concerto for Oboe and Strings No. 2, Op. 9, III. Allegro | Musopen (acoustic oboe & strings) | CC0 | https://commons.wikimedia.org/wiki/File%3AAlbinoni%2C_Concerto_for_Oboe_and_Strings_No._2_in_D_minor%2C_Op._9%2C_III._Allegro.ogg |
| `mus_x7` | Robot Factory (x7) | J. S. Bach — Italian Concerto in F major, BWV 971, III. Presto | Musopen (solo acoustic keyboard) | CC0 | https://commons.wikimedia.org/wiki/File%3AJ._S._Bach_-_Italian_Concerto%2C_BWV._971_-_3._Presto.ogg |
| `mus_rb` | Rainbow Finale (rb) | Haydn — String Quartet in D major, Op. 64 No. 5 'The Lark', IV. Finale Vivace | Musopen String Quartet (acoustic strings) | PDM-owner | https://commons.wikimedia.org/wiki/File%3AHaydn_StringQuartetInDMajorOp.64_JosephHaydn-StringQuartetInDOp.645H363Lark-04-FinaleVivace.ogg |
| `mus_boss` | Boss Showdown | Borodin — String Quartet No. 2 in D major, II. Scherzo: Allegro | Musopen String Quartet (acoustic strings) | Public domain | https://commons.wikimedia.org/wiki/File%3ABorodin_-_String_Quartet_No._2_in_D_major_-_II._Scherzo._Allegro_(Musopen_String_Quartet).flac |
| `mus_boss_od` | Boss Phase-2 Overdrive | Borodin — String Quartet No. 1 in A major, III. Scherzo: Prestissimo | Musopen String Quartet (acoustic strings) | Public domain | https://commons.wikimedia.org/wiki/File%3ABorodin_-_String_Quartet_No._1_in_A_major_-_III._Scherzo._Prestissimo_(Musopen_String_Quartet).flac |

## Sound Effects

All sound effects are CC0-1.0 real recordings documented in `src/audio/manifest.json`.

## Voice Pipeline (`src/audio/voices.json`)

All 54 voice clip IDs per language (EN + Swiss DE) are wired through `src/audio/voices.json`. When a consented real-human recording is not present, Times Squad falls back cleanly to a non-blocking on-screen text-pop callout.

