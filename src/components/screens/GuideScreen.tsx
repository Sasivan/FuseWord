import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  Clock,
  Crown,
  Flame,
  Heart,
  Infinity as InfinityIcon,
  Layers,
  Play,
  RotateCw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Target,
  Users,
  Zap,
} from 'lucide-react';

type GuideScreenProps = {
  onBack: () => void;
  onPlay: () => void;
};

type WalkStepId = 'spot' | 'match' | 'fuse' | 'survive';
type FieldCategory = 'all' | 'words' | 'pace' | 'table';

type WalkStep = {
  id: WalkStepId;
  num: string;
  title: string;
  summary: string;
};

const WALK_STEPS: readonly WalkStep[] = [
  {
    id: 'spot',
    num: '01',
    title: 'Spot the syllable',
    summary: 'The center bomb flashes a 2- or 3-letter fragment that your word must contain anywhere inside it.',
  },
  {
    id: 'match',
    num: '02',
    title: 'Type & pass clockwise',
    summary: 'Submit any valid dictionary word with that fragment. Used words lock for the rest of the match.',
  },
  {
    id: 'fuse',
    num: '03',
    title: 'Beat the hidden fuse',
    summary: 'Every fuse has a secret random duration. Hold it too long and the blast costs you one life.',
  },
  {
    id: 'survive',
    num: '04',
    title: 'Outlast the table',
    summary: 'Earn bonus score for long or rare-letter words, trigger Life Regain rules, and stay the last player standing.',
  },
];

const DEMO_WORD_EXAMPLES = [
  { syl: 'STR', before: 'AB', hit: 'STR', after: 'ACT' },
  { syl: 'ING', before: 'FL', hit: 'ING', after: '' },
  { syl: 'PRO', before: '', hit: 'PRO', after: 'JECT' },
  { syl: 'ATE', before: 'CR', hit: 'ATE', after: '' },
] as const;

const CONSTRAINT_EXAMPLES = [
  { id: 'none', name: 'None', rule: 'Any valid word matching the syllable passes.', sample: 'STR → STRONG' },
  { id: 'escalating', name: 'Escalating', rule: 'Each turn must be strictly longer than the previous word.', sample: 'CAT (3) → STAR (4) → PLANET (6)' },
  { id: 'unique-start', name: 'Unique Start', rule: 'Your starting letter cannot repeat the previous word’s first letter.', sample: 'BRAVE → SPARK (not BLADE)' },
  { id: 'last-letter', name: 'Last Letter', rule: 'Begin your word with the last letter of the previous accepted word.', sample: 'PLAN[T] → [T]RUCK' },
  { id: 'no-doubles', name: 'No Doubles', rule: 'Repeated adjacent letters inside a word are blocked.', sample: 'SPARK ✓ · APPLE ✕' },
  { id: 'vowels', name: '3+ Vowels', rule: 'Every submitted word must carry at least 3 vowels.', sample: 'AUDIO ✓ · CRISP ✕' },
  { id: 'same-edge', name: 'Same Edge', rule: 'First and last letters of your word must match.', sample: '[A]STR[A] ✓ · [S]TART ✕' },
] as const;

const LENGTH_RULE_PROFILES = [
  { name: 'Fixed', curve: [45, 45, 45, 45, 45], desc: 'Minimum stays locked at Min Letters.' },
  { name: 'Word Climb', curve: [35, 50, 65, 80, 95], desc: '+1 letter every 4 accepted words.' },
  { name: 'Round Climb', curve: [35, 50, 65, 80, 95], desc: '+1 letter each new round.' },
  { name: 'Wave', curve: [38, 65, 90, 65, 38], desc: 'Floor rises then drops in cycles.' },
  { name: 'Last Life', curve: [40, 40, 40, 92, 92], desc: '+2 letter pressure on your final life.' },
] as const;

