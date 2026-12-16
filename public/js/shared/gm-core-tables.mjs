// GM Core creature-building and DC tables, as the old DM tools kept them
// (src/static/js/common/dm-data.js in pf2e-remaster-dm-tools), generated
// from that file. Rows start with the level (or rank). See docs/cards.md.

/**
 * Tier names by index. Most tables run Extreme 0 to Low 3 (Terrible 4 where
 * they have it); hit points run High 0 to Low 2 and spell DCs Extreme 0 to
 * Moderate 2.
 */
export const TIERS = ['Extreme', 'High', 'Moderate', 'Low', 'Terrible']

/** Hit point tier names by index. */
export const HP_TIERS = ['High', 'Moderate', 'Low']

/** Difficulty adjustments for a DC. */
export const DIFFICULTY_ADJUSTMENTS = [
  { label: 'Incredibly easy', value: -10 },
  { label: 'Very easy', value: -5 },
  { label: 'Easy', value: -2 },
  { label: 'Moderate', value: 0 },
  { label: 'Hard', value: 2 },
  { label: 'Very hard', value: 5 },
  { label: 'Incredibly hard', value: 10 },
]

/** Rarity adjustments for a DC. */
export const RARITY_ADJUSTMENTS = [
  { label: 'Common', value: 0 },
  { label: 'Uncommon', value: 2 },
  { label: 'Rare', value: 5 },
  { label: 'Unique', value: 10 },
]

/** Proficiency names of the simple DCs, in order. */
export const PROFICIENCIES = [
  'Untrained',
  'Trained',
  'Expert',
  'Master',
  'Legendary',
]

/** Simple DCs by proficiency: untrained, trained, expert, master, legendary. */
export const SIMPLE_DC = [10, 15, 20, 30, 40]

/** DC by level: `[level, dc]`, levels 0 to 25. */
export const LEVEL_DC = [
  [0, 14],
  [1, 15],
  [2, 16],
  [3, 18],
  [4, 19],
  [5, 20],
  [6, 22],
  [7, 23],
  [8, 24],
  [9, 26],
  [10, 27],
  [11, 28],
  [12, 30],
  [13, 31],
  [14, 32],
  [15, 34],
  [16, 35],
  [17, 36],
  [18, 38],
  [19, 39],
  [20, 40],
  [21, 42],
  [22, 44],
  [23, 46],
  [24, 48],
  [25, 50],
]

/** DC by spell rank: `[rank, dc]`, ranks 1 to 10. */
export const SPELL_RANK_DC = [
  [1, 15],
  [2, 18],
  [3, 20],
  [4, 23],
  [5, 26],
  [6, 28],
  [7, 31],
  [8, 34],
  [9, 36],
  [10, 39],
]

/** Creature sizes, smallest first. */
export const SIZES = [
  'Tiny',
  'Small',
  'Medium',
  'Large',
  'Huge',
  'Gargantuan',
  'Colossal',
]

/** Attribute modifiers: `[level, extreme, high, moderate, low]`. */
export const ATTRIBUTE_MODIFIERS = [
  [-1, 5, 3, 2, 0],
  [0, 5, 3, 2, 0],
  [1, 5, 4, 3, 1],
  [2, 5, 4, 3, 1],
  [3, 5, 4, 3, 1],
  [4, 6, 5, 3, 2],
  [5, 6, 5, 4, 2],
  [6, 7, 5, 4, 2],
  [7, 7, 6, 4, 2],
  [8, 7, 6, 4, 3],
  [9, 7, 6, 4, 3],
  [10, 8, 7, 5, 3],
  [11, 8, 7, 5, 3],
  [12, 8, 7, 5, 4],
  [13, 9, 8, 5, 4],
  [14, 9, 8, 5, 4],
  [15, 9, 8, 6, 4],
  [16, 10, 9, 6, 5],
  [17, 10, 9, 6, 5],
  [18, 10, 9, 6, 5],
  [19, 11, 10, 6, 5],
  [20, 11, 10, 7, 6],
  [21, 11, 10, 7, 6],
  [22, 12, 10, 8, 6],
  [23, 12, 10, 8, 6],
  [24, 13, 12, 9, 7],
]

