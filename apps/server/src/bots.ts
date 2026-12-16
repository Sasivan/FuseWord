import {
  BOT_TIERS,
  BOT_TIER_IDS,
  type BotTierId,
  type BotTierInfo,
} from '@fuseword/protocol';
import type { RandomSource, WordValidationRules } from '@fuseword/engine';

export type GlobalBotPersona = {
  name: string;
  country: string;
  avatarId: string;
};

/**
 * International bot roster paired with pre-built DiceBear avatar IDs
 * from the app's 60-avatar catalog.
 */
export const GLOBAL_BOT_PERSONAS: readonly GlobalBotPersona[] = [
  { name: 'Aarav', country: 'India', avatarId: 'adv-01' },
  { name: 'Mei-Lin', country: 'China', avatarId: 'lor-02' },
  { name: 'Mateo', country: 'Mexico', avatarId: 'adv-03' },
  { name: 'Amara', country: 'Nigeria', avatarId: 'not-04' },
  { name: 'Kenji', country: 'Japan', avatarId: 'pix-05' },
  { name: 'Sofia', country: 'Spain', avatarId: 'lor-06' },
  { name: 'Tariq', country: 'Egypt', avatarId: 'adv-07' },
  { name: 'Freya', country: 'Sweden', avatarId: 'not-08' },
  { name: 'Chidi', country: 'Ghana', avatarId: 'thm-09' },
  { name: 'Nadia', country: 'Morocco', avatarId: 'lor-10' },
  { name: 'Lucas', country: 'Brazil', avatarId: 'adv-02' },
  { name: 'Priya', country: 'India', avatarId: 'lor-01' },
  { name: 'Yuna', country: 'South Korea', avatarId: 'pix-03' },
  { name: 'Omar', country: 'Jordan', avatarId: 'not-02' },
  { name: 'Elena', country: 'Greece', avatarId: 'lor-04' },
  { name: 'Diego', country: 'Argentina', avatarId: 'adv-05' },
  { name: 'Zara', country: 'Pakistan', avatarId: 'not-06' },
  { name: 'Henrik', country: 'Norway', avatarId: 'thm-07' },
  { name: 'Ananya', country: 'India', avatarId: 'lor-08' },
  { name: 'Noah', country: 'Canada', avatarId: 'adv-09' },
  { name: 'Chloe', country: 'France', avatarId: 'not-10' },
  { name: 'Rafael', country: 'Portugal', avatarId: 'pix-01' },
  { name: 'Hana', country: 'Japan', avatarId: 'lor-03' },
  { name: 'Tarek', country: 'Lebanon', avatarId: 'adv-04' },
  { name: 'Kofi', country: 'Kenya', avatarId: 'thm-05' },
  { name: 'Mila', country: 'Poland', avatarId: 'lor-05' },
  { name: 'Linh', country: 'Vietnam', avatarId: 'pix-06' },
  { name: 'Liam', country: 'Ireland', avatarId: 'adv-06' },
  { name: 'Amina', country: 'Tanzania', avatarId: 'not-07' },
  { name: 'Emre', country: 'Turkey', avatarId: 'thm-08' },
  { name: 'Isla', country: 'Australia', avatarId: 'lor-09' },
  { name: 'Benoit', country: 'Belgium', avatarId: 'pix-08' },
  { name: 'Sora', country: 'Japan', avatarId: 'not-09' },
  { name: 'Camila', country: 'Colombia', avatarId: 'lor-07' },
  { name: 'Nikhil', country: 'India', avatarId: 'adv-08' },
  { name: 'Aino', country: 'Finland', avatarId: 'pix-10' },
];

export type BotIntelligenceProfile = {
  tier: BotTierInfo;
  minDelayMs: number;
  maxDelayMs: number;
  stumbleChance: number;
  maxBand: 0 | 1 | 2 | 3;
  preferredBand: 0 | 1 | 2 | 3;
  maxWordLen: number;
  preferLongWords: boolean;
  tacticalTargeting: number; // 0 = random, 1 = always targets weakest/highest threat
};

const TIER_INFO_BY_ID: Record<BotTierId, BotTierInfo> = Object.fromEntries(
  BOT_TIERS.map((t) => [t.id, t]),
) as Record<BotTierId, BotTierInfo>;

export const BOT_INTELLIGENCE_PROFILES: Record<BotTierId, BotIntelligenceProfile> = {
  spark: {
    tier: TIER_INFO_BY_ID.spark,
    minDelayMs: 3_100,
    maxDelayMs: 5_400,
    stumbleChance: 0.34,
    maxBand: 0,
    preferredBand: 0,
    maxWordLen: 5,
    preferLongWords: false,
    tacticalTargeting: 0,
  },
  ember: {
    tier: TIER_INFO_BY_ID.ember,
    minDelayMs: 2_600,
    maxDelayMs: 4_800,
    stumbleChance: 0.26,
    maxBand: 0,
    preferredBand: 0,
    maxWordLen: 6,
    preferLongWords: false,
    tacticalTargeting: 0.1,
  },
  wick: {
    tier: TIER_INFO_BY_ID.wick,
    minDelayMs: 2_200,
    maxDelayMs: 4_200,
    stumbleChance: 0.20,
    maxBand: 1,
    preferredBand: 1,
    maxWordLen: 7,
    preferLongWords: false,
    tacticalTargeting: 0.2,
  },
  flare: {
    tier: TIER_INFO_BY_ID.flare,
    minDelayMs: 1_850,
    maxDelayMs: 3_600,
    stumbleChance: 0.14,
    maxBand: 1,
    preferredBand: 1,
    maxWordLen: 9,
    preferLongWords: false,
    tacticalTargeting: 0.35,
  },
  blaze: {
    tier: TIER_INFO_BY_ID.blaze,
    minDelayMs: 1_550,
    maxDelayMs: 3_100,
    stumbleChance: 0.10,
    maxBand: 2,
    preferredBand: 2,
    maxWordLen: 10,
    preferLongWords: false,
    tacticalTargeting: 0.50,
  },
  pyro: {
    tier: TIER_INFO_BY_ID.pyro,
    minDelayMs: 1_300,
    maxDelayMs: 2_650,
    stumbleChance: 0.07,
    maxBand: 2,
    preferredBand: 2,
    maxWordLen: 12,
    preferLongWords: true,
    tacticalTargeting: 0.65,
  },
  nova: {
    tier: TIER_INFO_BY_ID.nova,
    minDelayMs: 1_050,
    maxDelayMs: 2_200,
    stumbleChance: 0.04,
    maxBand: 3,
    preferredBand: 2,
    maxWordLen: 15,
    preferLongWords: true,
    tacticalTargeting: 0.78,
  },
  apex: {
    tier: TIER_INFO_BY_ID.apex,
    minDelayMs: 800,
    maxDelayMs: 1_750,
    stumbleChance: 0.015,
    maxBand: 3,
    preferredBand: 3,
    maxWordLen: 24,
    preferLongWords: true,
    tacticalTargeting: 0.88,
  },
};

