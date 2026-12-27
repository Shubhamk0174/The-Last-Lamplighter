# Sagar Deep Script — _The Last Lamplighter_ (`en-IN`)

> **Writing rules:** Warm, quiet, heartfelt plainspoken **Indian English (`en-IN`)**. Use natural spellings (`harbour`, `colour`, `honour`, `centre`, `traveller`, `fulfil`, `towards`, `grey`, `recognise`, `realise`) and gentle coastal Indian warmth (`kaka`, `didi`, `dada`, `beta`, `deepam`, `diya`, `jyoti`). **At most 2 short sentences per box.** Do not reveal the full truth about Hari Dada's vow before Chapter 4.
>
> **Jugnu** (the amber guide moth) **never speaks.** Every dialogue node listed below is wired cleanly into gameplay — **zero dead/unused nodes**.
>
> **Unified Ending:** There is **one single ending**, played sequentially — **first Hari Dada is freed from the curse and ascends peacefully to heaven, and only then does the sun slowly rise over Sagar Deep.**

---

## Chapter 1 · The Darkened Harbour _(Dock → Village Square)_

### `dlg_govind_dock_intro` (Govind Kaka · Dock, first visit · sets `met_govind`, `gate_B2_open`)

- **Box 1 — Govind Kaka:** "Namaste, Meera. My boat cannot cross the outer buoy — this mist has swallowed the sea for days."
- **Box 2 — Govind Kaka:** "The lighthouse has been dark since four nights. Walk up to the square, beta — Kavita Didi is waiting for you."
- **Choice A:** "What happened to the lighthouse keeper?" → `dlg_govind_dock_hari`
- **Choice B:** "I'll head straight up." → _end_

### `dlg_govind_dock_hari` (Govind Kaka · Dock)

- **Box 1 — Govind Kaka:** "Old Hari Dada kept that tower burning for years, even after his body left this world. His soul drew strength from the five great lamps."
- **Box 2 — Govind Kaka:** "Now every lamp has gone cold, and the harbour sits in endless night. Go see Kavita Didi beyond the gate."

### `dlg_govind_dock_reminder` (Govind Kaka · Dock · after `met_govind`, before `lit_L1`)

- **Box 1 — Govind Kaka:** "Follow little Jugnu ahead of you. That amber moth always flew Hari Dada's rounds."
- **Box 2 — Govind Kaka:** "Take the stone lane up to the square, Meera."

### `dlg_harbour_notice` (Optional Interact · Dead Buoy Lantern on Pier)

- **Box 1 — (Narration):** "Salt crust clings to the cold brass glass. The wick inside won't catch — a grey chill eats any ordinary spark."

### `dlg_govind_dock_after_L1` (Govind Kaka · Dock · after `lit_L1`, before `lit_L3`)

- **Box 1 — Govind Kaka:** "That warm amber reached right down to my oars, beta. For the first time in days, I can see the water's colour."
- **Box 2 — Govind Kaka:** "Keep going up the hill. A merchant vessel is still drifting out past the reef."

### `dlg_govind_dock_after_L3` (Govind Kaka · Dock · after `lit_L3`, before `sunrise_complete`)

- **Box 1 — Govind Kaka:** "Look up at the cliff — golden threads are streaming straight towards the tower now. The night is finally thinning."

### `dlg_govind_dock_after_sunrise` (Govind Kaka · Dock · after `sunrise_complete`)

- **Box 1 — Govind Kaka:** "Look at that morning sun, Meera! The ship has cleared the buoy and is gliding right into harbour."
- **Box 2 — Govind Kaka:** "Hari Dada can rest in peace now. Sagar Deep owes you its morning."

---

### `dlg_kavita_square_intro` (Kavita Didi · Village Square, first visit · sets `met_kavita`, `gate_B2_open`)

- **Box 1 — Kavita Didi:** "Meera! Thank goodness you arrived before the chill grew heavier."
- **Box 2 — Kavita Didi:** "The five lamps feed the soul inside our lighthouse. When the Shadow Tide snuffed them out, darkness locked our whole village inside."
- **Box 3 — Kavita Didi:** "Take Hari Dada's lamp pole beside the well, and gather a live hearth ember from my brick oven to wake Aangan Lamp."
- **Choice A:** "I'll light Aangan Lamp right away." → `dlg_kavita_task_hint`
- **Choice B:** "Is Hari Dada still up there?" → `dlg_kavita_hari_worry`