/** Perception: `[level, extreme, high, moderate, low, terrible]`. */
export const PERCEPTION = [
  [-1, 9, 8, 5, 2, 0],
  [0, 10, 9, 6, 3, 1],
  [1, 11, 10, 7, 4, 2],
  [2, 12, 11, 8, 5, 3],
  [3, 14, 12, 9, 6, 4],
  [4, 15, 14, 11, 8, 6],
  [5, 17, 15, 12, 9, 7],
  [6, 18, 17, 14, 11, 8],
  [7, 20, 18, 15, 12, 10],
  [8, 21, 19, 16, 13, 11],
  [9, 23, 21, 18, 15, 12],
  [10, 24, 22, 19, 16, 14],
  [11, 26, 24, 21, 18, 15],
  [12, 27, 25, 22, 19, 16],
  [13, 29, 26, 23, 20, 18],
  [14, 30, 28, 25, 22, 19],
  [15, 32, 29, 26, 23, 20],
  [16, 33, 30, 28, 25, 22],
  [17, 35, 32, 29, 26, 23],
  [18, 36, 33, 30, 27, 24],
  [19, 38, 35, 32, 29, 26],
  [20, 39, 36, 33, 30, 27],
  [21, 41, 38, 35, 32, 28],
  [22, 43, 39, 36, 33, 30],
  [23, 44, 40, 37, 34, 31],
  [24, 46, 42, 38, 36, 32],
]

/** Skills the builder offers. */
export const SKILL_NAMES = [
  'Acrobatics',
  'Arcana',
  'Athletics',
  'Crafting',
  'Deception',
  'Diplomacy',
  'Intimidation',
  'Lore',
  'Medicine',
  'Nature',
  'Occultism',
  'Performance',
  'Religion',
  'Society',
  'Stealth',
  'Survival',
  'Thievery',
]

/** Skills: `[level, extreme max, extreme min, high max, high min, moderate max, moderate min, low max, low min]`. */
export const SKILLS = [
  [-1, 8, 8, 5, 5, 4, 4, 2, 1],
  [0, 9, 9, 6, 6, 5, 5, 3, 2],
  [1, 10, 10, 7, 7, 6, 6, 4, 3],
  [2, 11, 11, 8, 8, 7, 7, 5, 4],
  [3, 13, 13, 10, 10, 9, 9, 7, 5],
  [4, 15, 15, 12, 12, 10, 10, 8, 7],
  [5, 16, 16, 13, 13, 12, 12, 10, 8],
  [6, 18, 18, 15, 15, 13, 13, 11, 9],
  [7, 20, 20, 17, 17, 15, 15, 13, 11],
  [8, 21, 21, 18, 18, 16, 16, 14, 12],
  [9, 23, 23, 20, 20, 18, 18, 16, 13],
  [10, 25, 25, 22, 22, 19, 19, 17, 15],
  [11, 26, 26, 23, 23, 21, 21, 19, 16],
  [12, 28, 28, 25, 25, 22, 22, 20, 17],
  [13, 30, 30, 27, 27, 24, 24, 22, 19],
  [14, 31, 31, 28, 28, 25, 25, 23, 20],
  [15, 33, 33, 30, 30, 27, 27, 25, 21],
  [16, 35, 35, 32, 32, 28, 28, 26, 23],
  [17, 36, 36, 33, 33, 30, 30, 28, 24],
  [18, 38, 38, 35, 35, 31, 31, 29, 25],
  [19, 40, 40, 37, 37, 33, 33, 31, 27],
  [20, 41, 41, 38, 38, 34, 34, 32, 28],
  [21, 43, 43, 40, 40, 36, 36, 34, 29],
  [22, 45, 45, 42, 42, 37, 37, 35, 31],
  [23, 46, 46, 43, 43, 38, 38, 36, 32],
  [24, 48, 48, 45, 45, 40, 40, 38, 33],
]