export function getBotProfile(tierId?: BotTierId): BotIntelligenceProfile {
  return BOT_INTELLIGENCE_PROFILES[tierId ?? 'flare'];
}

export function createInitialBotMatchRating(
  baseRating: number,
  random: RandomSource = Math.random,
): number {
  const jitter = Math.round((random() - 0.5) * 160);
  return Math.max(450, Math.min(2750, Math.round(baseRating + jitter)));
}

export type BotPerformanceOutcome =
  | 'word-fast'
  | 'word-normal'
  | 'stumble'
  | 'explosion';

export function adjustBotMatchRating(
  currentRating: number,
  baseRating: number,
  outcome: BotPerformanceOutcome,
  random: RandomSource = Math.random,
): number {
  let delta = 0;
  if (outcome === 'word-fast') {
    delta = 25 + Math.floor(random() * 45);
  } else if (outcome === 'word-normal') {
    delta = Math.round((random() - 0.3) * 32);
  } else if (outcome === 'stumble') {
    delta = -(35 + Math.floor(random() * 45));
  } else if (outcome === 'explosion') {
    delta = -(55 + Math.floor(random() * 65));
  }
  const minFloor = Math.max(450, baseRating - 360);
  const maxCeil = Math.min(2750, baseRating + 360);
  return Math.max(minFloor, Math.min(maxCeil, Math.round(currentRating + delta)));
}

export function effectiveProfileForRating(
  tierId: BotTierId | undefined,
  liveRating?: number,
): BotIntelligenceProfile {
  const base = getBotProfile(tierId);
  if (liveRating === undefined) {
    return base;
  }

  // Pick nearest tier parameters to the bot's live match rating while keeping organic variance
  let nearest = base;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const id of BOT_TIER_IDS) {
    const candidate = BOT_INTELLIGENCE_PROFILES[id];
    const diff = Math.abs(candidate.tier.rating - liveRating);
    if (diff < bestDiff) {
      bestDiff = diff;
      nearest = candidate;
    }
  }

  const ratio = Math.max(-1, Math.min(1, (liveRating - nearest.tier.rating) / 300));
  const speedShift = Math.round(ratio * -240);
  const minDelayMs = Math.max(680, nearest.minDelayMs + speedShift);
  const maxDelayMs = Math.max(minDelayMs + 500, nearest.maxDelayMs + speedShift);
  const stumbleChance = Math.max(0.01, Math.min(0.45, nearest.stumbleChance - ratio * 0.04));
  const tacticalTargeting = Math.max(0, Math.min(0.95, nearest.tacticalTargeting + ratio * 0.12));

  return {
    ...nearest,
    minDelayMs,
    maxDelayMs,
    stumbleChance,
    tacticalTargeting,
  };
}

export function pickRandomBotTier(random: RandomSource = Math.random): BotTierId {
  const index = Math.floor(random() * BOT_TIER_IDS.length);
  return BOT_TIER_IDS[Math.min(index, BOT_TIER_IDS.length - 1)];
}

export function pickGlobalBotPersona(
  takenNames: ReadonlySet<string>,
  random: RandomSource = Math.random,
): GlobalBotPersona {
  const available = GLOBAL_BOT_PERSONAS.filter((p) => !takenNames.has(p.name));
  if (available.length > 0) {
    const idx = Math.floor(random() * available.length);
    return available[Math.min(idx, available.length - 1)];
  }
  const base = GLOBAL_BOT_PERSONAS[Math.floor(random() * GLOBAL_BOT_PERSONAS.length)];
  let suffix = 2;
  while (takenNames.has(`${base.name} ${suffix}`)) {
    suffix += 1;
  }
  return { ...base, name: `${base.name} ${suffix}` };
}

/**
 * Everyday primary-school words (Class 1–3 baseline) so young-tier bots
 * favor natural kid-level vocabulary without any external API or AI.
 */
