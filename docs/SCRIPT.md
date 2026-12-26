# Hollowmere Script — *The Last Lamplighter*

> **Writing rules:** Warm, simple, plainspoken. **At most 2 short sentences per box.** Show, do not explain. **Do not reveal the truth before Chapter 4.**
>
> **Wick** (the amber guide moth) **never speaks.** Every choice and flag matches the Phase 3 Story State graph (`src/story/storyFlags.ts`).

---

## Chapter 1 · Dock & Village Square

### `dlg_bram_dock_intro` (Bram · Dock, first visit · sets `met_bram`)

- **Box 1 — Bram:** "The morning ferry won't run past the buoy. Tide's fine, it's the white stuff sitting low on the square."
- **Box 2 — Bram:** "It took the bell tower's name right out of my head yesterday. Walk up the lane when you're ready, Mira."
- **Choice A:** "Have you seen Grandfather?" → `dlg_bram_dock_elian`
- **Choice B:** "I'll check the square." → *end*

### `dlg_bram_dock_elian` (Bram · Dock)

- **Box 1 — Bram:** "Elian left his coat on the bollard three winters back. Still smells like lamp oil and salt."
- **Box 2 — Bram:** "Nila's been keeping the square gate clear for you. Go see her."

### `dlg_bram_dock_reminder` (Bram · Dock · after `met_bram`, before `lit_L1`)

- **Box 1 — Bram:** "Look for the warm moth ahead of you. It always knew Elian's rounds."
- **Box 2 — Bram:** "Up the pier road to the square, Mira."

### `dlg_bram_dock_after_L1` (Bram · Dock · after `lit_L1`)

- **Box 1 — Bram:** "That amber glow reached all the way to the hull. I just remembered the name of my own boat."
- **Box 2 — Bram:** "She's the *Little Wren*. Good work, kid."

### `dlg_bram_dock_after_L3` (Bram · Dock · after `lit_L3`)

- **Box 1 — Bram:** "Fog's thinner over the harbor stones tonight. I heard a church bell nobody rang in years."

### `dlg_bram_dock_after_L5` (Bram · Dock · after `lit_L5`)

- **Box 1 — Bram:** "Every lamp on the ridge is burning clean. Come winter or tide, Hollowmere remembers its way home."

---

### `dlg_nila_square_intro` (Nila · Village Square, first visit · sets `met_nila`, `gate_B2_open`)

- **Box 1 — Nila:** "Mira. Thank goodness you came up before the chill thickened."
- **Box 2 — Nila:** "Bread still rises in my oven, though I can't recall who taught me the starter."
- **Box 3 — Nila:** "Whatever the fog sits on, it gently steals. Your grandfather's old pole is resting by the well."
- **Choice A:** "I'll light the square lamp." → `dlg_nila_take_pole_hint`
- **Choice B:** "Does it hurt, forgetting?" → `dlg_nila_forget_feel`

### `dlg_nila_take_pole_hint` (Nila · Village Square)

- **Box 1 — Nila:** "Fetch the pole by the well, then bring it to the bell lamp. One spark might wake the square."

### `dlg_nila_forget_feel` (Nila · Village Square)

- **Box 1 — Nila:** "No. It's worse—it feels like an empty shelf where you know a cup should be."
- **Box 2 — Nila:** "Fetch the lamp pole by the well. Let's put one cup back."

### `dlg_nila_reminder_pole` (Nila · Village Square · after `met_nila`, before `has_lamp_pole`)

- **Box 1 — Nila:** "Elian's lamp pole is leaning against the stone well behind me. Go take it."

### `dlg_nila_reminder_L1` (Nila · Village Square · after `has_lamp_pole`, before `lit_L1`)

- **Box 1 — Nila:** "It suits your hands. Touch the flame to the big bell lamp across the square."

### `dlg_nila_after_L1` (Nila · Village Square · after `lit_L1`, before `lit_L2`)

- **Box 1 — Nila:** "Lemon peel and cardamom! That's what goes in my grandmother's dough."
- **Box 2 — Nila:** "The orchard gate just cleared to the west. The windmill's been silent too long."

### `dlg_nila_after_L2` (Nila · Village Square · after `lit_L2`, before `lit_L3`)

- **Box 1 — Nila:** "I smelled apples all the way from the oven steps. The marsh fog is next."

### `dlg_nila_after_L4` (Nila · Village Square · after `lit_L4`)

- **Box 1 — Nila:** "The cliff path glows faintly from here. Careful on the climb up to the lantern room."

### `dlg_pole_pickup` (Interact · Village Well · requires `met_nila`, sets `has_lamp_pole`)