### `dlg_kavita_task_hint` (Kavita Didi · Village Square)

- **Box 1 — Kavita Didi:** "First fetch the pole by the well, then take a warm ember from the oven beside my bakery. One steady flame can wake the square."

### `dlg_kavita_hari_worry` (Kavita Didi · Village Square)

- **Box 1 — Kavita Didi:** "I pray so, beta. Without the lamps' energy, a trapped spirit grows weaker every night."
- **Box 2 — Kavita Didi:** "Bring the lamp pole and an oven ember to Aangan Lamp. Let's send him some warmth."

### `dlg_kavita_reminder_pole` (Kavita Didi · Village Square · after `met_kavita`, before `has_lamp_pole`)

- **Box 1 — Kavita Didi:** "Hari Dada's brass-caged pole is leaning against the stone well. Go pick it up, Meera."

### `dlg_kavita_reminder_ember` (Kavita Didi · Village Square · after `has_lamp_pole`, before `has_hearth_ember`)

- **Box 1 — Kavita Didi:** "A small ember is still glowing inside the brick oven beside my bakery. Carry it in the brass flask."

### `dlg_kavita_reminder_L1` (Kavita Didi · Village Square · after `has_lamp_pole` & `has_hearth_ember`, before `lit_L1`)

- **Box 1 — Kavita Didi:** "You have both flame and pole. Touch the spark to Aangan Lamp across the square."

### `dlg_kavita_after_L1` (Kavita Didi · Village Square · after `lit_L1`, before `lit_L2`)

- **Box 1 — Kavita Didi:** "The shutters are glowing again! I almost forgot how warm this courtyard looks by lamp-light."
- **Box 2 — Kavita Didi:** "The orchard gate just cleared to the west. Karan went looking near the silent windmill — check on him, beta."

### `dlg_kavita_after_L2` (Kavita Didi · Village Square · after `lit_L2`, before `lit_L4`)

- **Box 1 — Kavita Didi:** "A gentle breeze carries the smell of ripe apples all the way here. Now only the marsh and chapel lamps remain dark."

### `dlg_kavita_after_L4` (Kavita Didi · Village Square · after `lit_L4`, before `sunrise_complete`)

- **Box 1 — Kavita Didi:** "The eastern sky is blushing pale violet. Climb carefully up to the lighthouse, Meera — Usha Lamp is waiting."

### `dlg_kavita_after_sunrise` (Kavita Didi · Village Square · after `sunrise_complete`)

- **Box 1 — Kavita Didi:** "Sunlight on the bakery roof again! I'm baking warm cardamom buns for the whole harbour."
- **Box 2 — Kavita Didi:** "Somewhere above that golden sky, Hari Dada is smiling down at you."

---

### `dlg_pole_pickup` (Interact · Village Well · requires `met_kavita`, sets `has_lamp_pole`)

- **Box 1 — (Narration):** "The ash wood pole is polished smooth where steady hands held it for decades. A faint golden spark breathes inside its brass cage."

### `dlg_ember_pickup` (Interact · Bakery Brick Oven · requires `met_kavita`, sets `has_hearth_ember`)

- **Box 1 — (Narration):** "You scoop a live orange hearth ember into a tiny brass flask. Warmth spreads straight across your palms."

### `dlg_lamp_L1_need_items` (Interact · Aangan Lamp `L1` · missing pole or ember)

- **Box 1 — (Narration):** "Aangan Lamp sits cold and tall above the flagstones. You'll need Hari Dada's lamp pole and a live hearth ember from the bakery oven."

### `dlg_lamp_L1_lit` (Interact · Aangan Lamp `L1` · sets `lit_L1`, `seen_mem_1`)

- **Box 1 — (Narration):** "A clean bell note rings across the cobblestones as Aangan Lamp blazes gold. Cottage windows flicker awake, and a stream of amber light arcs up towards the lighthouse."

### `mem_01_watch` (Echo I · after `lit_L1` · sets `seen_mem_1`)

- _Visual cue:_ Warm amber wash. Two silhouettes beside a bell lamp under calm stars.
- **Line 1 — Hari Dada (Echo):** "Every ship trusts a steady wick, Meera. Keep the diya low in a harbour wind."
- **Line 2 — Hari Dada (Echo):** "Five lamps keep one heart beating. Never let the night sit alone."
- **Line 3 — (Fade text):** _Aangan Lamp burns warm — the first thread reaches the tower._

---

