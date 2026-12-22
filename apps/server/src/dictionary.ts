import { createRequire } from 'node:module';
import type { MatchDifficulty, SyllableDifficulty } from '@fuseword/protocol';

/**
 * Server-side dictionary & syllable providers.
 *
 * `TEST_DICTIONARY` and `TEST_SYLLABLES` are retained as deterministic fixtures
 * for unit/integration tests, while `ENGLISH_DICTIONARY` and `createGameSyllableSource`
 * power live gameplay with ~275k English words and balanced 2–3 letter syllables.
 */

const WORDS_BY_SYLLABLE: Record<string, string[]> = {
  ing: ['singing', 'ringing', 'bringing', 'sitting', 'getting', 'string', 'spring'],
  at: ['catalog', 'attack', 'battle', 'cattle', 'matter', 'pattern', 'scatter'],
  an: ['candle', 'handle', 'mango', 'banana', 'animal', 'canvas', 'sandal'],
  er: ['winter', 'summer', 'server', 'number', 'finger', 'banner', 'dinner'],
  est: ['forest', 'honest', 'modest', 'earnest', 'harvest', 'zestful', 'protest'],
  in: ['within', 'begin', 'dinner', 'winter', 'silver', 'kitchen', 'morning'],
  on: ['button', 'cotton', 'season', 'person', 'ribbon', 'common', 'canyon'],
  ar: ['garden', 'market', 'tarred', 'caring', 'sparrow', 'harbor', 'margin'],
};

export const TEST_DICTIONARY: ReadonlySet<string> = new Set(
  Object.values(WORDS_BY_SYLLABLE).flat(),
);

export const TEST_SYLLABLES: readonly string[] = Object.keys(WORDS_BY_SYLLABLE);

export const EASY_SYLLABLES: readonly string[] = [
  'at', 'an', 'in', 'on', 'ar', 'er', 'or', 'al', 'en', 'st',
  'ch', 'sh', 'th', 're', 'de', 'un', 'ing', 'and', 'all', 'ell',
  'ill', 'old', 'out', 'ear', 'air', 'ack', 'ock', 'man', 'art', 'day',
  'car', 'est', 'end', 'ind', 'ent', 'ant', 'ate', 'ite', 'ice', 'one',
  'use', 'eye', 'act', 'age', 'arm', 'ash', 'ask', 'bad', 'bag', 'bar',
  'bat', 'bed', 'big', 'bit', 'box', 'boy', 'bus', 'but', 'can', 'cat',
  'cap', 'cow', 'cup', 'cut', 'dam', 'dog', 'dry', 'eat', 'egg', 'fan',
  'far', 'fat', 'fit', 'fly', 'for', 'fox', 'fun', 'fur', 'gap', 'gas',
  'get', 'god', 'gun', 'gut', 'guy', 'had', 'has', 'hat', 'hen', 'her',
  'him', 'his', 'hit', 'hop', 'hot', 'how', 'ink', 'inn', 'jar', 'jaw',
  'job', 'joy', 'key', 'kid', 'kit', 'lab', 'lap', 'law', 'lay', 'leg',
  'let', 'lid', 'lie', 'lip', 'log', 'lot', 'low', 'mad', 'map', 'mat',
  'may', 'men', 'mix', 'mud', 'mug', 'net', 'new', 'nod', 'not', 'now',
  'nut', 'oar', 'odd', 'off', 'oil', 'owl', 'own', 'pad', 'pan', 'pat',
  'paw', 'pay', 'peg', 'pen', 'pet', 'pie', 'pig', 'pin', 'pit', 'pod',
  'pop', 'pot', 'rag', 'ram', 'ran', 'rap', 'rat', 'raw', 'ray', 'red',
  'rib', 'rid', 'rim', 'rip', 'rod', 'rot', 'row', 'rub', 'rug', 'run',
  'rut', 'sad', 'sap', 'sat', 'saw', 'say', 'sea', 'see', 'set', 'sew',
  'she', 'shy', 'sin', 'sip', 'sir', 'sit', 'six', 'ski', 'sky', 'son',
  'spy', 'sub', 'sun', 'tag', 'tan', 'tap', 'tar', 'tax', 'tea', 'ten',
  'the', 'tie', 'tin', 'tip', 'toe', 'ton', 'too', 'top', 'tow', 'toy',
  'try', 'tub', 'two', 'van', 'vet', 'war', 'way', 'web', 'wet', 'who',
  'wig', 'win', 'wit', 'yes', 'yet', 'you',
];