const PRIMARY_CORE_WORDS: ReadonlySet<string> = new Set([
  'about', 'after', 'again', 'air', 'all', 'and', 'animal', 'ant', 'apple', 'are', 'arm', 'art', 'ask',
  'baby', 'back', 'bad', 'bag', 'bake', 'ball', 'banana', 'band', 'bank', 'bark', 'barn', 'bat', 'bath',
  'battle', 'bear', 'beat', 'bed', 'bee', 'bell', 'belt', 'bench', 'best', 'big', 'bike', 'bird', 'bite',
  'black', 'block', 'blue', 'boat', 'body', 'bone', 'book', 'boot', 'born', 'both', 'box', 'boy', 'bread',
  'break', 'brick', 'bring', 'brother', 'brown', 'brush', 'bug', 'bus', 'bush', 'busy', 'but', 'butter',
  'button', 'buy', 'cake', 'call', 'camp', 'can', 'candle', 'candy', 'cap', 'car', 'card', 'care', 'cart',
  'cat', 'catch', 'cattle', 'cave', 'chair', 'chalk', 'chat', 'check', 'cheek', 'cheese', 'cherry', 'chest',
  'chick', 'child', 'chin', 'chip', 'clap', 'class', 'clay', 'clean', 'clear', 'climb', 'clock', 'close',
  'cloth', 'cloud', 'clown', 'club', 'coat', 'cold', 'color', 'comb', 'come', 'common', 'cook', 'cool',
  'corn', 'cotton', 'count', 'cow', 'crab', 'crack', 'crash', 'crawl', 'cream', 'creek', 'crib', 'crop',
  'cross', 'crow', 'crown', 'cry', 'cub', 'cup', 'curl', 'cut', 'dad', 'dance', 'dark', 'date', 'day',
  'dear', 'deep', 'deer', 'desk', 'dig', 'dim', 'dinner', 'dirt', 'dish', 'dog', 'doll', 'done', 'door',
  'dot', 'down', 'drag', 'draw', 'dream', 'dress', 'drill', 'drink', 'drip', 'drive', 'drop', 'drum', 'dry',
  'duck', 'dust', 'each', 'ear', 'early', 'earth', 'east', 'easy', 'eat', 'edge', 'egg', 'eight', 'elf',
  'end', 'ever', 'every', 'eye', 'face', 'fact', 'fair', 'fall', 'family', 'fan', 'far', 'farm', 'fast',
  'fat', 'father', 'fear', 'feed', 'feel', 'feet', 'fell', 'felt', 'fence', 'few', 'field', 'fig', 'fight',
  'fill', 'fin', 'find', 'fine', 'finger', 'fire', 'first', 'fish', 'fist', 'fit', 'five', 'fix', 'flag',
  'flame', 'flap', 'flat', 'flew', 'flip', 'float', 'flock', 'floor', 'flour', 'flow', 'flower', 'fly',
  'foam', 'fog', 'fold', 'folk', 'food', 'foot', 'for', 'forest', 'fork', 'form', 'fort', 'found', 'four',
  'fox', 'free', 'fresh', 'friend', 'frog', 'from', 'front', 'frost', 'fruit', 'fry', 'full', 'fun', 'fur',
  'game', 'garden', 'gate', 'gave', 'get', 'getting', 'gift', 'girl', 'give', 'glad', 'glass', 'glide',
  'globe', 'glow', 'glue', 'goat', 'gold', 'good', 'goose', 'got', 'grab', 'grade', 'grain', 'grand',
  'grape', 'grass', 'gray', 'great', 'green', 'grew', 'grin', 'grip', 'grow', 'gum', 'had', 'hair', 'half',
  'hall', 'ham', 'hammer', 'hand', 'handle', 'hang', 'happy', 'hard', 'hare', 'harm', 'harp', 'hat', 'have',
  'hay', 'head', 'heal', 'hear', 'heart', 'heat', 'heavy', 'heel', 'held', 'hello', 'help', 'hen', 'her',
  'herd', 'here', 'hero', 'hide', 'high', 'hill', 'him', 'hint', 'hip', 'his', 'hit', 'hive', 'hog', 'hold',
  'hole', 'home', 'honest', 'honey', 'hood', 'hoof', 'hook', 'hoop', 'hop', 'hope', 'horn', 'horse', 'hose',
  'hot', 'hour', 'house', 'how', 'hug', 'huge', 'hum', 'hump', 'hunt', 'hurry', 'hurt', 'hut', 'ice', 'idea',
  'ill', 'inch', 'ink', 'inn', 'into', 'iron', 'island', 'jam', 'jar', 'jaw', 'jay', 'jeans', 'jeep', 'jet',
  'job', 'jog', 'join', 'joke', 'jolly', 'joy', 'jug', 'juice', 'jump', 'june', 'just', 'keep', 'kept',
  'key', 'kick', 'kid', 'kind', 'king', 'kiss', 'kit', 'kitchen', 'kite', 'kitten', 'knee', 'knew', 'knife',
  'knit', 'knob', 'knock', 'knot', 'know', 'lab', 'lace', 'lad', 'ladder', 'lady', 'lake', 'lamb', 'lamp',
  'land', 'lane', 'lap', 'large', 'last', 'late', 'laugh', 'lava', 'lawn', 'lay', 'lazy', 'lead', 'leaf',
  'leak', 'lean', 'leap', 'learn', 'least', 'leave', 'led', 'left', 'leg', 'lemon', 'lend', 'less', 'let',
  'letter', 'lid', 'lie', 'life', 'lift', 'light', 'like', 'lily', 'limb', 'lime', 'line', 'link', 'lion',
  'lip', 'list', 'lit', 'little', 'live', 'load', 'loaf', 'loan', 'lock', 'log', 'lone', 'long', 'look',
  'loop', 'loose', 'lord', 'lose', 'loss', 'lost', 'lot', 'loud', 'love', 'low', 'luck', 'lump', 'lunch',
  'mad', 'made', 'magic', 'mail', 'main', 'make', 'male', 'mall', 'man', 'mane', 'mango', 'many', 'map',
  'maple', 'march', 'mare', 'mark', 'market', 'marsh', 'mask', 'mast', 'mat', 'match', 'mate', 'math',
  'matter', 'may', 'maze', 'meal', 'mean', 'meat', 'meet', 'melt', 'melon', 'men', 'mend', 'menu', 'mess',
  'met', 'metal', 'mice', 'mid', 'mild', 'mile', 'milk', 'mill', 'mind', 'mine', 'mint', 'miss', 'mist',
  'mitt', 'mix', 'moan', 'moat', 'mob', 'mock', 'mode', 'mold', 'mole', 'mom', 'money', 'monkey', 'month',
  'mood', 'moon', 'mop', 'more', 'morning', 'moss', 'most', 'moth', 'mother', 'motor', 'mound', 'mount',
  'mouse', 'mouth', 'move', 'mow', 'much', 'mud', 'mug', 'mule', 'music', 'must', 'nail', 'name', 'nap',
  'near', 'neat', 'neck', 'need', 'nest', 'net', 'never', 'new', 'news', 'next', 'nice', 'nick', 'night',
  'nine', 'nod', 'noise', 'none', 'noodle', 'noon', 'north', 'nose', 'not', 'note', 'noun', 'now', 'number',
  'nurse', 'nut', 'oak', 'oar', 'oat', 'ocean', 'odd', 'off', 'often', 'oil', 'old', 'olive', 'once', 'one',
  'onion', 'only', 'open', 'orange', 'orbit', 'order', 'other', 'otter', 'our', 'out', 'oval', 'oven', 'over',
  'owl', 'own', 'ox', 'pack', 'pad', 'page', 'paid', 'pail', 'pain', 'paint', 'pair', 'pal', 'pale', 'palm',
  'pan', 'panda', 'pane', 'pants', 'papa', 'paper', 'park', 'part', 'party', 'pass', 'past', 'paste', 'pat',
  'patch', 'path', 'pattern', 'paw', 'pay', 'pea', 'peace', 'peach', 'peak', 'pear', 'pearl', 'pebble',
  'peck', 'peek', 'peel', 'peep', 'peg', 'pen', 'pencil', 'penny', 'people', 'pepper', 'perch', 'person',
  'pest', 'pet', 'petal', 'phone', 'photo', 'piano', 'pick', 'picnic', 'pie', 'piece', 'pig', 'pile', 'pill',
  'pillow', 'pilot', 'pin', 'pinch', 'pine', 'pink', 'pint', 'pipe', 'pit', 'pitch', 'pizza', 'place',
  'plaid', 'plain', 'plan', 'plane', 'planet', 'plank', 'plant', 'plate', 'play', 'plaza', 'please', 'plenty',
  'plot', 'plow', 'plug', 'plum', 'plump', 'plus', 'pocket', 'pod', 'poem', 'poet', 'point', 'poke', 'pole',
  'police', 'polish', 'pond', 'pony', 'pool', 'poor', 'pop', 'porch', 'pork', 'port', 'pose', 'post', 'pot',
  'potato', 'pouch', 'pound', 'pour', 'power', 'pray', 'press', 'pretty', 'price', 'pride', 'prince', 'print',
  'prize', 'proud', 'prune', 'pudding', 'puddle', 'puff', 'pug', 'pull', 'pulp', 'pump', 'punch', 'pup',
  'pupil', 'puppy', 'pure', 'purple', 'purse', 'push', 'put', 'puzzle', 'quack', 'quail', 'queen', 'quick',
  'quiet', 'quilt', 'quit', 'quite', 'quiz', 'rabbit', 'race', 'rack', 'radio', 'radish', 'raft', 'rag',
  'rage', 'raid', 'rail', 'rain', 'raise', 'rake', 'ram', 'ramp', 'ran', 'ranch', 'rang', 'range', 'rank',
  'rap', 'rare', 'rash', 'rat', 'rate', 'rather', 'rattle', 'raw', 'ray', 'reach', 'read', 'ready', 'real',
  'rear', 'reason', 'red', 'reed', 'reef', 'reel', 'rent', 'rest', 'ribbon', 'rice', 'rich', 'rid', 'riddle',
  'ride', 'ridge', 'right', 'rim', 'rind', 'ring', 'ringing', 'rinse', 'rip', 'ripe', 'rise', 'risk', 'river',
  'road', 'roam', 'roar', 'roast', 'rob', 'robe', 'robin', 'robot', 'rock', 'rocket', 'rod', 'rode', 'roll',
  'roof', 'room', 'roost', 'root', 'rope', 'rose', 'rot', 'rough', 'round', 'route', 'row', 'royal', 'rub',
  'ruby', 'rug', 'rule', 'run', 'rung', 'rush', 'rust', 'sack', 'sad', 'saddle', 'safe', 'sag', 'sage',
  'said', 'sail', 'saint', 'salad', 'sale', 'salt', 'same', 'sand', 'sandal', 'sang', 'sank', 'sap', 'sash',
  'sat', 'sauce', 'save', 'saw', 'say', 'scale', 'scar', 'scare', 'scarf', 'scatter', 'scene', 'scent',
  'school', 'scoop', 'scoot', 'scope', 'score', 'scout', 'scrap', 'scrape', 'scratch', 'scream', 'screen',
  'screw', 'scrub', 'sea', 'seal', 'seam', 'search', 'season', 'seat', 'second', 'secret', 'see', 'seed',
  'seek', 'seem', 'seen', 'self', 'sell', 'send', 'sense', 'sent', 'serve', 'server', 'set', 'seven', 'sew',
  'shade', 'shadow', 'shaft', 'shake', 'shall', 'shame', 'shape', 'share', 'shark', 'sharp', 'shave', 'shawl',
  'she', 'shed', 'sheep', 'sheet', 'shelf', 'shell', 'shine', 'shiny', 'ship', 'shirt', 'shock', 'shoe',
  'shook', 'shoot', 'shop', 'shore', 'short', 'shot', 'should', 'shout', 'shove', 'shovel', 'show', 'shower',
  'shred', 'shrimp', 'shrink', 'shrub', 'shrug', 'shut', 'shy', 'sick', 'side', 'sigh', 'sight', 'sign',
  'silk', 'silly', 'silver', 'simple', 'since', 'sing', 'singing', 'sink', 'sip', 'sir', 'sister', 'sit',
  'site', 'sitting', 'six', 'size', 'skate', 'sketch', 'ski', 'skid', 'skill', 'skim', 'skin', 'skip',
  'skirt', 'skunk', 'sky', 'slab', 'slam', 'slant', 'slap', 'slate', 'sled', 'sleek', 'sleep', 'sleet',
  'sleeve', 'slice', 'slick', 'slide', 'slim', 'slime', 'sling', 'slip', 'slit', 'slope', 'slot', 'slow',
  'slug', 'slump', 'smack', 'small', 'smart', 'smash', 'smear', 'smell', 'smile', 'smock', 'smoke', 'smooth',
  'snack', 'snag', 'snail', 'snake', 'snap', 'snare', 'snarl', 'sneak', 'sneeze', 'sniff', 'snip', 'snore',
  'snort', 'snout', 'snow', 'snug', 'soak', 'soap', 'soar', 'sob', 'soccer', 'sock', 'soda', 'sofa', 'soft',
  'soil', 'sold', 'sole', 'solid', 'solve', 'some', 'son', 'song', 'soon', 'soot', 'sore', 'sorry', 'sort',
  'soul', 'sound', 'soup', 'sour', 'south', 'sow', 'space', 'spade', 'span', 'spare', 'spark', 'sparrow',
  'speak', 'spear', 'speck', 'speech', 'speed', 'spell', 'spend', 'spent', 'spice', 'spider', 'spike', 'spill',
  'spin', 'spine', 'spire', 'spit', 'splash', 'split', 'spoil', 'spoke', 'sponge', 'spook', 'spool', 'spoon',
  'sport', 'spot', 'spout', 'spray', 'spread', 'spring', 'sprint', 'sprout', 'spruce', 'spun', 'spur', 'spy',
  'squad', 'square', 'squash', 'squat', 'squeak', 'squeal', 'squeeze', 'squid', 'squint', 'squirm', 'squirt',
  'stab', 'stack', 'staff', 'stage', 'stain', 'stair', 'stake', 'stale', 'stalk', 'stall', 'stamp', 'stand',
  'star', 'starch', 'stare', 'start', 'starve', 'stash', 'state', 'stay', 'steak', 'steal', 'steam', 'steed',
  'steel', 'steep', 'steer', 'stem', 'step', 'stern', 'stew', 'stick', 'sticky', 'stiff', 'still', 'stilt',
  'sting', 'stink', 'stint', 'stir', 'stitch', 'stock', 'stole', 'stomp', 'stone', 'stood', 'stool', 'stoop',
  'stop', 'store', 'stork', 'storm', 'story', 'stout', 'stove', 'stow', 'strap', 'straw', 'stray', 'streak',
  'stream', 'street', 'stress', 'stretch', 'strict', 'stride', 'strike', 'string', 'strip', 'stripe', 'strive',
  'stroke', 'stroll', 'strong', 'struck', 'strum', 'strut', 'stub', 'stuck', 'stud', 'study', 'stuff',
  'stump', 'stun', 'stung', 'stunk', 'stunt', 'style', 'sub', 'such', 'suck', 'sudden', 'suds', 'sugar',
  'suit', 'sulk', 'sum', 'summer', 'sun', 'sung', 'sunk', 'sunny', 'super', 'supper', 'sure', 'surf', 'surge',
  'swab', 'swamp', 'swan', 'swap', 'swarm', 'swat', 'sway', 'swear', 'sweat', 'sweep', 'sweet', 'swell',
  'swept', 'swift', 'swim', 'swine', 'swing', 'swipe', 'swirl', 'swish', 'switch', 'swoop', 'sword', 'swore',
  'sworn', 'swung', 'syrup', 'table', 'tack', 'taco', 'tact', 'tad', 'tag', 'tail', 'take', 'tale', 'talk',
  'tall', 'tame', 'tan', 'tang', 'tank', 'tap', 'tape', 'tar', 'target', 'tart', 'task', 'taste', 'tasty',
  'taught', 'tax', 'taxi', 'tea', 'teach', 'team', 'tear', 'tease', 'teeth', 'tell', 'temp', 'ten', 'tend',
  'tennis', 'tent', 'term', 'test', 'text', 'than', 'thank', 'that', 'thaw', 'the', 'their', 'them', 'theme',
  'then', 'there', 'these', 'they', 'thick', 'thief', 'thigh', 'thin', 'thing', 'think', 'third', 'thirst',
  'this', 'thorn', 'those', 'though', 'thought', 'thread', 'threat', 'three', 'threw', 'thrift', 'thrill',
  'thrive', 'throat', 'throb', 'throne', 'throng', 'throw', 'thrown', 'thrush', 'thrust', 'thud', 'thug',
  'thumb', 'thump', 'thunder', 'thus', 'tick', 'ticket', 'tickle', 'tidal', 'tide', 'tidy', 'tie', 'tiger',
  'tight', 'tile', 'till', 'tilt', 'timber', 'time', 'timid', 'tin', 'tinge', 'tingle', 'tinker', 'tinkle',
  'tint', 'tiny', 'tip', 'tiptoe', 'tire', 'tired', 'title', 'toad', 'toast', 'today', 'toddle', 'toe',
  'toffee', 'together', 'toil', 'token', 'told', 'toll', 'tomato', 'tomb', 'tome', 'tomorrow', 'ton', 'tone',
  'tongs', 'tongue', 'tonic', 'tonight', 'too', 'took', 'tool', 'toot', 'tooth', 'top', 'topic', 'topple',
  'torch', 'tore', 'torn', 'tortoise', 'toss', 'tot', 'total', 'tote', 'touch', 'tough', 'tour', 'tow',
  'toward', 'towel', 'tower', 'town', 'toy', 'trace', 'track', 'tract', 'trade', 'traffic', 'trail', 'train',
  'trait', 'tram', 'tramp', 'trance', 'trap', 'trash', 'travel', 'tray', 'tread', 'treat', 'tree', 'trek',
  'tremble', 'trench', 'trend', 'trial', 'tribe', 'trick', 'trickle', 'tried', 'trifle', 'trim', 'trio',
  'trip', 'triple', 'trod', 'troll', 'troop', 'trophy', 'trot', 'trouble', 'trough', 'trout', 'truce',
  'truck', 'trudge', 'true', 'truly', 'trump', 'trumpet', 'trunk', 'trust', 'truth', 'try', 'tub', 'tube',
  'tuck', 'tuft', 'tug', 'tulip', 'tumble', 'tummy', 'tuna', 'tune', 'tunic', 'tunnel', 'turf', 'turkey',
  'turn', 'turnip', 'turtle', 'tusk', 'tutor', 'tutu', 'tweed', 'tweet', 'twelve', 'twenty', 'twice', 'twig',
  'twilight', 'twin', 'twine', 'twinge', 'twinkle', 'twirl', 'twist', 'twitch', 'two', 'type', 'ugly',
  'umbrella', 'umpire', 'unable', 'uncle', 'under', 'undo', 'unfair', 'unfold', 'unhappy', 'unicorn',
  'uniform', 'union', 'unique', 'unit', 'unite', 'universe', 'unkind', 'unknown', 'unless', 'unlike',
  'unload', 'unlock', 'unpack', 'unplug', 'unsafe', 'untie', 'until', 'unusual', 'unwrap', 'up', 'update',
  'upgrade', 'uphill', 'uphold', 'upon', 'upper', 'upright', 'uproar', 'uproot', 'upset', 'upside',
  'upstairs', 'upward', 'urban', 'urchin', 'urge', 'urgent', 'use', 'used', 'useful', 'user', 'usher',
  'usual', 'utensil', 'utter', 'vacant', 'vacation', 'vacuum', 'vague', 'vain', 'valet', 'valid', 'valley',
  'valor', 'value', 'valve', 'van', 'vane', 'vanish', 'vanity', 'vapor', 'vary', 'vase', 'vast', 'vat',
  'vault', 'veal', 'veer', 'vegan', 'vegetable', 'vehicle', 'veil', 'vein', 'velvet', 'vendor', 'venom',
  'vent', 'venture', 'venue', 'verb', 'verge', 'verify', 'verse', 'version', 'versus', 'very', 'vessel',
  'vest', 'vet', 'veteran', 'vex', 'via', 'vial', 'vibe', 'vibrate', 'vice', 'vicinity', 'victim', 'victor',
  'victory', 'video', 'view', 'vigil', 'vigor', 'viking', 'vile', 'villa', 'village', 'villain', 'vine',
  'vinegar', 'vintage', 'viola', 'violet', 'violin', 'viper', 'viral', 'virtual', 'virtue', 'virus', 'visa',
  'vise', 'visible', 'vision', 'visit', 'visitor', 'visor', 'vista', 'visual', 'vital', 'vitamin', 'vivid',
  'vixen', 'vocal', 'vodka', 'vogue', 'voice', 'void', 'volcano', 'volley', 'volt', 'volume', 'volunteer',
  'vomit', 'voodoo', 'vortex', 'vote', 'voter', 'vouch', 'vow', 'vowel', 'voyage', 'vulture', 'wad',
  'waddle', 'wade', 'wafer', 'waffle', 'waft', 'wag', 'wage', 'wager', 'wagon', 'wail', 'waist', 'wait',
  'waiter', 'waive', 'wake', 'waken', 'walk', 'walker', 'wall', 'wallet', 'wallop', 'wallow', 'walnut',
  'walrus', 'waltz', 'wand', 'wander', 'wane', 'want', 'war', 'ward', 'warden', 'ware', 'warm', 'warmth',
  'warn', 'warp', 'warrant', 'warrior', 'wart', 'wary', 'was', 'wash', 'washer', 'wasp', 'waste', 'watch',
  'water', 'watt', 'wave', 'waver', 'wavy', 'wax', 'way', 'weak', 'weaken', 'wealth', 'wean', 'weapon',
  'wear', 'weary', 'weasel', 'weather', 'weave', 'web', 'wed', 'wedding', 'wedge', 'wee', 'weed', 'week',
  'weekend', 'weekly', 'weep', 'weevil', 'weigh', 'weight', 'weird', 'welcome', 'weld', 'welfare', 'well',
  'welt', 'went', 'wept', 'were', 'west', 'western', 'wet', 'whack', 'whale', 'wharf', 'what', 'wheat',
  'wheel', 'wheeze', 'whelk', 'whelp', 'when', 'whence', 'where', 'whet', 'whether', 'whew', 'whey',
  'which', 'whiff', 'while', 'whim', 'whimper', 'whine', 'whinny', 'whip', 'whir', 'whirl', 'whisk',
  'whisker', 'whiskey', 'whisper', 'whistle', 'whit', 'white', 'whittle', 'whiz', 'who', 'whoa', 'whole',
  'whom', 'whoop', 'whose', 'why', 'wick', 'wicked', 'wicker', 'wicket', 'wide', 'widen', 'widow', 'width',
  'wield', 'wife', 'wig', 'wiggle', 'wild', 'wildebeest', 'wilderness', 'wildlife', 'wile', 'will',
  'willow', 'wilt', 'wily', 'wimp', 'win', 'wince', 'winch', 'wind', 'window', 'windy', 'wine', 'wing',
  'wink', 'winner', 'winnow', 'winter', 'wipe', 'wiper', 'wire', 'wiry', 'wisdom', 'wise', 'wish', 'wisp',
  'wistful', 'wit', 'witch', 'with', 'wither', 'withhold', 'within', 'without', 'witness', 'witty', 'wizard',
  'wobble', 'woe', 'wok', 'woke', 'woken', 'wolf', 'woman', 'womb', 'wombat', 'women', 'won', 'wonder',
  'wont', 'woo', 'wood', 'wooden', 'woodland', 'woodpecker', 'woods', 'woody', 'woof', 'wool', 'woolen',
  'woolly', 'word', 'wordy', 'wore', 'work', 'worker', 'world', 'worm', 'worn', 'worry', 'worse', 'worship',
  'worst', 'worth', 'worthy', 'would', 'wound', 'wove', 'woven', 'wow', 'wrangle', 'wrap', 'wrapper',
  'wrath', 'wreak', 'wreath', 'wreck', 'wren', 'wrench', 'wrest', 'wrestle', 'wretch', 'wriggle', 'wring',
  'wrinkle', 'wrist', 'writ', 'write', 'writer', 'writhe', 'written', 'wrong', 'wrote', 'wrought', 'wrung',
  'wry', 'yacht', 'yak', 'yam', 'yank', 'yap', 'yard', 'yarn', 'yawn', 'yeah', 'year', 'yearn', 'yeast',
  'yell', 'yellow', 'yelp', 'yen', 'yep', 'yes', 'yesterday', 'yet', 'yeti', 'yew', 'yield', 'yip', 'yodel',
  'yoga', 'yogurt', 'yoke', 'yokel', 'yolk', 'yonder', 'you', 'young', 'your', 'yours', 'yourself', 'youth',
  'yowl', 'yuck', 'yule', 'yummy', 'yup', 'zap', 'zeal', 'zealot', 'zebra', 'zero', 'zest', 'zestful',
  'zigzag', 'zilch', 'zinc', 'zing', 'zinnia', 'zip', 'zipper', 'zodiac', 'zombie', 'zone', 'zoo', 'zoom',
]);