/** Armor Class: `[level, extreme, high, moderate, low]`. */
export const ARMOR_CLASS = [
  [-1, 18, 15, 14, 12],
  [0, 19, 16, 15, 13],
  [1, 19, 16, 15, 13],
  [2, 21, 18, 17, 15],
  [3, 22, 19, 18, 16],
  [4, 24, 21, 20, 18],
  [5, 25, 22, 21, 19],
  [6, 27, 24, 23, 21],
  [7, 28, 25, 24, 22],
  [8, 30, 27, 26, 24],
  [9, 31, 28, 27, 25],
  [10, 33, 30, 29, 27],
  [11, 34, 31, 30, 28],
  [12, 36, 33, 32, 30],
  [13, 37, 34, 33, 31],
  [14, 39, 36, 35, 33],
  [15, 40, 37, 36, 34],
  [16, 42, 39, 38, 36],
  [17, 43, 40, 39, 37],
  [18, 45, 42, 41, 39],
  [19, 46, 43, 42, 40],
  [20, 48, 45, 44, 42],
  [21, 49, 46, 45, 43],
  [22, 51, 48, 47, 45],
  [23, 52, 49, 48, 46],
  [24, 54, 51, 50, 48],
]

/** Saving throws: `[level, extreme, high, moderate, low, terrible]`. */
export const SAVING_THROWS = [
  [-1, 9, 8, 5, 2, 0],
  [0, 10, 9, 6, 3, 1],
  [1, 11, 10, 7, 4, 2],
  [2, 12, 11, 8, 5, 3],
  [3, 14, 12, 9, 6, 4],
  [4, 15, 14, 11, 8, 6],
  [5, 17, 15, 12, 9, 7],
  [6, 18, 17, 14, 11, 8],
  [7, 20, 18, 15, 12, 10],
  [8, 21, 19, 16, 13, 11],
  [9, 23, 21, 18, 15, 12],
  [10, 24, 22, 19, 16, 14],
  [11, 26, 24, 21, 18, 15],
  [12, 27, 25, 22, 19, 16],
  [13, 29, 26, 23, 20, 18],
  [14, 30, 28, 25, 22, 19],
  [15, 32, 29, 26, 23, 20],
  [16, 33, 30, 28, 25, 22],
  [17, 35, 32, 29, 26, 23],
  [18, 36, 33, 30, 27, 24],
  [19, 38, 35, 32, 29, 26],
  [20, 39, 36, 33, 30, 27],
  [21, 41, 38, 35, 32, 28],
  [22, 43, 39, 36, 33, 30],
  [23, 44, 40, 37, 34, 31],
  [24, 46, 42, 38, 36, 32],
]

/** Hit points: `[level, high max, high min, moderate max, moderate min, low max, low min]`. */
export const HIT_POINTS = [
  [-1, 9, 9, 8, 7, 6, 5],
  [0, 20, 17, 16, 14, 13, 11],
  [1, 26, 24, 21, 19, 16, 14],
  [2, 40, 36, 32, 28, 25, 21],
  [3, 59, 53, 48, 42, 37, 31],
  [4, 78, 72, 63, 57, 48, 42],
  [5, 97, 91, 78, 72, 59, 53],
  [6, 123, 115, 99, 91, 75, 67],
  [7, 148, 140, 119, 111, 90, 82],
  [8, 173, 165, 139, 131, 105, 97],
  [9, 198, 190, 159, 151, 120, 112],
  [10, 223, 215, 179, 171, 135, 127],
  [11, 248, 240, 199, 191, 150, 142],
  [12, 273, 265, 219, 211, 165, 157],
  [13, 298, 290, 239, 231, 180, 172],
  [14, 323, 315, 259, 251, 195, 187],
  [15, 348, 340, 279, 271, 210, 202],
  [16, 373, 365, 299, 291, 225, 217],
  [17, 398, 390, 319, 311, 240, 232],
  [18, 423, 415, 339, 331, 255, 247],
  [19, 448, 440, 359, 351, 270, 262],
  [20, 473, 465, 379, 371, 285, 277],
  [21, 505, 495, 405, 395, 305, 295],
  [22, 544, 532, 436, 424, 329, 317],
  [23, 581, 569, 466, 454, 351, 339],
  [24, 633, 617, 508, 492, 383, 367],
]