export const GAME_SYLLABLES: readonly string[] = [
  'ing', 'at', 'an', 'er', 'est', 'in', 'on', 'ar', 'or', 'al',
  'en', 'st', 'tr', 'ch', 'sh', 'th', 'pr', 'pl', 'br', 'cr',
  'dr', 'gr', 'sp', 'cl', 'fl', 'bl', 're', 'de', 'un', 'con',
  'pro', 'ter', 'ent', 'ion', 'ble', 'ate', 'ine', 'ore', 'ove', 'age',
  'ive', 'ous', 'ful', 'ess', 'ant', 'and', 'end', 'ind', 'old', 'out',
  'air', 'ear', 'ack', 'ock', 'ell', 'ill', 'all', 'str', 'ver', 'man',
  'art', 'igh', 'par', 'com', 'act', 'amp', 'ang', 'ank', 'apt', 'arc',
  'ark', 'arm', 'ash', 'asp', 'ast', 'ave', 'awn', 'ban', 'bar', 'bat',
  'bed', 'bel', 'ben', 'ber', 'bet', 'bin', 'bit', 'bla', 'bli', 'blo',
  'blu', 'boa', 'bon', 'boo', 'bor', 'bot', 'box', 'bra', 'bre', 'bri',
  'bro', 'bru', 'bum', 'bur', 'bus', 'but', 'cal', 'cam', 'can', 'cap',
  'car', 'cas', 'cat', 'cha', 'che', 'chi', 'cho', 'chu', 'cla', 'cle',
  'cli', 'clo', 'clu', 'col', 'cop', 'cor', 'cot', 'cou', 'cra', 'cre',
  'cri', 'cro', 'cru', 'cur', 'cus', 'cut', 'dam', 'dan', 'dar', 'dat',
  'day', 'dea', 'del', 'den', 'der', 'des', 'dia', 'dim', 'din', 'dip',
  'dir', 'dis', 'doc', 'don', 'dor', 'dot', 'dra', 'dre', 'dri', 'dro',
  'dru', 'duc', 'dun', 'dur', 'eas', 'eat', 'ect', 'ede', 'elm', 'elp',
  'elt', 'emb', 'emp', 'eng', 'enl', 'ens', 'epa', 'era', 'ere', 'ern',
  'ero', 'ers', 'ert', 'ery', 'ese', 'eta', 'ete', 'eth', 'ett', 'eve',
  'exc', 'exp', 'ext', 'fan', 'far', 'fat', 'fen', 'fer', 'fet', 'fil',
  'fin', 'fir', 'fit', 'fla', 'fle', 'fli', 'flo', 'flu', 'fon', 'foo',
  'for', 'fra', 'fre', 'fri', 'fro', 'fru', 'fun', 'fur', 'gal', 'gam',
  'gan', 'gar', 'gas', 'gat', 'gen', 'ger', 'get', 'gin', 'gir', 'git',
  'gla', 'gle', 'gli', 'glo', 'glu', 'gon', 'goo', 'gor', 'got', 'gra',
  'gre', 'gri', 'gro', 'gru', 'gun', 'gut', 'had', 'hal', 'ham', 'han',
  'hap', 'har', 'has', 'hat', 'hea', 'hed', 'hel', 'hem', 'hen', 'her',
  'hes', 'het', 'hin', 'hip', 'hir', 'hit', 'hoa', 'hol', 'hom', 'hon',
  'hoo', 'hop', 'hor', 'hot', 'how', 'hub', 'hug', 'hum', 'hun', 'hut',
  'ice', 'ick', 'ide', 'ier', 'ies', 'ife', 'ift', 'ign', 'ike', 'ild',
  'ile', 'ilk', 'ilt', 'ima', 'ime', 'ina', 'inc', 'ink', 'inn', 'int',
  'ior', 'iot', 'ire', 'irk', 'ish', 'isk', 'ism', 'ist', 'ite', 'ith',
  'ity', 'ize', 'kin', 'lab', 'lac', 'lad', 'lag', 'lak', 'lam', 'lan',
  'lap', 'lar', 'las', 'lat', 'lav', 'law', 'lay', 'lea', 'led', 'lee',
  'leg', 'lem', 'len', 'leo', 'lep', 'les', 'let', 'lev', 'lib', 'lic',
  'lid', 'lie', 'lig', 'lik', 'lim', 'lin', 'lio', 'lip', 'lis', 'lit',
  'liv', 'loa', 'lob', 'loc', 'lod', 'log', 'lon', 'loo', 'lop', 'lor',
  'los', 'lot', 'lou', 'lov', 'low', 'loy', 'lub', 'luc', 'lud', 'lum',
  'lun', 'lup', 'lur', 'lus', 'lut', 'lux', 'mac', 'mad', 'mag', 'mai',
  'mak', 'mal', 'mam', 'map', 'mar', 'mas', 'mat', 'max', 'may', 'mea',
  'med', 'mee', 'mel', 'mem', 'men', 'mer', 'mes', 'met', 'mic', 'mid',
  'mil', 'min', 'mir', 'mit', 'mix', 'mob', 'mod', 'mol', 'mom', 'mon',
  'moo', 'mop', 'mor', 'mos', 'mot', 'mou', 'mov', 'mow', 'mud', 'mug',
  'mul', 'mum', 'mun', 'mur', 'mus', 'mut', 'nag', 'nam', 'nap', 'nar',
  'nas', 'nat', 'nav', 'nea', 'ned', 'nee', 'nel', 'nem', 'ner', 'nes',
  'net', 'new', 'nib', 'nic', 'nid', 'nie', 'nil', 'nim', 'nin', 'nip',
  'nit', 'nix', 'nob', 'nod', 'nom', 'non', 'noo', 'nop', 'nor', 'nos',
  'not', 'nov', 'now', 'nub', 'num', 'nun', 'nut', 'oad', 'oak', 'oal',
  'oam', 'oar', 'oas', 'oat', 'obe', 'obi', 'obl', 'odd', 'ode', 'off',
  'oft', 'oil', 'oin', 'oir', 'oke', 'ola', 'ole', 'oli', 'oll', 'olt',
  'oma', 'omb', 'ome', 'omp', 'ona', 'ond', 'one', 'ong', 'oni', 'onk',
  'ons', 'ont', 'ook', 'ool', 'oom', 'oon', 'oop', 'oor', 'oot', 'ope',
  'opt', 'ora', 'orb', 'orc', 'ord', 'orf', 'org', 'ori', 'ork', 'orm',
  'orn', 'ors', 'ort', 'ory', 'ose', 'osh', 'osi', 'osp', 'oss', 'ost',
  'ote', 'oth', 'ots', 'ott', 'ouc', 'oud', 'oug', 'oul', 'oun', 'oup',
  'our', 'ova', 'ovi', 'owe', 'owl', 'own', 'ows', 'pad', 'pag', 'pai',
  'pak', 'pal', 'pan', 'pap', 'pas', 'pat', 'pau', 'pav', 'paw', 'pay',
  'pea', 'pec', 'ped', 'pee', 'peg', 'pel', 'pen', 'pep', 'per', 'pes',
  'pet', 'pew', 'pha', 'phe', 'phi', 'pho', 'pia', 'pic', 'pie', 'pig',
  'pil', 'pin', 'pip', 'pir', 'pit', 'pla', 'ple', 'pli', 'plo', 'plu',
  'ply', 'poa', 'poc', 'pod', 'poe', 'poi', 'pok', 'pol', 'pom', 'pon',
  'poo', 'pop', 'por', 'pos', 'pot', 'pou', 'pow', 'pox', 'pra',
  'pre', 'pri', 'pro', 'pru', 'pry', 'pub', 'pud', 'puf', 'pug', 'pul',
  'pum', 'pun', 'pup', 'pur', 'pus', 'put', 'rad', 'rag', 'rai', 'rak',
  'ram', 'ran', 'rap', 'rar', 'ras', 'rat', 'rav', 'raw', 'ray', 'rea',
  'reb', 'rec', 'red', 'ree', 'ref', 'reg', 'rei', 'rel', 'rem', 'ren',
  'rep', 'res', 'ret', 'rev', 'rew', 'rha', 'rhe', 'rho', 'ria', 'rib',
  'ric', 'rid', 'rie', 'rif', 'rig', 'rim', 'rin', 'rio', 'rip', 'ris',
  'rit', 'riv', 'roa', 'rob', 'roc', 'rod', 'roe', 'rog', 'roi', 'rok',
  'rol', 'rom', 'ron', 'roo', 'rop', 'ror', 'ros', 'rot', 'rou', 'rov',
  'row', 'roy', 'rub', 'ruc', 'rud', 'rue', 'ruf', 'rug', 'rui', 'rul',
  'rum', 'run', 'rup', 'rus', 'rut', 'rya', 'rye', 'sab', 'sac', 'sad',
  'saf', 'sag', 'sai', 'sak', 'sal', 'sam', 'san', 'sap', 'sar', 'sas',
  'sat', 'sau', 'sav', 'saw', 'say', 'sca', 'sco', 'scr', 'scu', 'sea',
  'sec', 'sed', 'see', 'seg', 'sel', 'sem', 'sen', 'sep', 'ser', 'ses',
  'set', 'sev', 'sew', 'sha', 'she', 'shi', 'sho', 'shr', 'shu', 'shy',
  'sia', 'sib', 'sic', 'sid', 'sie', 'sif', 'sig', 'sil', 'sim',
  'sin', 'sip', 'sir', 'sis', 'sit', 'six', 'siz', 'ska', 'ske', 'ski',
  'sko', 'sku', 'sky', 'sla', 'sle', 'sli', 'slo', 'slu', 'sly', 'sma',
  'sme', 'smi', 'smo', 'smu', 'sna', 'sne', 'sni', 'sno', 'snu', 'soa',
  'sob', 'soc', 'sod', 'soe', 'sof', 'sog', 'soi', 'sol', 'som', 'son',
  'soo', 'sop', 'sor', 'sos', 'sot', 'sou', 'sov', 'sow', 'spa', 'spe',
  'spi', 'spo', 'spr', 'spu', 'spy', 'squ', 'sta', 'ste', 'sti', 'sto',
  'str', 'stu', 'sty', 'sua', 'sub', 'suc', 'sud', 'sue', 'suf', 'sug',
  'sui', 'sul', 'sum', 'sun', 'sup', 'sur', 'sus', 'sut', 'swa', 'swe',
  'swi', 'swo', 'tab', 'tac', 'tad', 'tag', 'tai', 'tak', 'tal', 'tam',
  'tan', 'tap', 'tar', 'tas', 'tat', 'tau', 'tav', 'taw', 'tax', 'tea',
  'tec', 'ted', 'tee', 'teg', 'tel', 'tem', 'ten', 'tep', 'ter', 'tes',
  'tet', 'tew', 'tha', 'the', 'thi', 'tho', 'thr', 'thu', 'thy', 'tia',
  'tib', 'tic', 'tid', 'tie', 'tif', 'tig', 'tik', 'til', 'tim', 'tin',
  'tip', 'tir', 'tis', 'tit', 'toa', 'tob', 'toc', 'tod', 'toe', 'tog',
  'toi', 'tok', 'tol', 'tom', 'ton', 'too', 'top', 'tor', 'tos', 'tot',
  'tou', 'tov', 'tow', 'tox', 'toy', 'tra', 'tre', 'tri', 'tro', 'tru',
  'try', 'tsa', 'tsh', 'tsi', 'tso', 'tsu', 'tua', 'tub', 'tuc', 'tud',
  'tue', 'tuf', 'tui', 'tul', 'tum', 'tun', 'tup', 'tur', 'tus', 'tut',
  'twa', 'twe', 'twi', 'two', 'tyi', 'tyl', 'tym', 'typ', 'tyr',
];