## Chapter 2 · The Silent Sails _(Orchard & Windmill)_

### `dlg_Karan_orchard_intro` (Karan · Orchard near shed, first visit · sets `met_Karan`)

- **Box 1 — Karan:** "Namaste! Thank goodness you opened the gate — the fog froze the windmill sails solid."
- **Box 2 — Karan:** "Without the wind, cold mist smothers Bagicha Lamp. The miller hid a spare crank handle by the crates, and there's a flask of gear oil on the shed shelf."
- **Choice A:** "I'll get the windmill turning." → `dlg_Karan_help_reply`
- **Choice B:** "Did you see where the mist came from?" → `dlg_Karan_mist_clue`

### `dlg_Karan_help_reply` (Karan · Orchard)

- **Box 1 — Karan:** "Look on the wooden apple crate just past the shed corner. Once you oil the teeth and mount the handle, those sails will sweep the mist right off."

### `dlg_Karan_mist_clue` (Karan · Orchard)

- **Box 1 — Karan:** "A cold grey wave crept in from the deep marsh three nights ago. It put out every lantern it touched like wet cloth."
- **Box 2 — Karan:** "Find the spare handle and gear oil by the shed first, then crank the mill."

### `dlg_Karan_reminder` (Karan · Orchard · after `met_Karan`, before `windmill_turned`)

- **Box 1 — Karan:** "The spare crank handle is on the apple crate outside the shed, and the oil flask sits beside it."

### `dlg_Karan_after_L2` (Karan · Orchard · after `lit_L2`, before `sunrise_complete`)

- **Box 1 — Karan:** "Look at the fireflies waking between the apple trees! Hurry carefully through the marsh next — I left a warning by the bridge."

### `dlg_Karan_after_sunrise` (Karan · Orchard · after `sunrise_complete`)

- **Box 1 — Karan:** "Morning light right through the apple leaves! I can't wait to race down to the dock and see the ship arrive."

---

### `dlg_crank_found` (Interact · Apple Crate near Shed · sets `has_crank_handle`)

- **Box 1 — (Narration):** "Wrapped neatly in rough twine sits a forged iron crank handle with a smooth turned-wood grip."

### `dlg_oil_found` (Interact · Shed Shelf · sets `has_oil_flask`)

- **Box 1 — (Narration):** "A small brass-collared flask of thick lamp oil glints in the shadows — just enough to loosen rusted gear teeth."

### `dlg_crank_missing` (Interact · Windmill Crank Frame · missing handle or oil)

- **Box 1 — (Narration):** "Rusted iron teeth grip an empty square shaft. You'll need both the spare crank handle and gear oil from near the orchard shed."

### `dlg_crank_hint` (Hint after 60 s in Orchard · no progress)

- **Box 1 — (Narration):** "Something metallic glints near the apple crate and shed shelf along the east lane."

### `dlg_windmill_turned` (Interact · Windmill Crank Frame · requires `has_crank_handle` & `has_oil_flask`, sets `windmill_turned`)

- **Box 1 — (Narration):** "You oil the iron gears and slide the crank handle onto the square shaft. With a low wooden groan, the sails wake and sweep the thick mist off Bagicha Lamp."

### `dlg_lamp_L2_need_windmill` (Interact · Bagicha Lamp `L2` · before `windmill_turned`)

- **Box 1 — (Narration):** "Cold mist clings thick across the glass. Wake the windmill on the rise to clear the air around it."

### `dlg_lamp_L2_lit` (Interact · Bagicha Lamp `L2` · sets `lit_L2`, `seen_mem_2`)

- **Box 1 — (Narration):** "Golden light spills through the apple boughs as fireflies rise from the grass. Far across the bay, a second stream of light joins the tower."

### `mem_02_bond` (Echo II · after `lit_L2` · sets `seen_mem_2`)

- _Visual cue:_ Pale gold wash. A tall keeper kneeling to cup a flame with a child.
- **Line 1 — Hari Dada (Echo):** "Don't strike the match into the wind, beta. Cup it softly, like a little sparrow."
- **Line 2 — Hari Dada (Echo):** "The villagers think I stayed by accident. Truth is, someone had to keep the lights breathing."
- **Line 3 — (Fade text):** _Bagicha Lamp shines — the orchard remembers its warmth._

---

## Chapter 3 · Whispers in the Reeds _(Sagar Taal Marsh)_

### `dlg_Karan_marsh_intro` (Interact · Bridge Warning Post / Karan Echo at Marsh Footbridge)