const RARE_LETTERS = new Set(['q', 'x', 'z', 'j']);
const UNCOMMON_LETTERS = new Set(['k', 'v', 'w', 'y', 'f', 'h']);
const ADVANCED_SUFFIXES = [
  'ology', 'graphy', 'phobia', 'ization', 'ication', 'escence',
  'itious', 'acious', 'aceous', 'mental', 'ically', 'esque',
  'tion', 'sion', 'ment', 'ance', 'ence', 'ious', 'eous',
];

/**
 * Offline linguistic complexity heuristic (0 = easiest, 10+ = master).
 * Maps words cleanly into 4 vocabulary bands:
 *   Band 0: Class 1 – Class 3 (primary everyday words)
 *   Band 1: Class 5 – Class 8 (middle-school words)
 *   Band 2: Class 10 – Class 12 (senior secondary words)
 *   Band 3: Undergrad – Professor (advanced / rare / long words)
 */
export function classifyWordBand(word: string): 0 | 1 | 2 | 3 {
  if (PRIMARY_CORE_WORDS.has(word) && word.length <= 7) {
    return 0;
  }

  let score = Math.max(0, (word.length - 3) * 1.15);
  let consecutiveConsonants = 0;

  for (let i = 0; i < word.length; i += 1) {
    const ch = word[i];
    if (RARE_LETTERS.has(ch)) {
      score += 2.2;
    } else if (UNCOMMON_LETTERS.has(ch)) {
      score += 0.5;
    }

    if ('aeiou'.includes(ch)) {
      consecutiveConsonants = 0;
    } else {
      consecutiveConsonants += 1;
      if (consecutiveConsonants >= 3) {
        score += 1.2;
      }
    }
  }

  for (const suffix of ADVANCED_SUFFIXES) {
    if (word.length > suffix.length + 2 && word.endsWith(suffix)) {
      score += 1.6;
      break;
    }
  }

  if (word.length <= 5 && score <= 2.8) return 0;
  if (word.length <= 7 && score <= 5.4) return 1;
  if (word.length <= 10 && score <= 8.5) return 2;
  return 3;
}