export const HARD_SYLLABLES: readonly string[] = [
  'str', 'scr', 'spl', 'thr', 'chr', 'phr', 'qu', 'zy', 'xy', 'ph',
  'gh', 'kn', 'wr', 'gn', 'pt', 'ct', 'ous', 'ive', 'ion', 'ble',
  'tio', 'que', 'nce', 'rth', 'lph', 'mpt', 'nct', 'dge', 'tch', 'igh',
  'eak', 'awk', 'ool', 'eem', 'oon', 'urn', 'irk', 'orb', 'ult', 'sph',
  'sch', 'squ', 'rch', 'lch', 'nch', 'lth', 'rve', 'lve', 'mbe', 'dth',
  'mst', 'nst', 'rst', 'lst', 'fts', 'pts', 'cts', 'nts', 'rts', 'lts',
  'sts', 'cks', 'sks', 'lks', 'rks', 'nks', 'ths', 'phs', 'ghs', 'chs',
  'tz', 'xc', 'xp', 'xt', 'kh', 'dh', 'bh', 'chl', 'psh', 'dw', 'tw',
  'sw', 'sn', 'sm', 'sk', 'sc', 'sl', 'sp', 'sq', 'st', 'bl', 'br',
  'cl', 'cr', 'dr', 'fl', 'fr', 'gl', 'gr', 'pl', 'pr', 'tr', 'vr',
  'ps', 'ts', 'ft', 'mp', 'nd', 'nk', 'nt', 'lk', 'lm', 'lp', 'lt',
  'abj', 'aby', 'acq', 'acy', 'adj', 'adl', 'adm', 'adn', 'aer', 'aet',
  'afl', 'afr', 'agg', 'agr', 'aik', 'aim', 'air', 'ais', 'ait', 'aj',
  'ak', 'alb', 'alc', 'ald', 'ale', 'alf', 'alg', 'ali', 'alk', 'all',
];

