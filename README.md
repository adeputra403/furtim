# FURTIM

A night-gallery stealth game for the browser. You are a thief working the
Night Gallery after closing: slip past guards whose vision cones are clipped
by vitrines, statues and pillars, lift the exhibits, and reach the exit
unseen.

- 96 contracts across 8 museum districts (Hall of Portraits, Sculpture Court,
  Relic Vault, Botanical Wing, Astronomy Dome, Jewel Gallery, Archive Stacks,
  Grand Rotunda), every contract BFS-validated solvable.
- Guards patrol learnable routes (dotted paths, next-position ghosts with
  countdowns, "clear" window arcs). Detection meters fill inside a cone and
  drain behind cover, so a near miss can still be recovered — but it raises
  the alarm tier.
- A full spot triggers LOCKDOWN: the exit seals for 12 seconds and a
  reinforcement guard hunts your last known position.
- Tools: thrown stones that pull guards off route, smoke that breaks line of
  sight. Running makes noise rings; sneaking is silent. Guard footsteps tick
  and ring so you can hear where they are.
- Finish unseen for a GHOST rank; the result screen graphs your detection
  peak against par.

Controls: WASD / arrows move · Shift sneak · Q or click throw stone ·
E smoke · R restart contract · Enter next contract.

Play: `node serve.ts` then open http://localhost:8080 (static files in
`game/`, no network needed). Entry program: `node main.ts` with
`MAKEFUN_OUTPUT_DIR` set.