type BotLexiconIndex = {
  bands: [string[], string[], string[], string[]];
  all: string[];
};

const lexiconIndexCache = new WeakMap<ReadonlySet<string>, BotLexiconIndex>();

function getLexiconIndex(dictionary: ReadonlySet<string>): BotLexiconIndex {
  let cached = lexiconIndexCache.get(dictionary);
  if (cached) return cached;

  const bands: [string[], string[], string[], string[]] = [[], [], [], []];
  const all: string[] = [];

  for (const word of dictionary) {
    all.push(word);
    const band = classifyWordBand(word);
    bands[band].push(word);
  }

  cached = { bands, all };
  lexiconIndexCache.set(dictionary, cached);
  return cached;
}

function matchesConstraints(
  word: string,
  syllable: string,
  usedWords: ReadonlySet<string>,
  rules?: WordValidationRules,
): boolean {
  if (usedWords.has(word) || !word.includes(syllable)) {
    return false;
  }

  const minLen = Math.max(3, rules?.minWordLength ?? 3);
  if (word.length < minLen) {
    return false;
  }

  const constraint = rules?.wordConstraint ?? 'none';
  const prev = rules?.previousWord ?? null;

  if (constraint === 'no-repeat-starter' && prev && prev.length > 0) {
    if (word[0] === prev[0]) return false;
  } else if (constraint === 'chain-last-letter' && prev && prev.length > 0) {
    if (word[0] !== prev[prev.length - 1]) return false;
  } else if (constraint === 'no-double-letters') {
    for (let i = 1; i < word.length; i += 1) {
      if (word[i] === word[i - 1]) return false;
    }
  } else if (constraint === 'min-3-vowels') {
    let vowels = 0;
    for (let i = 0; i < word.length; i += 1) {
      if ('aeiouy'.includes(word[i])) vowels += 1;
    }
    if (vowels < 3) return false;
  } else if (constraint === 'edge-match') {
    if (word.length < 2 || word[0] !== word[word.length - 1]) return false;
  }

  return true;
}