export const PREFIX_SYLLABLES: readonly string[] = [
  'pre', 'sub', 'pro', 'con', 'dis', 'mis', 'out', 'mid', 'non', 'tri',
  'uni', 'sur', 'mal', 'pan', 'bio', 'geo', 'neo', 'dia', 'epi', 'syn',
  'sym', 'hyp', 'for', 'per', 'tra', 'com', 'col', 'cor', 'ant', 'apo',
  'aut', 'ben', 'cat', 'cir', 'cis', 'coo', 'dec', 'dem', 'dys', 'ect',
  'exo', 'ext', 'hem', 'het', 'hom', 'hyd', 'ign', 'iso', 'mac', 'mag',
  'met', 'mon', 'mul', 'omn', 'par', 'pol', 'pos', 'pse', 'qua', 'qui',
  'rad', 'ret', 'sem', 'ste', 'tel', 'ult',
];

export const ENDING_SYLLABLES: readonly string[] = [
  'ing', 'est', 'ant', 'ent', 'ary', 'ory', 'ity', 'age', 'ure', 'ify',
  'ist', 'ism', 'ate', 'dom', 'ery', 'kin', 'ish', 'ive', 'ous', 'ful',
  'ess', 'ble', 'ion', 'tio', 'ize', 'ise', 'oid', 'ite', 'ose', 'ide',
  'ian', 'eer', 'ial', 'ier', 'ile', 'ine', 'let', 'man', 'men', 'mer',
  'ner', 'nis', 'ric', 'rix', 'son', 'ton', 'try', 'tue', 'ude', 'ule',
  'ury', 'ute', 'ard', 'ite', 'one', 'ard', 'ier', 'ous', 'ive', 'ish',
];