/** Resistances and weaknesses: `[level, max, min]`. */
export const RESISTANCES_AND_WEAKNESSES = [
  [-1, 1, 1],
  [0, 3, 1],
  [1, 3, 2],
  [2, 5, 2],
  [3, 6, 3],
  [4, 7, 4],
  [5, 8, 4],
  [6, 9, 5],
  [7, 10, 5],
  [8, 11, 6],
  [9, 12, 6],
  [10, 13, 7],
  [11, 14, 7],
  [12, 15, 8],
  [13, 16, 8],
  [14, 17, 9],
  [15, 18, 9],
  [16, 19, 9],
  [17, 19, 10],
  [18, 20, 10],
  [19, 21, 11],
  [20, 22, 11],
  [21, 23, 12],
  [22, 24, 12],
  [23, 25, 13],
  [24, 26, 13],
]

/** Strike attack bonus: `[level, extreme, high, moderate, low]`. */
export const ATTACK_BONUS = [
  [-1, 10, 8, 6, 4],
  [0, 10, 8, 6, 4],
  [1, 11, 9, 7, 5],
  [2, 13, 11, 9, 7],
  [3, 14, 12, 10, 8],
  [4, 16, 14, 12, 9],
  [5, 17, 15, 13, 11],
  [6, 19, 17, 15, 12],
  [7, 20, 18, 16, 13],
  [8, 22, 20, 18, 15],
  [9, 23, 21, 19, 16],
  [10, 25, 23, 21, 17],
  [11, 27, 24, 22, 19],
  [12, 28, 26, 24, 20],
  [13, 29, 27, 25, 21],
  [14, 31, 29, 27, 23],
  [15, 32, 30, 28, 24],
  [16, 34, 32, 30, 25],
  [17, 35, 33, 31, 27],
  [18, 37, 35, 33, 28],
  [19, 38, 36, 34, 29],
  [20, 40, 38, 36, 31],
  [21, 41, 39, 37, 32],
  [22, 43, 41, 39, 33],
  [23, 44, 42, 40, 35],
  [24, 46, 44, 42, 36],
]

/** Strike damage dice count: `[level, extreme, high, moderate, low]`. */
export const STRIKE_DICE_COUNT = [
  [-1, 1, 1, 1, 1],
  [0, 1, 1, 1, 1],
  [1, 1, 1, 1, 1],
  [2, 1, 1, 1, 1],
  [3, 1, 1, 1, 1],
  [4, 2, 2, 2, 2],
  [5, 2, 2, 2, 2],
  [6, 2, 2, 2, 2],
  [7, 2, 2, 2, 2],
  [8, 2, 2, 2, 2],
  [9, 2, 2, 2, 2],
  [10, 2, 2, 2, 2],
  [11, 2, 2, 2, 2],
  [12, 3, 3, 3, 3],
  [13, 3, 3, 3, 3],
  [14, 3, 3, 3, 3],
  [15, 3, 3, 3, 3],
  [16, 3, 3, 3, 3],
  [17, 3, 3, 3, 3],
  [18, 3, 3, 3, 3],
  [19, 4, 4, 4, 4],
  [20, 4, 4, 4, 4],
  [21, 4, 4, 4, 4],
  [22, 4, 4, 4, 4],
  [23, 4, 4, 4, 4],
  [24, 4, 4, 4, 4],
]

/** Strike damage die sides: `[level, extreme, high, moderate, low]`. */
export const STRIKE_DIE_SIDES = [
  [-1, 6, 4, 4, 4],
  [0, 6, 6, 4, 4],
  [1, 8, 6, 6, 4],
  [2, 12, 10, 8, 6],
  [3, 12, 10, 8, 6],
  [4, 10, 8, 6, 4],
  [5, 12, 8, 6, 4],
  [6, 12, 8, 6, 4],
  [7, 12, 10, 8, 6],
  [8, 12, 10, 8, 6],
  [9, 12, 10, 8, 6],
  [10, 12, 12, 10, 6],
  [11, 12, 12, 10, 8],
  [12, 12, 10, 8, 6],
  [13, 12, 10, 8, 6],
  [14, 12, 10, 8, 6],
  [15, 12, 12, 10, 6],
  [16, 12, 12, 10, 6],
  [17, 12, 12, 10, 6],
  [18, 12, 12, 10, 6],
  [19, 12, 10, 8, 6],
  [20, 12, 10, 8, 6],
  [21, 12, 10, 8, 6],
  [22, 12, 10, 8, 6],
  [23, 12, 12, 10, 6],
  [24, 12, 12, 10, 6],
]