function searchBucket(
  bucket: string[],
  syllable: string,
  usedWords: ReadonlySet<string>,
  rules: WordValidationRules | undefined,
  maxWordLen: number,
  preferLongWords: boolean,
  random: RandomSource,
): string | null {
  const total = bucket.length;
  if (total === 0) return null;

  const start = Math.floor(random() * total);
  let bestCandidate: string | null = null;
  let inspectedMatches = 0;
  const maxMatchesToCompare = preferLongWords ? 8 : 1;

  for (let offset = 0; offset < total; offset += 1) {
    const candidate = bucket[(start + offset) % total];
    if (candidate.length > maxWordLen) continue;
    if (!matchesConstraints(candidate, syllable, usedWords, rules)) continue;

    if (!preferLongWords) {
      return candidate;
    }

    if (bestCandidate === null || candidate.length > bestCandidate.length) {
      bestCandidate = candidate;
    }
    inspectedMatches += 1;
    if (inspectedMatches >= maxMatchesToCompare && bestCandidate.length >= 8) {
      return bestCandidate;
    }
  }

  return bestCandidate;
}

/**
 * Picks a valid word matching the bot's education standard & room constraints.
 * 100% offline deterministic search over the server's dictionary.
 */
export function pickBotWordForTier(
  dictionary: ReadonlySet<string>,
  syllable: string,
  usedWords: ReadonlySet<string>,
  tierId: BotTierId | undefined,
  rules: WordValidationRules | undefined,
  random: RandomSource,
  liveRating?: number,
): string | null {
  // Small fixture dictionaries (tests): linear scan
  if (dictionary.size <= 500) {
    for (const candidate of dictionary) {
      if (matchesConstraints(candidate, syllable, usedWords, rules)) {
        return candidate;
      }
    }
    return null;
  }

  const profile = effectiveProfileForRating(tierId, liveRating);
  const index = getLexiconIndex(dictionary);

  // Order bands starting at preferredBand, then lower bands, then allowed higher bands,
  // with occasional organic variance near the selected tier
  const searchOrder: (0 | 1 | 2 | 3)[] = [];
  searchOrder.push(profile.preferredBand);
  for (let b = profile.preferredBand - 1; b >= 0; b -= 1) {
    searchOrder.push(b as 0 | 1 | 2 | 3);
  }
  for (let b = profile.preferredBand + 1; b <= profile.maxBand; b += 1) {
    searchOrder.push(b as 0 | 1 | 2 | 3);
  }

  for (const band of searchOrder) {
    const pick = searchBucket(
      index.bands[band],
      syllable,
      usedWords,
      rules,
      profile.maxWordLen,
      profile.preferLongWords,
      random,
    );
    if (pick !== null) return pick;
  }

  if (profile.maxBand < 3) {
    const stretchChance = profile.tier.level >= 4 ? 0.65 : 0.25;
    if (random() < stretchChance) {
      const nextBand = Math.min(3, profile.maxBand + 1) as 0 | 1 | 2 | 3;
      const stretched = searchBucket(
        index.bands[nextBand],
        syllable,
        usedWords,
        rules,
        profile.maxWordLen + 3,
        false,
        random,
      );
      if (stretched !== null) return stretched;
    }
  }

  return null;
}

