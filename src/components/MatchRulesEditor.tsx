import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Infinity as InfinityIcon } from 'lucide-react';
import type {
  FuseSpeed,
  LifeRegainMode,
  RoomSettings,
  SyllableDifficulty,
  TimeoutDestination,
  WordConstraint,
  WordLengthMode,
} from '@fuseword/protocol';
import { CustomSelect, type CustomSelectOption } from './CustomSelect.js';

type MatchRulesEditorProps = {
  settings: RoomSettings;
  isHost: boolean;
  playerCount: number;
  onUpdateSettings: (next: RoomSettings) => void;
  compact?: boolean;
};

type PresetOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

function FormatIconSolo() {
  return (
    <svg width="20" height="16" viewBox="0 0 20 16" fill="none" aria-hidden="true">
      <circle cx="10" cy="5" r="2.7" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M5.2 13.8c.5-2.6 2.3-4.1 4.8-4.1s4.3 1.5 4.8 4.1"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function FormatIconDuel() {
  return (
    <svg width="22" height="16" viewBox="0 0 22 16" fill="none" aria-hidden="true">
      <circle cx="7" cy="5.2" r="2.3" stroke="currentColor" strokeWidth="1.65" />
      <path
        d="M2.8 13.8c.4-2.3 1.9-3.6 4.2-3.6s3.8 1.3 4.2 3.6"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <circle cx="15" cy="5.2" r="2.3" stroke="currentColor" strokeWidth="1.65" />
      <path
        d="M10.8 13.8c.4-2.3 1.9-3.6 4.2-3.6s3.8 1.3 4.2 3.6"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
}

function FormatIconParty() {
  return (
    <svg width="24" height="16" viewBox="0 0 24 16" fill="none" aria-hidden="true">
      <circle cx="12" cy="4.8" r="2.2" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M8.2 13.8c.4-2.2 1.7-3.5 3.8-3.5s3.4 1.3 3.8 3.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="5.2" cy="6.2" r="1.8" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M2 13.8c.3-1.7 1.3-2.7 3-2.7"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="18.8" cy="6.2" r="1.8" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M22 13.8c-.3-1.7-1.3-2.7-3-2.7"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

const TIMEOUT_LABELS: Record<TimeoutDestination, string> = {
  next: 'Next Seat',
  stay: 'Same Player',
  random: 'Random Seat',
  'holder-choice': 'Pick Target',
  'keep-life': 'Keep Life',
};

const FUSE_SPEED_LABELS: Record<FuseSpeed, string> = {
  relaxed: 'Relaxed',
  standard: 'Standard',
  blitz: 'Blitz',
  sudden: 'Sudden',
};

const SYLLABLE_DIFF_LABELS: Record<SyllableDifficulty, string> = {
  easy: 'Common',
  standard: 'Balanced',
  prefixes: 'Prefixes',
  endings: 'Suffixes',
  'rare-blitz': 'Rare',
  'long-chunks': 'Chunks',
  hard: 'Tricky',
};

const WORD_LENGTH_MODE_LABELS: Record<WordLengthMode, string> = {
  fixed: 'Fixed',
  'climb-words': 'Word Climb',
  'climb-rounds': 'Round Climb',
  wave: 'Wave',
  'last-life-boost': 'Last Life',
};

const WORD_CONSTRAINT_LABELS: Record<WordConstraint, string> = {
  none: 'None',
  'escalating-length': 'Escalating',
  'no-repeat-starter': 'Unique Start',
  'chain-last-letter': 'Last Letter',
  'no-double-letters': 'No Doubles',
  'min-3-vowels': '3+ Vowels',
  'edge-match': 'Same Edge',
};

const LIFE_REGAIN_LABELS: Record<LifeRegainMode, string> = {
  off: 'Off',
  'every-word': 'Every Word',
  'streak-3': '3 Streak',
  'streak-5': '5 Streak',
  'long-word-7': '7+ Letters',
  'speed-2s': 'Fast Turn',
  'rare-letter': 'Rare Letter',
};

const FUSE_SPEED_OPTIONS: CustomSelectOption[] = Object.entries(FUSE_SPEED_LABELS).map(
  ([value, label]) => ({ value, label }),
);

const SYLLABLE_DIFF_OPTIONS: CustomSelectOption[] = Object.entries(SYLLABLE_DIFF_LABELS).map(
  ([value, label]) => ({ value, label }),
);

const WORD_LENGTH_MODE_OPTIONS: CustomSelectOption[] = Object.entries(WORD_LENGTH_MODE_LABELS).map(
  ([value, label]) => ({ value, label }),
);

const WORD_CONSTRAINT_OPTIONS: CustomSelectOption[] = Object.entries(WORD_CONSTRAINT_LABELS).map(
  ([value, label]) => ({ value, label }),
);

const LIFE_REGAIN_OPTIONS: CustomSelectOption[] = Object.entries(LIFE_REGAIN_LABELS).map(
  ([value, label]) => ({ value, label }),
);

const LATE_JOIN_OPTIONS: CustomSelectOption[] = [
  { value: 'open', label: 'Open' },
  { value: 'locked', label: 'Locked' },
];

const TIMEOUT_OPTIONS: CustomSelectOption[] = Object.entries(TIMEOUT_LABELS).map(
  ([value, label]) => ({ value, label }),
);

const LIVES_OPTIONS: PresetOption[] = [1, 2, 3, 4, 5].map((n) => ({
  value: String(n),
  label: `${n} ${n === 1 ? 'life' : 'lives'}`,
}));

const MIN_LEN_OPTIONS: PresetOption[] = [
  { value: '3', label: '3+ Any' },
  { value: '4', label: '4+ Short' },
  { value: '5', label: '5+ Mid' },
  { value: '6', label: '6+ Long' },
  { value: '7', label: '7+ Deep' },
  { value: '8', label: '8+ Titan' },
];

const ROUNDS_OPTIONS: PresetOption[] = [
  { value: '', label: 'Unlimited' },
  ...[5, 10, 15, 20, 30, 50].map((r) => ({ value: String(r), label: `${r} rds` })),
];

const TIME_OPTIONS: PresetOption[] = [
  { value: '', label: 'Unlimited' },
  ...[1, 2, 3, 5, 10, 15, 20, 30, 60].map((m) => ({
    value: String(m),
    label: `${m} min`,
  })),
];

type RulePreset = {
  id: string;
  label: string;
  title: string;
  patch: Pick<
    RoomSettings,
    | 'livesPerPlayer'
    | 'minWordLength'
    | 'wordLengthMode'
    | 'fuseSpeed'
    | 'syllableDifficulty'
    | 'wordConstraint'
    | 'lifeRegainMode'
  >;
};

const RULE_PRESETS: readonly RulePreset[] = [
  {
    id: 'classic',
    label: 'Classic',
    title: 'Balanced 3-life Fuseword with standard syllables',
    patch: {
      livesPerPlayer: 3,
      minWordLength: 3,
      wordLengthMode: 'fixed',
      fuseSpeed: 'standard',
      syllableDifficulty: 'standard',
      wordConstraint: 'none',
      lifeRegainMode: 'off',
    },
  },
  {
    id: 'blitz',
    label: 'Blitz',
    title: 'Fast 4–8s fuse with common pairs & 3-streak life regain',
    patch: {
      livesPerPlayer: 3,
      minWordLength: 3,
      wordLengthMode: 'fixed',
      fuseSpeed: 'blitz',
      syllableDifficulty: 'easy',
      wordConstraint: 'none',
      lifeRegainMode: 'streak-3',
    },
  },
  {
    id: 'wordsmith',
    label: 'Wordsmith',
    title: '5+ letter floor, prefix openers & heal on 7+ letter words',
    patch: {
      livesPerPlayer: 3,
      minWordLength: 5,
      wordLengthMode: 'fixed',
      fuseSpeed: 'standard',
      syllableDifficulty: 'prefixes',
      wordConstraint: 'none',
      lifeRegainMode: 'long-word-7',
    },
  },
  {
    id: 'chain-climb',
    label: 'Chain Climb',
    title: 'Letter chain + word length climbs every 4 accepted words',
    patch: {
      livesPerPlayer: 3,
      minWordLength: 3,
      wordLengthMode: 'climb-words',
      fuseSpeed: 'standard',
      syllableDifficulty: 'standard',
      wordConstraint: 'chain-last-letter',
      lifeRegainMode: 'streak-5',
    },
  },
  {
    id: 'clutch',
    label: 'Clutch',
    title: '2 lives, rare letter combos & +2 length pressure on 1 life',
    patch: {
      livesPerPlayer: 2,
      minWordLength: 4,
      wordLengthMode: 'last-life-boost',
      fuseSpeed: 'standard',
      syllableDifficulty: 'rare-blitz',
      wordConstraint: 'none',
      lifeRegainMode: 'rare-letter',
    },
  },
];

function formatTimeSummary(ms: number | null): string {
  if (ms === null) return 'Unlimited';
  const mins = Math.round(ms / 60_000);
  return `${mins} min`;
}

function ComboRuleField({
  id,
  label,
  valueText,
  placeholder,
  unitSuffix,
  min,
  max,
  allowUnlimited,
  options,
  onCommit,
}: {
  id: string;
  label: string;
  valueText: string;
  placeholder: string;
  unitSuffix?: string;
  min: number;
  max: number;
  allowUnlimited?: boolean;
  options: PresetOption[];
  onCommit: (nextNumeric: number | null) => void;
}) {
  const [draft, setDraft] = useState(valueText);
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const displayed = editing ? draft : valueText;
  const showInfinityBadge = Boolean(allowUnlimited) && !editing && valueText === 'Unlimited';

  function commitRaw(rawInput: string) {
    const cleaned = rawInput.trim().toLowerCase();
    if (allowUnlimited && (cleaned === '' || cleaned === 'unlimited' || cleaned === 'none' || cleaned === '0')) {
      onCommit(null);
      setEditing(false);
      return;
    }
    const parsed = Number.parseInt(cleaned.replace(/[^0-9]/g, ''), 10);
    if (Number.isNaN(parsed)) {
      setDraft(valueText);
      setEditing(false);
      return;
    }
    const clamped = Math.max(min, Math.min(max, parsed));
    onCommit(clamped);
    setEditing(false);
  }

  return (
    <div className="fw-rule-field" ref={wrapRef}>
      <label className="fw-rule-field__label" htmlFor={id}>
        {label}
      </label>
      <div className="fw-combo">
        <div className="fw-combo__box">
          {showInfinityBadge ? (
            <span className="fw-combo__infinity" aria-hidden="true">
              <InfinityIcon size={16} strokeWidth={2.2} />
            </span>
          ) : null}
          <input
            id={id}
            type="text"
            inputMode="numeric"
            className={showInfinityBadge ? 'fw-combo__input fw-combo__input--icon' : 'fw-combo__input'}
            value={showInfinityBadge ? '' : displayed}
            placeholder={showInfinityBadge ? '' : placeholder}
            aria-label={showInfinityBadge ? `${label}: Unlimited` : label}
            onFocus={(e) => {
              setEditing(true);
              setDraft(valueText === 'Unlimited' ? '' : valueText);
              e.currentTarget.select();
            }}
            onChange={(e) => {
              setEditing(true);
              setDraft(e.target.value);
            }}
            onBlur={() => commitRaw(draft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitRaw(draft);
                e.currentTarget.blur();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setMenuOpen(true);
              }
            }}
          />
          {unitSuffix && displayed !== 'Unlimited' && displayed !== '' ? (
            <span className="fw-combo__unit" aria-hidden="true">
              {unitSuffix}
            </span>
          ) : null}
          <button
            type="button"
            className="fw-combo__toggle"
            aria-haspopup="listbox"
            aria-expanded={menuOpen}
            aria-label={`Presets for ${label}`}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <ChevronDown size={15} aria-hidden="true" />
          </button>
        </div>

        {menuOpen ? (
          <ul className="fw-combo__menu" role="listbox" aria-label={`${label} presets`}>
            {options.map((opt) => {
              const isSelected =
                (opt.value === '' && valueText === 'Unlimited') ||
                opt.value === valueText;
              const isUnlimitedOpt = opt.value === '';
              return (
                <li key={opt.value || 'unlimited'} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    aria-label={isUnlimitedOpt ? 'Unlimited' : opt.label}
                    title={isUnlimitedOpt ? 'Unlimited' : opt.label}
                    disabled={opt.disabled}
                    className={
                      isSelected
                        ? 'fw-combo__option fw-combo__option--selected'
                        : 'fw-combo__option'
                    }
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      setEditing(false);
                      if (opt.value === '') {
                        onCommit(null);
                      } else {
                        onCommit(Number(opt.value));
                      }
                    }}
                  >
                    {isUnlimitedOpt ? (
                      <span className="fw-combo__option-icon">
                        <InfinityIcon size={15} strokeWidth={2.2} aria-hidden="true" />
                      </span>
                    ) : (
                      opt.label
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

export function MatchRulesEditor({
  settings,
  isHost,
  playerCount,
  onUpdateSettings,
  compact = false,
}: MatchRulesEditorProps) {
  const minSeats = Math.max(1, playerCount);
  const seatsOptions: PresetOption[] = Array.from({ length: 8 }, (_, idx) => idx + 1).map(
    (count) => ({
      value: String(count),
      label:
        count < playerCount
          ? `${count} (used)`
          : count === 1
            ? '1 Solo'
            : count === 2
              ? '2 Duel'
              : `${count} seats`,
      disabled: count < playerCount,
    }),
  );

  const currentTimeMins =
    settings.matchTimeMs === null ? null : Math.max(1, Math.round(settings.matchTimeMs / 60_000));
  const lifeRegain: LifeRegainMode = settings.lifeRegainMode ?? 'off';
  const lengthMode: WordLengthMode = settings.wordLengthMode ?? 'fixed';
  const scope: 'solo' | 'duel' | 'party' =
    settings.maxPlayers === 1 ? 'solo' : settings.maxPlayers === 2 ? 'duel' : 'party';

  function selectScope(nextScope: 'solo' | 'duel' | 'party') {
    if (nextScope === 'solo') {
      if (playerCount > 1) return;
      onUpdateSettings({
        ...settings,
        maxPlayers: 1,
        allowLateJoin: false,
        timeoutDestination: 'stay',
      });
    } else if (nextScope === 'duel') {
      if (playerCount > 2) return;
      onUpdateSettings({
        ...settings,
        maxPlayers: 2,
        allowLateJoin: false,
        timeoutDestination: settings.timeoutDestination === 'stay' ? 'next' : settings.timeoutDestination,
      });
    } else {
      onUpdateSettings({
        ...settings,
        maxPlayers: Math.max(minSeats, settings.maxPlayers < 3 ? 6 : settings.maxPlayers),
        timeoutDestination: settings.timeoutDestination === 'stay' ? 'next' : settings.timeoutDestination,
      });
    }
  }

  return (
    <div className="fw-rules-wrap">
      {isHost && !compact ? (
        <div className="fw-rule-presets" role="group" aria-label="Player mode setup">
          <span className="fw-rule-presets__label">Format</span>
          <div className="fw-rule-presets__list">
            <button
              type="button"
              disabled={playerCount > 1}
              className={
                scope === 'solo'
                  ? 'fw-format-icon-btn fw-format-icon-btn--active'
                  : 'fw-format-icon-btn'
              }
              onClick={() => selectScope('solo')}
              aria-label="Solo 1 player"
              aria-pressed={scope === 'solo'}
              title={playerCount > 1 ? 'Remove other players to set 1P Solo' : 'Solo (1 player)'}
            >
              <FormatIconSolo />
            </button>
            <button
              type="button"
              disabled={playerCount > 2}
              className={
                scope === 'duel'
                  ? 'fw-format-icon-btn fw-format-icon-btn--active'
                  : 'fw-format-icon-btn'
              }
              onClick={() => selectScope('duel')}
              aria-label="2 players duel"
              aria-pressed={scope === 'duel'}
              title={playerCount > 2 ? 'Remove extra players to set 2P Duel' : 'Duel (2 players)'}
            >
              <FormatIconDuel />
            </button>
            <button
              type="button"
              className={
                scope === 'party'
                  ? 'fw-format-icon-btn fw-format-icon-btn--active'
                  : 'fw-format-icon-btn'
              }
              onClick={() => selectScope('party')}
              aria-label="Group 3 to 8 players"
              aria-pressed={scope === 'party'}
              title="Group (3–8 players)"
            >
              <FormatIconParty />
            </button>
          </div>
        </div>
      ) : null}

      <div className={compact ? 'fw-rules-grid fw-rules-grid--compact' : 'fw-rules-grid'}>
        {isHost ? (
          <>
            <ComboRuleField
              id="fw-rule-lives"
              label="Lives"
              valueText={String(settings.livesPerPlayer)}
              placeholder="1–5"
              unitSuffix={settings.livesPerPlayer === 1 ? 'life' : 'lives'}
              min={1}
              max={5}
              options={LIVES_OPTIONS}
              onCommit={(val) => {
                if (val !== null) {
                  onUpdateSettings({ ...settings, livesPerPlayer: val });
                }
              }}
            />

            <ComboRuleField
              id="fw-rule-minlen"
              label="Min Letters"
              valueText={String(settings.minWordLength)}
              placeholder="3–8"
              unitSuffix="ltrs"
              min={3}
              max={8}
              options={MIN_LEN_OPTIONS}
              onCommit={(val) => {
                if (val !== null) {
                  onUpdateSettings({ ...settings, minWordLength: val });
                }
              }}
            />

            <div className="fw-rule-field">
              <label className="fw-rule-field__label" htmlFor="fw-rule-lengthmode">
                Length Rule
              </label>
              <CustomSelect
                id="fw-rule-lengthmode"
                ariaLabel="Length Rule"
                value={lengthMode}
                options={WORD_LENGTH_MODE_OPTIONS}
                onChange={(val) =>
                  onUpdateSettings({
                    ...settings,
                    wordLengthMode: val as WordLengthMode,
                  })
                }
              />
            </div>

            <div className="fw-rule-field">
              <label className="fw-rule-field__label" htmlFor="fw-rule-fuse">
                Fuse Pace
              </label>
              <CustomSelect
                id="fw-rule-fuse"
                ariaLabel="Fuse Pace"
                value={settings.fuseSpeed}
                options={FUSE_SPEED_OPTIONS}
                onChange={(val) =>
                  onUpdateSettings({
                    ...settings,
                    fuseSpeed: val as FuseSpeed,
                  })
                }
              />
            </div>

            <div className="fw-rule-field">
              <label className="fw-rule-field__label" htmlFor="fw-rule-syllable-diff">
                Syllables
              </label>
              <CustomSelect
                id="fw-rule-syllable-diff"
                ariaLabel="Syllables"
                value={settings.syllableDifficulty}
                options={SYLLABLE_DIFF_OPTIONS}
                onChange={(val) =>
                  onUpdateSettings({
                    ...settings,
                    syllableDifficulty: val as SyllableDifficulty,
                  })
                }
              />
            </div>

            <div className="fw-rule-field">
              <label className="fw-rule-field__label" htmlFor="fw-rule-constraint">
                Constraint
              </label>
              <CustomSelect
                id="fw-rule-constraint"
                ariaLabel="Constraint"
                value={settings.wordConstraint}
                options={WORD_CONSTRAINT_OPTIONS}
                onChange={(val) =>
                  onUpdateSettings({
                    ...settings,
                    wordConstraint: val as WordConstraint,
                  })
                }
              />
            </div>

            <div className="fw-rule-field">
              <label className="fw-rule-field__label" htmlFor="fw-rule-liferegain">
                Life Regain
              </label>
              <CustomSelect
                id="fw-rule-liferegain"
                ariaLabel="Life Regain"
                value={lifeRegain}
                options={LIFE_REGAIN_OPTIONS}
                onChange={(val) =>
                  onUpdateSettings({
                    ...settings,
                    lifeRegainMode: val as LifeRegainMode,
                  })
                }
              />
            </div>

            <ComboRuleField
              id="fw-rule-rounds"
              label="Max Rounds"
              valueText={settings.maxRounds === null ? 'Unlimited' : String(settings.maxRounds)}
              placeholder="∞"
              unitSuffix="rds"
              min={1}
              max={50}
              allowUnlimited
              options={ROUNDS_OPTIONS}
              onCommit={(val) => onUpdateSettings({ ...settings, maxRounds: val })}
            />

            <ComboRuleField
              id="fw-rule-time"
              label="Time Limit"
              valueText={currentTimeMins === null ? 'Unlimited' : String(currentTimeMins)}
              placeholder="∞"
              unitSuffix="min"
              min={1}
              max={60}
              allowUnlimited
              options={TIME_OPTIONS}
              onCommit={(val) =>
                onUpdateSettings({
                  ...settings,
                  matchTimeMs: val === null ? null : val * 60_000,
                })
              }
            />

            <ComboRuleField
              id="fw-rule-seats"
              label="Seats"
              valueText={String(settings.maxPlayers)}
              placeholder={`${minSeats}–8`}
              unitSuffix={settings.maxPlayers === 1 ? 'seat' : 'seats'}
              min={minSeats}
              max={8}
              options={seatsOptions}
              onCommit={(val) => {
                if (val !== null) {
                  onUpdateSettings({
                    ...settings,
                    maxPlayers: val,
                    allowLateJoin: val < 3 ? false : settings.allowLateJoin,
                    timeoutDestination:
                      val === 1
                        ? 'stay'
                        : settings.timeoutDestination === 'stay'
                          ? 'next'
                          : settings.timeoutDestination,
                  });
                }
              }}
            />

            <div className={scope !== 'party' ? 'fw-rule-field fw-rule-field--blocked' : 'fw-rule-field'}>
              <label className="fw-rule-field__label" htmlFor="fw-rule-latejoin">
                Rejoin
              </label>
              <CustomSelect
                id="fw-rule-latejoin"
                ariaLabel="Rejoin"
                value={scope === 'party' && settings.allowLateJoin ? 'open' : 'locked'}
                disabled={scope !== 'party'}
                title={scope !== 'party' ? 'Available in 3–8 seat Group rooms' : undefined}
                options={LATE_JOIN_OPTIONS}
                onChange={(val) =>
                  onUpdateSettings({
                    ...settings,
                    allowLateJoin: val === 'open',
                  })
                }
              />
            </div>

            <div className={scope === 'solo' ? 'fw-rule-field fw-rule-field--blocked' : 'fw-rule-field'}>
              <label className="fw-rule-field__label" htmlFor="fw-rule-timeout">
                Timeout
              </label>
              <CustomSelect
                id="fw-rule-timeout"
                ariaLabel="Timeout"
                value={scope === 'solo' ? 'stay' : (settings.timeoutDestination ?? 'next')}
                disabled={scope === 'solo'}
                title={scope === 'solo' ? 'Fixed to Same Player in 1P Solo' : undefined}
                options={TIMEOUT_OPTIONS}
                onChange={(val) =>
                  onUpdateSettings({
                    ...settings,
                    timeoutDestination: val as TimeoutDestination,
                  })
                }
              />
            </div>
          </>
        ) : (
          <>
            <div className="fw-rule-field">
              <span className="fw-rule-field__label">Lives</span>
              <span className="fw-rule-field__value">
                {settings.livesPerPlayer} {settings.livesPerPlayer === 1 ? 'life' : 'lives'}
              </span>
            </div>
            <div className="fw-rule-field">
              <span className="fw-rule-field__label">Min Letters</span>
              <span className="fw-rule-field__value">{settings.minWordLength}+ ltrs</span>
            </div>
            <div className="fw-rule-field">
              <span className="fw-rule-field__label">Length Rule</span>
              <span className="fw-rule-field__value">{WORD_LENGTH_MODE_LABELS[lengthMode]}</span>
            </div>
            <div className="fw-rule-field">
              <span className="fw-rule-field__label">Fuse Pace</span>
              <span className="fw-rule-field__value">{FUSE_SPEED_LABELS[settings.fuseSpeed]}</span>
            </div>
            <div className="fw-rule-field">
              <span className="fw-rule-field__label">Syllables</span>
              <span className="fw-rule-field__value">{SYLLABLE_DIFF_LABELS[settings.syllableDifficulty]}</span>
            </div>
            <div className="fw-rule-field">
              <span className="fw-rule-field__label">Constraint</span>
              <span className="fw-rule-field__value">{WORD_CONSTRAINT_LABELS[settings.wordConstraint]}</span>
            </div>
            <div className="fw-rule-field">
              <span className="fw-rule-field__label">Life Regain</span>
              <span className="fw-rule-field__value">{LIFE_REGAIN_LABELS[lifeRegain]}</span>
            </div>
            <div className="fw-rule-field">
              <span className="fw-rule-field__label">Max Rounds</span>
              <span className="fw-rule-field__value fw-rule-field__value--icon">
                {settings.maxRounds ? `${settings.maxRounds} rds` : <InfinityIcon size={15} aria-label="Unlimited" />}
              </span>
            </div>
            <div className="fw-rule-field">
              <span className="fw-rule-field__label">Time Limit</span>
              <span className="fw-rule-field__value fw-rule-field__value--icon">
                {settings.matchTimeMs === null ? (
                  <InfinityIcon size={15} aria-label="Unlimited" />
                ) : (
                  formatTimeSummary(settings.matchTimeMs)
                )}
              </span>
            </div>
            <div className="fw-rule-field">
              <span className="fw-rule-field__label">Seats</span>
              <span className="fw-rule-field__value">
                {settings.maxPlayers} {settings.maxPlayers === 1 ? 'seat' : 'seats'}
              </span>
            </div>
            <div className={scope !== 'party' ? 'fw-rule-field fw-rule-field--blocked' : 'fw-rule-field'}>
              <span className="fw-rule-field__label">Rejoin</span>
              <span className="fw-rule-field__value">
                {scope === 'party' && settings.allowLateJoin ? 'Open' : 'Locked'}
              </span>
            </div>
            <div className={scope === 'solo' ? 'fw-rule-field fw-rule-field--blocked' : 'fw-rule-field'}>
              <span className="fw-rule-field__label">Timeout</span>
              <span className="fw-rule-field__value">
                {scope === 'solo'
                  ? TIMEOUT_LABELS.stay
                  : TIMEOUT_LABELS[settings.timeoutDestination ?? 'next']}
              </span>
            </div>
          </>
        )}
      </div>

      {isHost && !compact ? (
        <div className="fw-rule-presets fw-rule-presets--bottom" role="group" aria-label="Rule presets">
          <span className="fw-rule-presets__label">Presets</span>
          <div className="fw-rule-presets__list">
            {RULE_PRESETS.map((preset) => {
              const isCurrent =
                settings.livesPerPlayer === preset.patch.livesPerPlayer &&
                settings.minWordLength === preset.patch.minWordLength &&
                lengthMode === preset.patch.wordLengthMode &&
                settings.fuseSpeed === preset.patch.fuseSpeed &&
                settings.syllableDifficulty === preset.patch.syllableDifficulty &&
                settings.wordConstraint === preset.patch.wordConstraint &&
                lifeRegain === preset.patch.lifeRegainMode;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.title}
                  aria-pressed={isCurrent}
                  className={isCurrent ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
                  onClick={() => onUpdateSettings({ ...settings, ...preset.patch })}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