/** Strike damage bonus: `[level, extreme, high, moderate, low]`. */
export const STRIKE_DAMAGE_BONUS = [
  [-1, 1, 1, 0, 0],
  [0, 3, 2, 2, 1],
  [1, 4, 3, 2, 2],
  [2, 4, 4, 4, 3],
  [3, 8, 6, 6, 5],
  [4, 7, 5, 5, 4],
  [5, 7, 7, 6, 6],
  [6, 10, 9, 8, 7],
  [7, 12, 9, 8, 6],
  [8, 15, 11, 9, 8],
  [9, 17, 13, 11, 9],
  [10, 20, 13, 11, 10],
  [11, 22, 15, 12, 10],
  [12, 19, 14, 12, 10],
  [13, 21, 16, 14, 11],
  [14, 24, 18, 15, 13],
  [15, 26, 17, 14, 14],
  [16, 29, 18, 15, 15],
  [17, 31, 19, 16, 16],
  [18, 34, 20, 17, 17],
  [19, 29, 20, 17, 14],
  [20, 32, 22, 19, 15],
  [21, 34, 24, 20, 17],
  [22, 37, 26, 22, 18],
  [23, 39, 24, 20, 19],
  [24, 42, 26, 22, 21],
]

/** Spell DC and spell attack: `[level, extreme DC, extreme attack, high DC, high attack, moderate DC, moderate attack]`. */
export const SPELL_DC = [
  [-1, 19, 11, 16, 8, 13, 5],
  [0, 19, 11, 16, 8, 13, 5],
  [1, 20, 12, 17, 9, 14, 6],
  [2, 22, 14, 18, 10, 15, 7],
  [3, 23, 15, 20, 12, 17, 9],
  [4, 25, 17, 21, 13, 18, 10],
  [5, 26, 18, 23, 14, 19, 11],
  [6, 27, 19, 24, 16, 21, 13],
  [7, 29, 21, 25, 17, 22, 14],
  [8, 30, 22, 26, 18, 23, 15],
  [9, 32, 24, 28, 20, 25, 17],
  [10, 33, 25, 29, 21, 26, 18],
  [11, 34, 26, 30, 22, 27, 19],
  [12, 36, 28, 32, 24, 29, 21],
  [13, 37, 29, 33, 25, 30, 22],
  [14, 39, 31, 34, 26, 31, 23],
  [15, 40, 32, 36, 28, 33, 25],
  [16, 41, 33, 37, 29, 34, 26],
  [17, 43, 35, 38, 30, 35, 27],
  [18, 44, 36, 40, 32, 37, 29],
  [19, 46, 38, 41, 33, 38, 30],
  [20, 47, 39, 42, 34, 39, 31],
  [21, 48, 40, 44, 36, 41, 33],
  [22, 50, 42, 45, 37, 42, 34],
  [23, 51, 43, 46, 38, 43, 35],
  [24, 52, 44, 48, 40, 45, 37],
]

/** Spell rank labels for a Spells line, cantrips first. */
export const SPELL_RANK_LABELS = [
  'Cantrips',
  '1st',
  '2nd',
  '3rd',
  '4th',
  '5th',
  '6th',
  '7th',
  '8th',
  '9th',
  '10th',
]

/**
 * Road map presets from the old creature creator: for each stat, the tiers
 * the preset allows (first is the builder's choice), plus suggested skills,
 * strikes and abilities. Tier indexes as in `TIERS`; a strike's `actions`
 * is 0 for none and 3 for one action, as the old app numbered them.
 */