- **Box 1 — Karan:** "My boots sank twice trying to cross here. Jugnu only pauses above solid carved moth stones."
- **Box 2 — Karan:** "Hold your lamp pole close to watch the faint glow appear. Step off the wrong stone and the mist will push you back."

### `dlg_marsh_stone_wrong` (Feedback · First wrong stepping stone)

- **Box 1 — (Narration):** "The wet moss slips beneath your heel with a cold splash. Gentle mist pulls you safely back to the last dry post."

### `dlg_marsh_hint` (Hint after 60 s in Marsh · no progress)

- **Box 1 — (Narration):** "Walk slowly with your lamp pole and watch where Jugnu hovers. Only the carved moth stones hold weight."

### `dlg_marsh_log_page` (Interact · Torn Log Page on Marsh Hub Deck · sets `read_marsh_log_page`)

- **Box 1 — (Narration):** "A damp page from Hari Dada's logbook reads: _The Shadow Tide struck Aastha Chapel first, cutting the circuit that feeds my soul._"
- **Box 2 — (Narration):** "_If any young lamplighter reads this, align the brass mirrors to bring the sky-light home._"

### `dlg_lamp_L3_lit` (Interact · Taal Lamp `L3` · sets `lit_L3`, `seen_mem_3`)

- **Box 1 — (Narration):** "Warm gold ripples over the dark reeds and pushes the cold marsh haze apart. Above the ridge, the chapel gate and village shortcut rumble open."

### `mem_03_dark_night` (Echo III · after `lit_L3` · sets `seen_mem_3`)

- _Visual cue:_ Cool indigo-teal mist split by one trembling lantern glow.
- **Line 1 — Hari Dada (Echo):** "The Shadow Tide crawled off the deep sea before dawn, silent as spilled ink."
- **Line 2 — Hari Dada (Echo):** "Lamp by lamp, the warmth drained away. Inside the dark glass, my voice stopped reaching the shore."
- **Line 3 — (Fade text):** _Three streams now climb towards the tower._

---

## Chapter 4 · The Shattered Beam _(Chapel Ruins — Mystery Revealed)_

### `dlg_chapel_inscription` (Interact · Ancient Moth Stone at Trail Fork)

- **Box 1 — (Narration):** "Winged carvings circle one quiet line: _One spirit keeps the watch in darkness until another brings the morning flame._"

### `dlg_chapel_logbook` (Interact · Keeper's Final Logbook on Stone Altar · sets `read_chapel_logbook`)

- **Box 1 — (Narration):** "Leather-bound and worn smooth, the last entry reads: _My duty binds me inside the lantern room while the lamps remain dark._"
- **Box 2 — (Narration):** "_Relight all five, child of the coast — then my curse breaks, and I may finally go home._"

### `dlg_chapel_mirror_hint` (Hint after 60 s in Chapel · no progress)

- **Box 1 — (Narration):** "Turn each courtyard brass mirror a quarter step at a time. Guide the pale moonlight cleanly from the archway straight onto Aastha Lamp."

### `dlg_lamp_L4_need_mirrors` (Interact · Aastha Lamp `L4` · before `chapel_puzzle_solved`)

- **Box 1 — (Narration):** "The wick refuses to stir in the cold shadow. Rotate the three brass mirrors in the courtyard to focus the beam here."

### `dlg_lamp_L4_lit` (Interact · Aastha Lamp `L4` · sets `lit_L4`, `seen_mem_4`)

- **Box 1 — (Narration):** "Focused light flares bright across the stone arches and sparks Aastha Lamp. High on the cliff, the dark lighthouse glass pulses once like a waking heartbeat."

### `mem_04_vow` (Echo IV · after `lit_L4` · sets `seen_mem_4` · **Full Truth Reveal**)

- _Visual cue:_ Amber rays pouring through Gothic arches; Hari Dada's silhouette facing the dark sea.
- **Line 1 — Hari Dada (Echo):** "A storm would have wrecked every boat on the reef if I had left my post."
- **Line 2 — Hari Dada (Echo):** "So I bound my soul to the tower until the day a new lamplighter could carry the flame higher than me."
- **Line 3 — (Fade text):** _He was never lost. He was waiting for you to set him free._

---

## Chapter 5 · Dawn of Sagar Deep _(Lighthouse Hill — Ascension, Then Sunrise)_

### `dlg_L5_need_valve` (Interact · Usha Lamp `L5` · before `turned_L5_valve`)

