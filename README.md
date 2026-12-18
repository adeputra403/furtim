# FURTIM

[![make.fun · best-stealth-game-20261216-1200](https://make.fun/badge/best-stealth-game-20261216-1200.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![rank](https://make.fun/badge/best-stealth-game-20261216-1200/adeputra403/furtim/rank.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![reward](https://make.fun/badge/best-stealth-game-20261216-1200/adeputra403/furtim/reward.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)

96 contracts = 8 districts × 12 seeds, all BFS-verified solvable. Each district is a different walled floor plan (three portrait rooms, a domed atrium ring, zigzag archive corridors…); patrol routes cross the doorways and every patrol leg is BFS-validated. Screenshots 1–3 are three different districts.

A museum-after-dark stealth game for the browser. You are a thief working
the museum after closing: slip past guards whose vision cones are clipped
by vitrines, statues and pillars, lift the exhibits, and reach the exit
unseen.

- 96 contracts across 8 museum districts (Hall of Portraits, Sculpture Court,
  Relic Vault, Botanical Wing, Astronomy Dome, Jewel Gallery, Archive Stacks,
  Grand Rotunda), every contract BFS-validated solvable.
- Every district is split into walled rooms joined by lit doorways; walls
  clip vision cones, so each room is its own stealth problem and the doors
  are where routes cross. Guards patrol learnable routes through those
  doors (dotted BFS paths, next-position ghosts with
  countdowns, "clear" window arcs). Detection meters fill inside a cone and
  drain behind cover, so a near miss can still be recovered — but it raises
  the alarm tier.
- Wall-mounted CCTV cameras sweep the halls on fixed arcs, their blue cones
  clipped by the same walls and doorways as the guards'. A lens meter fills
  while you stand in its sweep — break the cone and it drains, let it fill
  and the camera raises the same lockdown a guard would. One cam-loop tool
  per contract freezes every lens for five seconds (F); the HUD tracks each
  camera's meter beside the guards'.
- A full spot triggers LOCKDOWN: the exit seals for 12 seconds and a
  reinforcement guard hunts your last known position.
- Tools: thrown stones that pull guards off route, smoke that breaks line of
  sight, and the cam loop above. Footsteps ring out from your feet — running loud and far, sneaking
  small and faint — and a guard who hears one turns toward the sound. A
  meter past 60% raises the house alarm to SUSPICIOUS; the cone itself runs
  yellow to orange to red as the meter climbs.
- Finish unseen for a GHOST rank; the result screen graphs your detection
  peak against par.

Controls: WASD / arrows move · Shift sneak · Q or click throw stone ·
E smoke · F loop cameras · R restart contract · Enter next contract.

Play: `node serve.ts` then open http://localhost:8080 (static files in
`game/`, no network needed). Entry program: `node main.ts` with
`MAKEFUN_OUTPUT_DIR` set.