- **Box 1 — (Narration):** "The ash handle is worn smooth where two hands used to rest. The small brass cage still holds a steady ember."

### `mem_01_voice` (Memory 1 · after `lit_L1` · sets `seen_mem_1`)

- *Visual cue:* Warm amber wash. Two small silhouettes beside a lantern post.
- **Line 1 — Elian (Memory):** "Keep the wick trimmed low in a harbor wind, Mira."
- **Line 2 — Elian (Memory):** "Too bright blinds your feet. Too dim lets the dark lean close."
- **Line 3 — (Fade text):** *You remember the weight of his coat on your shoulders.*

---

## Chapter 2 · Orchard & Windmill

### `dlg_crank_missing` (Interact · Windmill Crank Frame · before `has_crank_handle`)

- **Box 1 — (Narration):** "Iron teeth lock tight around an empty square shaft. A single handle is missing."

### `dlg_crank_found` (Interact · Orchard Shed Crates · sets `has_crank_handle`)

- **Box 1 — (Narration):** "Beneath a sack of dry apples, an oiled wooden crank handle lies wrapped in twine."

### `dlg_crank_hint` (Hint after 60 s in Orchard · no progress)

- **Box 1 — (Narration):** "Something metallic glints near the old orchard shed by the east lane."

### `dlg_windmill_turned` (Interact · Windmill Crank Frame · requires `has_crank_handle`, sets `windmill_turned`)

- **Box 1 — (Narration):** "The wooden teeth catch with a low groan. Slowly, canvas sails wake and sweep the thick mist uphill."

### `dlg_pip_orchard_intro` (Pip · Orchard near shed · first visit · sets `met_pip`)

- **Box 1 — Pip:** "Hi! I'm… wait. I brought apples for my mom, I think."
- **Box 2 — Pip:** "Every time the wind stops, another word slips out of my pocket."
- **Choice A:** "What's your name?" → `dlg_pip_name_lost`
- **Choice B:** "I'll get the mill turning." → `dlg_pip_encouraged`

### `dlg_pip_name_lost` (Pip · Orchard)

- **Box 1 — Pip:** "Starts with a sound like a pebble in water. Maybe a raindrop."
- **Box 2 — Pip:** "I wrote it on a crate by the shed, before the fog came down."

### `dlg_pip_encouraged` (Pip · Orchard)

- **Box 1 — Pip:** "Look by the shed door. The miller hid a spare handle under the apples."

### `dlg_pip_after_L2` (Pip · Orchard · after `lit_L2`)

- **Box 1 — Pip:** "Pip! My name is Pip! My sister draws a little bird beside it."
- **Box 2 — Pip:** "I'm going to keep saying it all the way back to the bakery."

### `mem_02_trade` (Memory 2 · after `lit_L2` · sets `seen_mem_2`)

- *Visual cue:* Pale gold wash. A tall figure kneeling beside a shorter one, lighting a wick together.
- **Line 1 — Elian (Memory):** "Don't strike the match toward the gusts. Cup it like a sparrow."
- **Line 2 — Elian (Memory):** "Good. Now the orchard won't forget its own spring."
- **Line 3 — (Fade text):** *You remember laughing when the wind blew your hood over your eyes.*

---

## Chapter 3 · Hollowmere Marsh

### `dlg_pip_marsh_intro` (Pip · Marsh entrance bank · before `lit_L3` · conditional optional echo)

- **Box 1 — Pip:** "My boots sank twice trying to cross. That little moth only stops on flat grey stones."
- **Box 2 — Pip:** "If you step where it doesn't rest, you'll slide right back here."

### `dlg_marsh_stone_wrong` (Feedback · Wrong stepping stone)

- **Box 1 — (Narration):** "The moss gives way beneath your heel. Cold mist pulls you back to the last safe post."

### `dlg_marsh_hint` (Hint after 60 s in Marsh · no progress)

- **Box 1 — (Narration):** "Watch where the amber moth pauses. Only the carved moth stones hold weight."

### `mem_03_first_fog` (Memory 3 · after `lit_L3` · sets `seen_mem_3`)

- *Visual cue:* Cool blue-grey mist split by a single rising lantern glow.
- **Line 1 — Elian (Memory):** "It crawled off the deep water before dawn, Mira. Quiet as spilled milk."
- **Line 2 — Elian (Memory):** "By sunrise, Bram forgot his oar knot. I couldn't let it reach your room."
- **Line 3 — (Fade text):** *You remember him latching the shutters tighter than usual.*

---

## Chapter 4 · Chapel Ruins *(The Truth)*