- **Box 1 — (Narration):** "The great brass heart valve is sealed tight against the night chill. Turn the wheel first to let the oil flow."

### `dlg_L5_valve_turned` (Interact · `Spin_ValveWheel` on `L5` · sets `turned_L5_valve`)

- **Box 1 — (Narration):** "With a crisp brass chime, the valve spins open and golden oil fills the Fresnel glass basin. Usha Lamp is ready."

### `dlg_lamp_L5_lit` (Interact · Usha Lamp `L5` · requires `turned_L5_valve`, sets `lit_L5`)

- **Box 1 — (Narration):** "Golden fire erupts through the great crystal lens and sweeps across the dark sea. All five streams unite — and before the tower, a radiant figure steps forward."

### `dlg_hari_farewell` (Hari Dada · Lighthouse Summit · after `lit_L5` · sets `met_hari`)

- **Box 1 — Hari Dada:** "Namaste, little Meera. You climbed every step through the mist and brought the five lamps back to life."
- **Box 2 — Hari Dada:** "When the Shadow Tide cut off their warmth, I could neither light the sea nor leave this cold tower."
- **Box 3 — Hari Dada:** "Thank you, beta. You broke the curse holding my soul here — at last, I am free to go home to heaven."
- **Choice A:** "I'll keep the lamps burning for every ship." → `dlg_hari_blessing`
- **Choice B:** "Rest peacefully, Hari Dada — thank you for guarding us." → `dlg_hari_blessing`

### `dlg_hari_blessing` (Hari Dada · Triggers Sequential Ascension → Slow Sunrise)

- **Box 1 — Hari Dada:** "Bless you, last lamplighter of Sagar Deep. Keep the diya steady, and never fear the dark before morning."
- **Box 2 — (Narration):** "Hari Dada bows with a gentle smile. His spirit softens into warm golden motes rising quietly towards heaven." _(sets `soul_freed = true` → **triggers Beat 1: Soul Ascension**, followed sequentially by **Beat 2: Slow Sunrise & Ship Arrival**!)_

---

## Unified Ending Sequence _(One Ending — Sequential)_

1. **Beat 1 · Ascension to Heaven (`~5 s`):** Hari Dada dissolves completely into a rising column of glowing golden spirit motes ascending into the dark twilight sky above the lighthouse.
2. **Beat 2 · Slow Sunrise (`~10 s`):** Only **after** the motes fade peacefully into heaven does the eastern horizon begin to glow — indigo melts slowly into apricot rose and sunlit morning gold. The mist dissolves over the ocean, the lighthouse settles into a gentle daytime sweep, joyful bells ring across Sagar Deep, and the stranded **harbour ship** glides safely past the buoy toward the dock.
3. **Epilogue Card (translucent over the live sunlit 3D world):**
   - Badge: _Ending · The Dawn of Sagar Deep_
   - Body: _"Freed from the curse, Hari Dada's soul ascended gently to heaven — and morning returned to Sagar Deep."_
   - Epilogue: _"Across the bright water, the waiting ship glides safely home. Every lamp rests quiet in the golden sun."_
   - Buttons: **Explore Morning Island** · **Play Again**

---

## Dialogue ID Registry Summary (Zero Dead Nodes)

| Chapter                   | Node Count | Speakers                            | Key Flags Written                                                                                       |
| ------------------------- | ---------: | ----------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 1 · The Darkened Harbour  |         20 | Govind Kaka, Kavita Didi, Narration | `met_govind`, `gate_B2_open`, `met_kavita`, `has_lamp_pole`, `has_hearth_ember`, `lit_L1`, `seen_mem_1` |
| 2 · The Silent Sails      |         13 | Karan, Narration                    | `met_Karan`, `has_crank_handle`, `has_oil_flask`, `windmill_turned`, `lit_L2`, `seen_mem_2`             |
| 3 · Whispers in the Reeds |          5 | Karan, Narration                    | `read_marsh_log_page`, `lit_L3`, `seen_mem_3`                                                           |
| 4 · The Shattered Beam    |          5 | Narration                           | `read_chapel_logbook`, `chapel_puzzle_solved`, `lit_L4`, `seen_mem_4`                                   |
| 5 · Dawn of Sagar Deep    |          5 | Hari Dada, Narration                | `turned_L5_valve`, `lit_L5`, `met_hari`, `soul_freed`, `sunrise_complete`                               |