export const RARE_BLITZ_SYLLABLES: readonly string[] = [
  'qu', 'ex', 'ox', 'ax', 'ix', 'za', 'zo', 'zi', 'ka', 'ke',
  'ki', 'ko', 'ja', 'je', 'jo', 'ju', 'va', 've', 'vi', 'vo',
  'wa', 'we', 'wi', 'wo', 'ya', 'ye', 'yo', 'ph', 'gh', 'kn',
  'wr', 'zy', 'xy', 'que', 'qui', 'quo', 'qua', 'zen', 'zip',
  'zoo', 'axe', 'box', 'fox', 'fix', 'hex', 'lux', 'mix', 'max', 'sax',
  'tax', 'vex', 'wax', 'jab', 'jag', 'jam', 'jar', 'jaw', 'jay', 'jet',
  'jig', 'job', 'joy', 'jug', 'jut', 'kid', 'kin', 'kit',
  'van', 'vat', 'vet', 'via', 'vie', 'vig', 'vis', 'vow',
];

export const LONG_CHUNK_SYLLABLES: readonly string[] = [
  'igh', 'tch', 'str', 'scr', 'spl', 'thr', 'chr', 'sph', 'sch', 'que',
  'dge', 'lph', 'mpt', 'nct', 'rth', 'lth', 'rch', 'nch', 'rve', 'lve',
  'mbe', 'squ', 'all', 'ill', 'ell', 'ull', 'ack', 'ock', 'ick', 'eck',
  'uck', 'ang', 'ong', 'ing', 'ung', 'eng', 'ank', 'onk', 'ink', 'unk',
  'enk', 'ash', 'osh', 'ish', 'ush', 'esh', 'ast', 'ost', 'ist', 'ust',
  'est', 'ond', 'und', 'ind', 'end', 'and', 'old', 'eld', 'ild', 'ard',
  'ord', 'urn', 'orn', 'ern', 'arn', 'ark', 'ork', 'erk', 'irk', 'ort',
];

