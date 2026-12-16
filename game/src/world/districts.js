// DISTRICT_COUNT = 8 — the museum's eight districts: palette, cover style, patrol anchors, exhibit names. Cover values sit far above the dark floors so vitrines and statues read at a glance.
export const TILE = 32;
export const COLS = 31;
export const ROWS = 20;

// Tile codes: 0 floor, 1 wall, 2 tall cover (blocks sight + movement),
// 3 low cover (blocks movement; blocks sight only against a sneaking thief),
// 4 shadow pool (floor; detection fills at a third rate), 5 carpet (floor).
export const T_FLOOR = 0, T_WALL = 1, T_TALL = 2, T_LOW = 3, T_SHADOW = 4, T_CARPET = 5;

export const DISTRICTS = [
  { name: 'Hall of Portraits', style: 'portraits', floor: ['#14161f', '#191c28'], carpet: '#5e1f2e', accent: '#d8b25c',
    wall: '#2a2f45', cover: '#54679c', coverTop: '#8aa3d9', light: '#ffd98a', guards: [2, 3],
    exhibits: ['Moonlit Duchess', 'Ivory Astrolabe', 'Gilt Mask', 'Amber Cameo'] },
  { name: 'Sculpture Court', style: 'sculpture', floor: ['#101a1c', '#142226'], carpet: '#17424a', accent: '#7fd4c1',
    wall: '#24383e', cover: '#4d8a96', coverTop: '#8fd0dc', light: '#b8ffe9', guards: [2, 3],
    exhibits: ['Marble Dancer', 'Bronze Hart', 'Stone Psalm', 'Glass Wing'] },
  { name: 'Relic Vault', style: 'vault', floor: ['#1c1214', '#22171a'], carpet: '#6b2230', accent: '#ff9d7a',
    wall: '#3d2429', cover: '#8a4a56', coverTop: '#c07a86', light: '#ffc4a3', guards: [3, 4],
    exhibits: ['Ember Reliquary', 'Saint of Coals', 'Onyx Chalice', 'First Bell'] },
  { name: 'Botanical Wing', style: 'botanical', floor: ['#101a12', '#142218'], carpet: '#2c5e35', accent: '#a8e063',
    wall: '#24382a', cover: '#4d8a5c', coverTop: '#8fd0a0', light: '#d8ffb0', guards: [2, 3],
    exhibits: ['Night Orchid', 'Glass Fern', 'Seed of Hours', 'Moss Crown'] },
  { name: 'Astronomy Dome', style: 'dome', floor: ['#12142a', '#171a36'], carpet: '#2c2f6b', accent: '#9db4ff',
    wall: '#2a2f5c', cover: '#5a67b8', coverTop: '#9db0ec', light: '#c9d6ff', guards: [3, 4],
    exhibits: ['Star Chart 9', 'Brass Orrery', 'Comet Vial', 'Moon Dial'] },
  { name: 'Jewel Gallery', style: 'jewel', floor: ['#1a1226', '#211830'], carpet: '#4a2c6b', accent: '#d79bff',
    wall: '#382a52', cover: '#715ca3', coverTop: '#b39ae0', light: '#ecd0ff', guards: [3, 4],
    exhibits: ['Violet Heart', 'Sapphire Finch', 'Opal Snail', 'Crown of Dew'] },
  { name: 'Archive Stacks', style: 'archive', floor: ['#1c1610', '#241c14'], carpet: '#6b4a22', accent: '#ffcf7a',
    wall: '#3d2f1e', cover: '#8a6a3f', coverTop: '#c49a5e', light: '#ffe3a3', guards: [3, 4],
    exhibits: ['Ledger of Tides', 'Sealed Atlas', 'First Folio', 'Wax Index'] },
  { name: 'Grand Rotunda', style: 'rotunda', floor: ['#161a22', '#1c212e'], carpet: '#5e2e3e', accent: '#ffb3c1',
    wall: '#2e3648', cover: '#627494', coverTop: '#9db0cc', light: '#ffd9e0', guards: [3, 4],
    exhibits: ['Rotunda Key', 'Silver Meridian', 'Echo Stone', 'Final Exhibit'] },
];