export function computeTieredBotDelayMs(
  tierId: BotTierId | undefined,
  remainingFuseMs: number,
  random: RandomSource,
  liveRating?: number,
): number {
  const profile = effectiveProfileForRating(tierId, liveRating);
  const safeRemaining = Math.max(900, remainingFuseMs);

  if (random() < profile.stumbleChance) {
    return safeRemaining + 600;
  }

  const span = Math.max(200, profile.maxDelayMs - profile.minDelayMs);
  const desired = profile.minDelayMs + Math.floor(random() * span);
  const maxSafe = Math.max(700, Math.floor(safeRemaining * 0.78));
  return Math.min(desired, maxSafe);
}

export function chooseBotTargetId(
  tierId: BotTierId | undefined,
  clockwiseTargets: readonly { id: string; lives: number; score: number }[],
  random: RandomSource,
  liveRating?: number,
): string | null {
  if (clockwiseTargets.length === 0) return null;
  if (clockwiseTargets.length === 1) return clockwiseTargets[0].id;

  const profile = effectiveProfileForRating(tierId, liveRating);
  if (random() < profile.tacticalTargeting) {
    const sorted = [...clockwiseTargets].sort((a, b) => {
      if (a.lives !== b.lives) return a.lives - b.lives;
      return b.score - a.score;
    });
    return sorted[0].id;
  }

  // Standard pass follows clockwise seat rotation
  return clockwiseTargets[0].id;
}