export const STANDARD_MIX_SYLLABLES: readonly string[] = Array.from(
  new Set([
    ...EASY_SYLLABLES,
    ...GAME_SYLLABLES,
    ...PREFIX_SYLLABLES,
    ...ENDING_SYLLABLES,
  ]),
);

export const HARD_MIX_SYLLABLES: readonly string[] = Array.from(
  new Set([
    ...HARD_SYLLABLES,
    ...RARE_BLITZ_SYLLABLES,
    ...LONG_CHUNK_SYLLABLES,
  ]),
);

export const RANDOM_SYLLABLES: readonly string[] = Array.from(
  new Set([
    ...EASY_SYLLABLES,
    ...GAME_SYLLABLES,
    ...HARD_SYLLABLES,
    ...PREFIX_SYLLABLES,
    ...ENDING_SYLLABLES,
    ...RARE_BLITZ_SYLLABLES,
    ...LONG_CHUNK_SYLLABLES,
  ]),
);

export function syllablesForDifficulty(
  difficulty: SyllableDifficulty,
): readonly string[] {
  switch (difficulty) {
    case 'easy':
      return EASY_SYLLABLES;
    case 'hard':
      return HARD_MIX_SYLLABLES;
    case 'prefixes':
      return PREFIX_SYLLABLES;
    case 'endings':
      return ENDING_SYLLABLES;
    case 'rare-blitz':
      return RARE_BLITZ_SYLLABLES;
    case 'long-chunks':
      return LONG_CHUNK_SYLLABLES;
    case 'random':
      return RANDOM_SYLLABLES;
    case 'standard':
    default:
      return STANDARD_MIX_SYLLABLES;
  }
}