const COMBO_RECIPES = [
  {
    id: 'starter',
    name: 'Starter Spark',
    tag: 'Balanced',
    rules: ['3 lives', '3+ Any', 'Fixed', 'Standard', 'Balanced', 'Retry'],
    why: 'Clean baseline rules with randomized standard syllables where pure vocabulary speed decides every round.',
  },
  {
    id: 'chain-climb',
    name: 'Chain Climb',
    tag: 'Tactical',
    rules: ['3 lives', '3+ Any', 'Word Climb', 'Standard', 'Last Letter', '5 Streak'],
    why: 'Every answer sets a letter trap for the next seat while floor length steadily rises.',
  },
  {
    id: 'blitz-rush',
    name: 'Velocity Blitz',
    tag: 'Sprint',
    rules: ['3 lives', '3+ Any', 'Blitz', 'Easy', 'Common', '3 Streak'],
    why: 'Short fuses keep fingers flying while common clusters reward steady 3-word healing streaks.',
  },
  {
    id: 'clutch-duel',
    name: 'Last-Life Clutch',
    tag: 'High Stakes',
    rules: ['2 lives', '4+ Short', 'Last Life', 'Hard', 'Rare', 'Rare Letter'],
    why: 'Low lives and hard rare chunks turn survival into a razor-edge gamble for Q, X, Z heals.',
  },
  {
    id: 'wordsmith',
    name: 'Deep Lexicon',
    tag: 'Long Form',
    rules: ['3 lives', '5+ Mid', 'Standard', 'Prefixes', '7+ Letters', '∞ rds'],
    why: 'Unbounded rounds built for players who love crafting 7+ letter words to sustain life.',
  },
  {
    id: 'hot-potato',
    name: 'Targeted Chaos',
    tag: 'Party',
    rules: ['4 lives', 'Wave', 'Random', 'Pick Target', 'No Doubles', 'Skip Turn'],
    why: 'Shifting fuse speeds, wave floors, and wrong-word skips keep every table unpredictable.',
  },
] as const;