export const ROAD_MAPS = [
  {
    name: 'Brute',
    per: [3],
    str: [0, 1],
    con: [1, 2],
    dex: [3],
    int: [3],
    wis: [3],
    ac: [2, 3],
    fort: [1],
    ref: [2, 3],
    will: [2, 3],
    hp: [0],
    strikes: [
      {
        name: 'Melee',
        description: 'club',
        actions: 3,
        bonus: 0,
        damage: 1,
        type: 'B',
      },
    ],
  },
  {
    name: 'Sniper',
    per: [1],
    dex: [1],
    fort: [3],
    ref: [1],
    hp: [1, 2],
    strikes: [
      {
        name: 'Melee',
        description: 'club',
        actions: 3,
        bonus: 2,
        damage: 3,
        type: 'B',
      },
      {
        name: 'Ranged',
        description: 'bow',
        actions: 3,
        bonus: 1,
        damage: 0,
        type: 'P',
      },
    ],
  },
  {
    name: 'Cleric (Warpriest)',
    per: [2],
    skills: [
      {
        name: 'Religion',
        value: [2],
      },
      {
        name: 'Other',
        value: [1, 2],
      },
    ],
    str: [1],
    wis: [2],
    ac: [3],
    ref: [3],
    will: [1],
    spellDC: [0, 1],
  },
  {
    name: 'Fighter (Strength)',
    skills: [
      {
        name: ['Athletics', 'Acrobatics'],
        value: [1],
      },
    ],
    str: [1],
    ac: [1],
    will: [3],
    strikes: [
      {
        name: 'Melee',
        description: 'sword',
        actions: 3,
        bonus: 1,
        damage: 1,
        type: 'S',
      },
    ],
  },
  {
    name: 'Fighter (Dexterity)',
    skills: [
      {
        name: ['Athletics', 'Acrobatics'],
        value: [1],
      },
    ],
    dex: [1],
    ac: [1],
    will: [3],
    strikes: [
      {
        name: 'Ranged',
        description: 'bow',
        actions: 3,
        bonus: 1,
        damage: 1,
        type: 'P',
      },
    ],
  },
  {
    name: 'Rogue',
    skills: [
      {
        name: 'Stealth',
        value: [1],
      },
      {
        name: 'Thievery',
        value: [1],
      },
    ],
    dex: [1],
    ac: [1],
    fort: [3],
    ref: [1],
    hp: [1, 2],
    strikes: [
      {
        name: 'Melee',
        description: 'dagger',
        actions: 3,
        bonus: 2,
        damage: 2,
        type: 'P',
      },
      {
        name: 'Sneak Attack',
        description: '',
        actions: 0,
        bonus: 0,
        damage: 1,
        type: 'P',
      },
    ],
    abilities: [
      {
        name: 'Surprise Attack',
        type: 1,
        description:
          "if you roll Deception or Stealth for initiative, creatures that haven't acted are off-guard to you",
      },
      {
        name: 'Deny Advantage',
        type: 1,
        description:
          " You aren't off-guard to hidden, undetected, or flanking creatures of your level or lower, or creatures of your level or lower using surprise attack.",
      },
      {
        name: 'Debilitating Strike',
        type: 1,
        description: '-10 ft speed penalty or enfeebled 1 on off-guard hit',
      },
      {
        name: 'Master Strike',
        type: 1,
        description: '',
      },
    ],
  },
  {
    name: 'Ranger',
    skills: [
      {
        name: 'Nature',
        value: [2],
      },
      {
        name: 'Survival',
        value: [1, 2],
      },
    ],
    str: [1, 2],
    dex: [1, 2],
    ac: [1],
    strikes: [
      {
        name: 'Ranged',
        description: 'bow',
        actions: 3,
        bonus: 2,
        damage: 1,
        type: 'P',
      },
    ],
    abilities: [
      {
        name: 'Hunt Prey',
        type: 1,
        description:
          'You gain a +2 circumstance bonus to Perception checks when you Seek your prey and a +2 circumstance bonus to Survival checks when you Track your prey.',
      },
      {
        name: "Hunter's Edge",
        type: 1,
        description: '+1d8 damage on prey or another edge',
      },
      {
        name: "Nature's Edge",
        type: 1,
        description: '',
      },
      {
        name: 'Masterful Hunter',
        type: 1,
        description: '',
      },
      {
        name: 'Swift Prey',
        type: 1,
        description: '',
      },
    ],
  },
]