export function resolveSyllablesForMatch(
  matchDifficulty: MatchDifficulty | undefined,
  syllableDifficulty: SyllableDifficulty,
): readonly string[] {
  // Respect specialized syllable themes explicitly chosen by host
  if (
    syllableDifficulty === 'prefixes' ||
    syllableDifficulty === 'endings' ||
    syllableDifficulty === 'rare-blitz' ||
    syllableDifficulty === 'long-chunks'
  ) {
    return syllablesForDifficulty(syllableDifficulty);
  }
  const effective: MatchDifficulty = matchDifficulty ?? 'standard';
  if (effective === 'random' || syllableDifficulty === 'random') {
    return RANDOM_SYLLABLES;
  }
  if (effective === 'hard') {
    return HARD_MIX_SYLLABLES;
  }
  if (effective === 'easy') {
    return EASY_SYLLABLES;
  }
  // Standard uses full enriched randomized mix (Easy + Balanced + Prefixes + Suffixes)
  return syllablesForDifficulty(syllableDifficulty === 'standard' ? 'standard' : syllableDifficulty);
}

const require = createRequire(import.meta.url);

let cachedEnglishDictionary: ReadonlySet<string> | null = null;

export function loadEnglishDictionary(): ReadonlySet<string> {
  if (cachedEnglishDictionary) return cachedEnglishDictionary;

  const set = new Set<string>(TEST_DICTIONARY);
  try {
    const rawWords = require('an-array-of-english-words') as unknown;
    if (Array.isArray(rawWords)) {
      for (const entry of rawWords) {
        if (typeof entry !== 'string') continue;
        const word = entry.toLowerCase();
        if (word.length >= 3 && word.length <= 24 && /^[a-z]+$/.test(word)) {
          set.add(word);
        }
      }
    }
  } catch (error) {
    console.warn('[fuseword] failed to load English word list, falling back to fixture dictionary:', error);
  }

  cachedEnglishDictionary = set;
  return set;
}

export function createSyllableSource(
  syllables: readonly string[] = TEST_SYLLABLES,
): () => string {
  let index = 0;
  let previous: string | null = null;

  return () => {
    let candidate = syllables[index % syllables.length];
    index += 1;
    if (candidate === previous && syllables.length > 1) {
      candidate = syllables[index % syllables.length];
      index += 1;
    }
    previous = candidate;
    return candidate;
  };
}

export function createGameSyllableSource(
  syllables: readonly string[] = GAME_SYLLABLES,
  random: () => number = Math.random,
): () => string {
  const pool = Array.from(new Set(syllables));
  if (pool.length === 0) return () => 'ing';

  // Keep a sliding window of recent history (up to 45% of pool, max 64)
  const maxHistory = Math.max(3, Math.min(64, Math.floor(pool.length * 0.45)));
  const recentHistory: string[] = [];
  let bag: string[] = [];

  function shuffle(arr: string[]): string[] {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function refill(): void {
    const historySet = new Set(recentHistory);
    const fresh: string[] = [];
    const recent: string[] = [];

    for (const s of pool) {
      if (historySet.has(s)) {
        recent.push(s);
      } else {
        fresh.push(s);
      }
    }

    const shuffledFresh = shuffle(fresh);
    const shuffledRecent = shuffle(recent);

    // Place recently issued syllables at the bottom of the bag (popped last)
    // and fresh unused syllables at the top of the bag (popped first).
    bag = [...shuffledRecent, ...shuffledFresh];

    // Guarantee the very next popped element does not match the last issued syllable
    if (bag.length > 1 && recentHistory.length > 0) {
      const lastIssued = recentHistory[recentHistory.length - 1];
      if (bag[bag.length - 1] === lastIssued) {
        const swapIdx = Math.floor(random() * (bag.length - 1));
        const tmp = bag[bag.length - 1];
        bag[bag.length - 1] = bag[swapIdx];
        bag[swapIdx] = tmp;
      }
    }
  }

  return () => {
    if (bag.length === 0) {
      refill();
    }
    const next = bag.pop() ?? pool[0];
    recentHistory.push(next);
    if (recentHistory.length > maxHistory) {
      recentHistory.shift();
    }
    return next;
  };
}