export function GuideScreen({ onBack, onPlay }: GuideScreenProps) {
  const [activeStep, setActiveStep] = useState<WalkStepId>('spot');
  const [exampleIdx, setExampleIdx] = useState(0);
  const [constraintIdx, setConstraintIdx] = useState(3);
  const [category, setCategory] = useState<FieldCategory>('all');
  const [ringSeat, setRingSeat] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setExampleIdx((prev) => (prev + 1) % DEMO_WORD_EXAMPLES.length);
      setRingSeat((prev) => (prev + 1) % 4);
    }, 2400);
    return () => window.clearInterval(timer);
  }, []);

  const currentExample = DEMO_WORD_EXAMPLES[exampleIdx];
  const currentConstraint = CONSTRAINT_EXAMPLES[constraintIdx];
  const currentStep = WALK_STEPS.find((s) => s.id === activeStep) ?? WALK_STEPS[0];

  const showCategory = (target: Exclude<FieldCategory, 'all'>) =>
    category === 'all' || category === target;

  return (
    <main className="fw-page fw-guide-page fw-stack" aria-labelledby="fw-guide-title">
      <div className="fw-page-topbar">
        <div className="fw-nav-cluster">
          <button
            type="button"
            className="fw-icon-box-btn"
            onClick={onBack}
            aria-label="Go back"
            title="Back"
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          className="fw-btn fw-btn--primary fw-btn--sm fw-guide-play-cta"
          onClick={onPlay}
        >
          <Play size={14} aria-hidden="true" />
          <span>Play Now</span>
        </button>
      </div>

      <header className="fw-guide-hero">
        <div className="fw-stack-sm">
          <p className="fw-kicker fw-kicker--red">Field Manual</p>
          <h1 id="fw-guide-title" className="fw-title">
            How Roche works.
          </h1>
          <p className="fw-lead">
            Master the core loop, learn every lobby dial, and mix rules that change how the bomb moves.
          </p>
        </div>
      </header>

      {/* Interactive How-to-Play Stage */}
      <section className="fw-guide-stage" aria-label="Interactive how to play walkthrough">
        <div className="fw-guide-stage__nav" role="tablist" aria-label="Core gameplay steps">
          {WALK_STEPS.map((step) => {
            const selected = step.id === activeStep;
            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={
                  selected
                    ? 'fw-guide-step-tab fw-guide-step-tab--active'
                    : 'fw-guide-step-tab'
                }
                onClick={() => setActiveStep(step.id)}
              >
                <span className="fw-guide-step-tab__num fw-mono">{step.num}</span>
                <span className="fw-guide-step-tab__title">{step.title}</span>
              </button>
            );
          })}
        </div>

        <div className="fw-guide-stage__canvas">
          <div className="fw-guide-stage__visual" aria-hidden="true">
            {activeStep === 'spot' ? (
              <div className="fw-gv-spot">
                <div className="fw-gv-tiles" key={exampleIdx}>
                  {currentExample.syl.split('').map((ch, idx) => (
                    <span
                      key={`${exampleIdx}-${idx}`}
                      className="fw-gv-tile"
                      style={{ animationDelay: `${idx * 45}ms` }}
                    >
                      {ch}
                    </span>
                  ))}
                </div>
                <div className="fw-gv-arrow">
                  <ArrowRight size={16} />
                </div>
                <div className="fw-gv-word fw-mono">
                  <span>{currentExample.before}</span>
                  <mark className="fw-gv-mark">{currentExample.hit}</mark>
                  <span>{currentExample.after}</span>
                </div>
              </div>
            ) : activeStep === 'match' ? (
              <div className="fw-gv-ring">
                <div className="fw-gv-ring__orbit" />
                {[0, 1, 2, 3].map((seatIdx) => (
                  <div
                    key={seatIdx}
                    className={
                      ringSeat === seatIdx
                        ? 'fw-gv-seat fw-gv-seat--active'
                        : 'fw-gv-seat'
                    }
                    data-pos={seatIdx}
                  >
                    <span className="fw-mono">P{seatIdx + 1}</span>
                  </div>
                ))}
                <div className="fw-gv-ring__hub">
                  <RotateCw size={18} className="fw-gv-spin-slow" />
                </div>
              </div>
            ) : activeStep === 'fuse' ? (
              <div className="fw-gv-fuse">
                <div className="fw-gv-bomb-core">
                  <Flame size={24} className="fw-gv-flame" />
                </div>
                <div className="fw-gv-fuse-track">
                  <div className="fw-gv-fuse-burn" />
                </div>
                <div className="fw-gv-lives">
                  <span className="fw-gv-pip fw-gv-pip--lit" />
                  <span className="fw-gv-pip fw-gv-pip--lit" />
                  <span className="fw-gv-pip fw-gv-pip--lost" />
                </div>
              </div>
            ) : (
              <div className="fw-gv-survive">
                <div className="fw-gv-podium">
                  <Crown size={22} className="fw-gv-crown" />
                  <span className="fw-mono fw-gv-score">+128 PTS</span>
                </div>
                <div className="fw-gv-heal">
                  <Heart size={15} />
                  <span>+1 Life</span>
                </div>
              </div>
            )}
          </div>

          <div className="fw-guide-stage__copy">
            <span className="fw-guide-stage__badge fw-mono">STEP {currentStep.num}</span>
            <h2 className="fw-h2">{currentStep.title}</h2>
            <p className="fw-body">{currentStep.summary}</p>
          </div>
        </div>
      </section>

      {/* Lobby Options & Constraints Explorer */}
      <section className="fw-stack" aria-labelledby="fw-guide-lobby-title">
        <div className="fw-guide-section-head">
          <div className="fw-stack-sm" style={{ gap: 4 }}>
            <h2 id="fw-guide-lobby-title" className="fw-h2">
              Every Lobby Setting
            </h2>
            <p className="fw-small">
              Minimal labels inside the lobby, unpacked here with live rule behavior.
            </p>
          </div>

          <div className="fw-profile-tabs" role="tablist" aria-label="Filter lobby rule categories">
            {(
              [
                ['all', 'All'],
                ['words', 'Word Rules'],
                ['pace', 'Pace & Limits'],
                ['table', 'Table & Bots'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={category === key}
                className={category === key ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
                onClick={() => setCategory(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="fw-guide-grid">
          {showCategory('table') ? (
            <article className="fw-guide-card">
              <div className="fw-guide-card__head">
                <span className="fw-guide-card__icon" aria-hidden="true">
                  <Users size={17} />
                </span>
                <div>
                  <h3 className="fw-h3">Format & Seats</h3>
                  <span className="fw-small fw-mono">Solo · Duel · Group (1–8 seats)</span>
                </div>
              </div>
              <p className="fw-body">
                Pick <strong>Solo</strong> (1 seat offline practice), <strong>Duel</strong> (1v1), or <strong>Group</strong> (3–8 players). Adding bots automatically scales seats up from Solo up to 8.
              </p>
              <div className="fw-guide-mini-visual" aria-hidden="true">
                <span className="fw-guide-token">1 Solo</span>
                <span className="fw-guide-token">2 Duel</span>
                <span className="fw-guide-token fw-guide-token--red">3–8 Seats</span>
              </div>
            </article>
          ) : null}

          {showCategory('pace') ? (
            <article className="fw-guide-card">
              <div className="fw-guide-card__head">
                <span className="fw-guide-card__icon" aria-hidden="true">
                  <Heart size={17} />
                </span>
                <div>
                  <h3 className="fw-h3">Lives & Life Regain</h3>
                  <span className="fw-small fw-mono">1–5 lives · 7 heal triggers</span>
                </div>
              </div>
              <p className="fw-body">
                Set starting lives from <strong>1–5</strong>. Pair with <strong>Life Regain</strong> (<em>Every Word</em>, <em>3/5 Streak</em>, <em>7+ Letters</em>, <em>Fast Turn</em> under 2s, or <em>Rare Letter</em> Q/X/Z/J/K) to recover lost lives up to max.
              </p>
              <div className="fw-guide-mini-visual" aria-hidden="true">
                <span className="fw-gv-pip fw-gv-pip--lit" />
                <span className="fw-gv-pip fw-gv-pip--lit" />
                <span className="fw-gv-pip fw-gv-pip--heal" />
                <span className="fw-guide-token">Max 5</span>
              </div>
            </article>
          ) : null}

          {showCategory('words') ? (
            <article className="fw-guide-card">
              <div className="fw-guide-card__head">
                <span className="fw-guide-card__icon" aria-hidden="true">
                  <SlidersHorizontal size={17} />
                </span>
                <div>
                  <h3 className="fw-h3">Difficulty</h3>
                  <span className="fw-small fw-mono">Easy · Standard · Hard · Random</span>
                </div>
              </div>
              <p className="fw-body">
                Quickly dial in the overall challenge with 4 options: <strong>Easy</strong> (common everyday fragments), <strong>Standard</strong> (default — randomized mix of easy, balanced, prefix, and suffix prompts), <strong>Hard</strong> (tricky, rare, and longer clusters), or <strong>Random</strong> (unpredictable mix across all pools and fuse speeds).
              </p>
              <div className="fw-guide-mini-visual" aria-hidden="true">
                <span className="fw-guide-token">Easy</span>
                <span className="fw-guide-token">Standard</span>
                <span className="fw-guide-token fw-guide-token--red">Hard</span>
                <span className="fw-guide-token">Random</span>
              </div>
            </article>
          ) : null}

          {showCategory('words') ? (
            <article className="fw-guide-card">
              <div className="fw-guide-card__head">
                <span className="fw-guide-card__icon" aria-hidden="true">
                  <Layers size={17} />
                </span>
                <div>
                  <h3 className="fw-h3">Min Letters &amp; Syllables</h3>
                  <span className="fw-small fw-mono">3+ Any .. 8+ Titan · 8 pools</span>
                </div>
              </div>
              <p className="fw-body">
                <strong>Min Letters</strong> sets the base word floor (3–8). <strong>Syllables</strong> lets you pick <em>Common</em>, <em>Balanced</em> (randomized standard mix), <em>Prefixes</em> (openers), <em>Suffixes</em> (endings), <em>Rare</em> (J/Q/V/X/Z), <em>Chunks</em> (longer clusters), <em>Tricky</em>, or <em>Random</em> (every pool combined).
              </p>
              <div className="fw-guide-mini-visual" aria-hidden="true">
                <span className="fw-guide-mini-tile">STR</span>
                <span className="fw-guide-mini-tile">TION</span>
                <span className="fw-guide-mini-tile fw-guide-mini-tile--red">QU</span>
              </div>
            </article>
          ) : null}

          {showCategory('words') ? (
            <article className="fw-guide-card fw-guide-card--wide">
              <div className="fw-guide-card__head">
                <span className="fw-guide-card__icon" aria-hidden="true">
                  <Zap size={17} />
                </span>
                <div>
                  <h3 className="fw-h3">Length Rule</h3>
                  <span className="fw-small fw-mono">Dynamic minimum letter curves</span>
                </div>
              </div>
              <div className="fw-guide-curves">
                {LENGTH_RULE_PROFILES.map((item) => (
                  <div key={item.name} className="fw-guide-curve">
                    <div className="fw-guide-curve__bars" aria-hidden="true">
                      {item.curve.map((h, i) => (
                        <span
                          key={i}
                          className="fw-guide-curve__bar"
                          style={{ height: `${h}%` }}
                        />
                      ))}
                    </div>
                    <strong className="fw-guide-curve__name">{item.name}</strong>
                    <span className="fw-small">{item.desc}</span>
                  </div>
                ))}
              </div>
            </article>
          ) : null}

          {showCategory('words') ? (
            <article className="fw-guide-card fw-guide-card--wide">
              <div className="fw-guide-card__head">
                <span className="fw-guide-card__icon" aria-hidden="true">
                  <Shield size={17} />
                </span>
                <div>
                  <h3 className="fw-h3">Word Constraint (Interactive)</h3>
                  <span className="fw-small fw-mono">Click any rule to inspect its word check</span>
                </div>
              </div>
              <div className="fw-guide-constraint-bar" role="tablist" aria-label="Word constraint examples">
                {CONSTRAINT_EXAMPLES.map((c, idx) => (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={constraintIdx === idx}
                    className={
                      constraintIdx === idx ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'
                    }
                    onClick={() => setConstraintIdx(idx)}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
              <div className="fw-guide-constraint-demo">
                <p className="fw-body">{currentConstraint.rule}</p>
                <span className="fw-guide-sample fw-mono">{currentConstraint.sample}</span>
              </div>
            </article>
          ) : null}

          {showCategory('pace') ? (
            <article className="fw-guide-card">
              <div className="fw-guide-card__head">
                <span className="fw-guide-card__icon" aria-hidden="true">
                  <Flame size={17} />
                </span>
                <div>
                  <h3 className="fw-h3">Fuse Pace</h3>
                  <span className="fw-small fw-mono">Relaxed · Standard · Blitz · Sudden · Random</span>
                </div>
              </div>
              <p className="fw-body">
                Controls the hidden timer range before detonation. <strong>Relaxed</strong> gives breathing room for long words, <strong>Standard</strong> keeps steady flow, <strong>Blitz</strong> and <strong>Sudden</strong> demand instant speed, and <strong>Random</strong> picks a fresh pace on every new fuse.
              </p>
              <div className="fw-guide-pace-bars" aria-hidden="true">
                <div className="fw-guide-pace-row">
                  <span className="fw-mono">Relaxed</span>
                  <span className="fw-guide-pace-track"><i style={{ width: '92%' }} /></span>
                </div>
                <div className="fw-guide-pace-row">
                  <span className="fw-mono">Standard</span>
                  <span className="fw-guide-pace-track"><i style={{ width: '68%' }} /></span>
                </div>
                <div className="fw-guide-pace-row">
                  <span className="fw-mono">Blitz</span>
                  <span className="fw-guide-pace-track"><i style={{ width: '48%' }} /></span>
                </div>
                <div className="fw-guide-pace-row">
                  <span className="fw-mono">Sudden</span>
                  <span className="fw-guide-pace-track fw-guide-pace-track--red"><i style={{ width: '26%' }} /></span>
                </div>
              </div>
            </article>
          ) : null}

          {showCategory('pace') ? (
            <article className="fw-guide-card">
              <div className="fw-guide-card__head">
                <span className="fw-guide-card__icon" aria-hidden="true">
                  <Clock size={17} />
                </span>
                <div>
                  <h3 className="fw-h3">Max Rounds & Time Limit</h3>
                  <span className="fw-small fw-mono fw-guide-inline-inf">
                    <InfinityIcon size={13} aria-hidden="true" /> or fixed cap
                  </span>
                </div>
              </div>
              <p className="fw-body">
                Set a cap (e.g. <em>10 rds</em> or <em>5 min</em>), type any custom number directly, or choose the{' '}
                <InfinityIcon size={14} className="fw-guide-inline-svg" aria-label="Unlimited" />{' '}
                <strong>Unlimited</strong> icon so the table plays until only one player remains.
              </p>
              <div className="fw-guide-mini-visual" aria-hidden="true">
                <span className="fw-guide-token fw-guide-token--icon">
                  <InfinityIcon size={15} /> rds
                </span>
                <span className="fw-guide-token fw-guide-token--icon">
                  <InfinityIcon size={15} /> min
                </span>
              </div>
            </article>
          ) : null}

          {showCategory('words') ? (
            <article className="fw-guide-card">
              <div className="fw-guide-card__head">
                <span className="fw-guide-card__icon" aria-hidden="true">
                  <AlertTriangle size={17} />
                </span>
                <div>
                  <h3 className="fw-h3">Wrong Word</h3>
                  <span className="fw-small fw-mono">Retry · Lose Life · Skip Turn · Life + Pass</span>
                </div>
              </div>
              <p className="fw-body">
                Decides what happens on an invalid submission: <strong>Retry</strong> lets you keep typing until the fuse pops, <strong>Lose Life</strong> costs a life immediately, <strong>Skip Turn</strong> passes the bomb straight on, and <strong>Life + Pass</strong> costs a life and passes the fuse.
              </p>
            </article>
          ) : null}

          {showCategory('table') ? (
            <article className="fw-guide-card">
              <div className="fw-guide-card__head">
                <span className="fw-guide-card__icon" aria-hidden="true">
                  <Target size={17} />
                </span>
                <div>
                  <h3 className="fw-h3">Timeout &amp; Rejoin</h3>
                  <span className="fw-small fw-mono">Bomb path &amp; mid-game entry</span>
                </div>
              </div>
              <p className="fw-body">
                <strong>Timeout</strong> chooses who catches the next fuse after an explosion: <em>Next Seat</em>, <em>Same Player</em>, <em>Random Seat</em>, <em>Pick Target</em> (manual click), or <em>Keep Life</em> (no damage). <strong>Rejoin</strong> controls whether friends can enter mid-match (<em>Open</em> vs <em>Locked</em>).
              </p>
            </article>
          ) : null}

          {showCategory('table') ? (
            <article className="fw-guide-card">
              <div className="fw-guide-card__head">
                <span className="fw-guide-card__icon" aria-hidden="true">
                  <Bot size={17} />
                </span>
                <div>
                  <h3 className="fw-h3">Presets &amp; Practice</h3>
                  <span className="fw-small fw-mono">Room codes, custom rules &amp; bots</span>
                </div>
              </div>
              <p className="fw-body">
                Use built-in <strong>Presets</strong> (<em>Classic</em>, <em>Blitz</em>, <em>Wordsmith</em>, <em>Chain Climb</em>, <em>Clutch</em>), tap <strong>+</strong> to save your own custom rule set, or hit the shuffle button to randomize all rules. Share your <strong>Room Code</strong> from the Invite popup to bring friends in, or add practice opponents right from the Lobby header.
              </p>
            </article>
          ) : null}
        </div>
      </section>

      {/* Recommended Rule Combinations */}
      <section className="fw-stack" aria-labelledby="fw-guide-combos-title">
        <div className="fw-stack-sm" style={{ gap: 4 }}>
          <div className="fw-guide-combo-eyebrow">
            <Sparkles size={15} aria-hidden="true" />
            <span className="fw-kicker fw-kicker--red">Synergy Blueprints</span>
          </div>
          <h2 id="fw-guide-combos-title" className="fw-h2">
            Suggested Combinations
          </h2>
          <p className="fw-small">
            Mix these Lobby settings together for completely different match tempos.
          </p>
        </div>

        <div className="fw-guide-combos">
          {COMBO_RECIPES.map((recipe) => (
            <article key={recipe.id} className="fw-guide-combo-card">
              <div className="fw-guide-combo-card__top">
                <h3 className="fw-h3">{recipe.name}</h3>
                <span className="fw-guide-combo-tag fw-mono">{recipe.tag}</span>
              </div>
              <div className="fw-guide-combo-rules" aria-label="Rule list">
                {recipe.rules.map((r) => (
                  <span key={r} className="fw-guide-rule-chip">
                    {r}
                  </span>
                ))}
              </div>
              <p className="fw-body">{recipe.why}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