### `dlg_chapel_mirror_hint` (Hint after 60 s in Chapel · no progress)

- **Box 1 — (Narration):** "Each mirror turns a quarter step at a time. Catch the beam from the doorway and carry it to the lamp."

### `dlg_chapel_inscription` (Interact · Ancient Moth Stone at Chapel trail fork)

- **Box 1 — (Narration):** "Carved wings circle a single line: *One stays in the drift so the harbor keeps its morning.*"

### `mem_04_promise` (Memory 4 · after `lit_L4` · sets `seen_mem_4` · **FIRST REVEAL**)

- *Visual cue:* Amber light pouring across stone arches. Elian's silhouette standing alone facing the white sea.
- **Line 1 — Elian (Memory):** "The lighthouse can't hold the tide empty. Someone has to stand inside the glass."
- **Line 2 — Elian (Memory):** "You're still small, Mira. Let me hold the fog back until you're tall enough to climb."
- **Line 3 — (Fade text):** *He didn't vanish. He stayed.*

---

## Chapter 5 · Lighthouse Hill & Endings

### `dlg_elian_lighthouse_intro` (Elian · Lighthouse summit after `lit_L5` · sets `met_elian`)

- **Box 1 — Elian:** "Mira. You grew past my coat sleeve."
- **Box 2 — Elian:** "The lantern stayed lit all these years. I was only waiting to hear footsteps on the steps."
- **Choice A:** "I knew you didn't leave me." → `dlg_elian_truth_reply`
- **Choice B:** "Why didn't you call for help?" → `dlg_elian_truth_why`

### `dlg_elian_truth_reply` (Elian · Lighthouse summit)

- **Box 1 — Elian:** "You held the pole right the way I showed you. Even in the marsh wind."
- **Box 2 — Elian:** "The island remembers itself now. I'm tired, little moth."

### `dlg_elian_truth_why` (Elian · Lighthouse summit)

- **Box 1 — Elian:** "Because someone had to keep your morning clear. And you needed time to learn the flame."
- **Box 2 — Elian:** "The fog is quiet now. What would you like us to do?"

### `dlg_elian_final_choice` (Elian · Lighthouse summit · triggers Ending A or Ending B)

- **Box 1 — Elian:** "You can call me back across the threshold, down to the harbor lights. Or let the tide take me home to rest."
- **Box 2 — Elian:** "Either way, Hollowmere is yours to tend."
- **Choice A:** "Come home with me." → `ending_bring_home` (sets `ending_chosen = 'home'`)
- **Choice B:** "You can rest now." → `ending_let_rest` (sets `ending_chosen = 'rest'`)

---

### Ending A · `ending_bring_home` *(Warm Lantern Return)*

- **Box 1 — Elian:** "Alright, Mira. Lead the way down the hill."
- **Box 2 — (Narration):** "His outline flickers pale and thin beside your coat. Yet his hand sits warm on the brass pole."
- **Box 3 — (Fade text):** *In the square, Nila lays an extra mug on the sill. Neither of you says whose it is, though everyone remembers.*
- **Title Card:** *Ending · The Light Kept Home*

### Ending B · `ending_let_rest` *(Quiet Sea Horizon)*

- **Box 1 — Elian:** "Thank you for walking all the way up. Keep the wick low in a harbor wind."
- **Box 2 — (Narration):** "He turns into slow golden dust that climbs the beam and settles across the calm bay."
- **Box 3 — (Fade text):** *The fog drifts far out past the buoy. On the pier, Wick curls quietly on the warm brass cage.*
- **Title Card:** *Ending · The Quiet Morning*

---

## Dialogue ID Registry Summary

| Chapter | Node Count | Speakers | Key Flags Written |
| --- | ---: | --- | --- |
| 1 · Dock & Square | 15 | Bram, Nila, Narration, Elian (Memory) | `met_bram`, `met_nila`, `gate_B2_open`, `has_lamp_pole`, `lit_L1`, `seen_mem_1` |
| 2 · Orchard & Windmill | 9 | Pip, Narration, Elian (Memory) | `met_pip`, `has_crank_handle`, `windmill_turned`, `lit_L2`, `seen_mem_2` |
| 3 · Hollowmere Marsh | 4 | Pip, Narration, Elian (Memory) | `lit_L3`, `seen_mem_3` |
| 4 · Chapel Ruins | 3 | Narration, Elian (Memory) | `lit_L4`, `seen_mem_4` |
| 5 · Lighthouse & Endings | 6 | Elian, Narration | `met_elian`, `lit_L5`, `ending_chosen` |
