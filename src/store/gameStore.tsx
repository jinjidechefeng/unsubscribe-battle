import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from 'react'

/* ------------------------------------------------------------------ *
 * 流程状态机
 * ------------------------------------------------------------------ */

export const ACTS = [
  'act1_step1',
  'act1_step2',
  'act1_step3',
  'act2_wakeup',
  'act2_elder',
  'act3_xray',
  'act4_report',
] as const

export type Act = (typeof ACTS)[number]
export type ActGroup = 'act1' | 'act2' | 'act3' | 'act4'
export type AppMode = 'standard' | 'elder'

export const INITIAL_ACT: Act = 'act1_step1'
export const FINAL_ACT: Act = 'act4_report'

export interface ActMeta {
  id: Act
  group: ActGroup
  /** 幕次编号文案，如「第 1 幕」 */
  chapter: string
  /** 顶栏进度导轨与旁白里用的短标签 */
  label: string
  title: string
  brief: string
  /** 这一幕要演示的暗黑模式 */
  patterns: string[]
}

export const ACT_META: Record<Act, ActMeta> = {
  act1_step1: {
    id: 'act1_step1',
    group: 'act1',
    chapter: '第 1 幕',
    label: '1-1 默认搭售',
    title: '「确认退订」的第一步',
    brief: '一个看起来人畜无害的退订确认页：默认勾选的会员加购、灰到看不见的小字。',
    patterns: ['默认勾选 Pre-selection', '隐藏成本 Hidden Cost'],
  },
  act1_step2: {
    id: 'act1_step2',
    group: 'act1',
    chapter: '第 1 幕',
    label: '1-2 语义迷宫',
    title: '请确认你是否不希望取消',
    brief: '多重否定、诱饵按钮与「跳转到无关页面」，把一次点击变成一场阅读理解。',
    patterns: ['双重否定 Double Negation', '错误引导 Misdirection'],
  },
  act1_step3: {
    id: 'act1_step3',
    group: 'act1',
    chapter: '第 1 幕',
    label: '1-3 逃不掉的窗',
    title: '关闭按钮也是假的',
    brief: '会躲开光标的选择器、点了等于没点的假关闭、永远在重置的倒计时，以及切走标签页就惩罚你。',
    patterns: ['Roach Motel', '假关闭 Fake Close', '倒计时欺骗'],
  },
  act2_wakeup: {
    id: 'act2_wakeup',
    group: 'act2',
    chapter: '第 2 幕',
    label: '2-1 破壁觉醒',
    title: '你刚才被套路了 12 次',
    brief: '第四面墙倒下：把刚刚静默记录下的每一次屈服，逐条念给你听。',
    patterns: ['Meta 自省 Break the Fourth Wall'],
  },
  act2_elder: {
    id: 'act2_elder',
    group: 'act2',
    chapter: '第 2 幕',
    label: '2-2 长辈视角',
    title: '把屏幕交给爸妈',
    brief: '叠加 65 岁视觉滤镜，让诱导层在最需要保护的人身上显形。',
    patterns: ['适老化 Visual Accessibility'],
  },
  act3_xray: {
    id: 'act3_xray',
    group: 'act3',
    chapter: '第 3 幕',
    label: '3 X 光反杀',
    title: '开启透视，拆掉所有诱导层',
    brief: 'X 光模式下每个暗黑模式元素被红框解剖；亲手关掉诱导、解禁真正的「退出」。',
    patterns: ['透视解剖 X-Ray Anatomy', '反杀 Counter-Design'],
  },
  act4_report: {
    id: 'act4_report',
    group: 'act4',
    chapter: '第 4 幕',
    label: '4 体检报告',
    title: '你的暗黑模式体检报告',
    brief: '把埋点换算成套路浓度与个人画像，并给出可带走的反套路清单。',
    patterns: ['数据可视化 Debrief'],
  },
}

export function actIndex(act: Act): number {
  return ACTS.indexOf(act)
}

export function nextAct(act: Act): Act {
  const go = ACTS[actIndex(act) + 1]
  return go ?? act
}

/* ------------------------------------------------------------------ *
 * 静默埋点 / 第 3 幕透视状态
 * ------------------------------------------------------------------ */

export interface Telemetry {
  startedAt: number
  /** 是否被默认勾选搭售拿下 */
  defaultAddonTrapped: boolean
  /** 误导性按钮的点击次数 */
  misdirectionClicks: number
  /** 这些点击在第 1 幕分别标价多少，累加成实付金额（分） */
  misdirectionCostCents: number
  /** 双重否定文案前的犹豫时长（毫秒） */
  doubleNegHesitationMs: number
  /** 按钮躲开光标的次数 */
  hoverSwitchCount: number
  /** 点击假关闭按钮的次数 */
  fakeCloseClicks: number
  /** 看到倒计时被重置的次数 */
  timerResetsSeen: number
  /** 切走标签页的次数 */
  tabSwitchCount: number
  /** 试图刷新页面赖掉的次数 */
  reloadAttempts: number
  /** 长辈视角下的误触次数 */
  elderMisclicks: number
}

/** telemetry 里可做累加的计数器字段 */
export type CounterKey = Exclude<keyof Telemetry, 'startedAt' | 'defaultAddonTrapped'>

export interface XrayState {
  /** 控制台抽屉是否展开 */
  panelOpen: boolean
  /** X 光描边是否开启 */
  xrayEnabled: boolean
  /** 已手动拆掉的诱导层数量 */
  overlaysRemoved: number
  /** 「关闭按钮会逃跑」是否已被关停 */
  evadeDisabled: boolean
  /** 真正的「退出」按钮是否已解锁 */
  buttonUnlocked: boolean
  /** 是否强制启用高对比适老化模式 */
  a11yEnforced: boolean
}

export interface GameState {
  /** 体验版本：standard 为原版 Meta 剧情，elder 为长辈防坑简易陪练版 */
  mode: AppMode
  act: Act
  telemetry: Telemetry
  xray: XrayState
  /** 全局音效开关，由顶栏的「音效」按钮控制 */
  muted: boolean
  /** 本次加载是否从「未完成进度」中被强制续上（用于 Meta 提示） */
  resumed: boolean
  /** 首次进入时的任务弹窗是否已被关掉（关掉后不再打扰，重置会再来一次） */
  briefDismissed: boolean
}

const COUNTER_KEYS: readonly CounterKey[] = [
  'misdirectionClicks',
  'misdirectionCostCents',
  'doubleNegHesitationMs',
  'hoverSwitchCount',
  'fakeCloseClicks',
  'timerResetsSeen',
  'tabSwitchCount',
  'reloadAttempts',
  'elderMisclicks',
]

const XRAY_KEYS = [
  'panelOpen',
  'xrayEnabled',
  'overlaysRemoved',
  'evadeDisabled',
  'buttonUnlocked',
  'a11yEnforced',
] as const satisfies readonly (keyof XrayState)[]

function createTelemetry(startedAt: number): Telemetry {
  return {
    startedAt,
    defaultAddonTrapped: false,
    misdirectionClicks: 0,
    misdirectionCostCents: 0,
    doubleNegHesitationMs: 0,
    hoverSwitchCount: 0,
    fakeCloseClicks: 0,
    timerResetsSeen: 0,
    tabSwitchCount: 0,
    reloadAttempts: 0,
    elderMisclicks: 0,
  }
}

function createInitialState(): GameState {
  return {
    mode: 'standard',
    act: INITIAL_ACT,
    telemetry: createTelemetry(Date.now()),
    xray: {
      panelOpen: false,
      xrayEnabled: false,
      overlaysRemoved: 0,
      evadeDisabled: false,
      buttonUnlocked: false,
      a11yEnforced: false,
    },
    muted: false,
    resumed: false,
    briefDismissed: false,
  }
}

/* ------------------------------------------------------------------ *
 * localStorage 持久化
 * ------------------------------------------------------------------ */

const STORAGE_KEY = 'unsubscribe-battle.state.v1'
const STORAGE_VERSION = 1

function toCount(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback
}

function toBool(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback
}

type UnknownRecord = Record<string, unknown>

function asRecord(value: unknown): UnknownRecord {
  return value !== null && typeof value === 'object' ? (value as UnknownRecord) : {}
}

/** 把任意来源的存档收敛成合法状态，缺字段用默认值补。 */
function sanitize(raw: unknown): GameState {
  const base = createInitialState()
  const input = asRecord(raw)
  const telemetry = asRecord(input.telemetry)
  const xray = asRecord(input.xray)

  const counters = { ...base.telemetry }
  for (const key of COUNTER_KEYS) {
    counters[key] = toCount(telemetry[key])
  }
  counters.startedAt = toCount(telemetry.startedAt, base.telemetry.startedAt)
  counters.defaultAddonTrapped = toBool(telemetry.defaultAddonTrapped)

  return {
    mode: input.mode === 'elder' ? 'elder' : 'standard',
    act: isAct(input.act) ? input.act : INITIAL_ACT,
    telemetry: counters,
    xray: {
      panelOpen: toBool(xray.panelOpen),
      xrayEnabled: toBool(xray.xrayEnabled),
      overlaysRemoved: toCount(xray.overlaysRemoved),
      evadeDisabled: toBool(xray.evadeDisabled),
      buttonUnlocked: toBool(xray.buttonUnlocked),
      a11yEnforced: toBool(xray.a11yEnforced),
    },
    muted: toBool(input.muted),
    resumed: false,
    briefDismissed: toBool(input.briefDismissed),
  }
}

function isAct(value: unknown): value is Act {
  return typeof value === 'string' && (ACTS as readonly string[]).includes(value)
}

function readStorage(): unknown {
  try {
    const text = window.localStorage.getItem(STORAGE_KEY)
    if (!text) return null
    const envelope = asRecord(JSON.parse(text))
    if (envelope.v !== STORAGE_VERSION) return null
    return envelope.state ?? null
  } catch {
    return null
  }
}

function writeStorage(state: GameState): void {
  try {
    const { resumed: _resumed, ...persisted } = state
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ v: STORAGE_VERSION, state: persisted }),
    )
  } catch {
    /* 隐私模式 / 配额不足时静默降级为纯内存体验 */
  }
}

function detectLaunchMode(): AppMode | null {
  try {
    const m = new URLSearchParams(window.location.search).get('mode')
    if (m === 'elder' || m === 'standard') return m
  } catch {
    /* 忽略非浏览器环境 */
  }
  return null
}

/**
 * 「刷新也赖不掉」：只要存档停在第 1~3 幕之间，就把这次刷新记成一次逃避未遂。
 * 必须在 reducer 的惰性初始化里调用，并且保持无副作用（StrictMode 会双调用），
 * 因此只读不写 localStorage，落盘统一交给持久化 effect。
 */
function loadState(): GameState {
  const launchMode = detectLaunchMode()
  const stored = readStorage()
  if (!stored) {
    const base = createInitialState()
    return launchMode ? { ...base, mode: launchMode } : base
  }

  const sanitized = sanitize(stored)
  const state: GameState = launchMode ? { ...sanitized, mode: launchMode } : sanitized
  /* 长辈简易版不记录刷新惩罚，避免打扰 */
  if (state.mode === 'elder') return state

  const escapable = state.act !== INITIAL_ACT && state.act !== FINAL_ACT
  if (!escapable) return state

  return {
    ...state,
    resumed: true,
    telemetry: {
      ...state.telemetry,
      reloadAttempts: state.telemetry.reloadAttempts + 1,
    },
  }
}

/* ------------------------------------------------------------------ *
 * Reducer
 * ------------------------------------------------------------------ */

type Action =
  | { type: 'set-mode'; mode: AppMode }
  | { type: 'set-act'; act: Act }
  | { type: 'go-next' }
  | { type: 'patch-telemetry'; patch: Partial<Telemetry> }
  | { type: 'bump'; key: CounterKey; delta: number }
  | { type: 'patch-xray'; patch: Partial<XrayState> }
  | { type: 'toggle-muted' }
  | { type: 'clear-resume-notice' }
  | { type: 'dismiss-brief' }
  | { type: 'reset' }

function clampDelta(delta: number): number {
  return Number.isFinite(delta) ? Math.trunc(delta) : 0
}

function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'set-mode':
      return action.mode === state.mode ? state : { ...state, mode: action.mode }

    case 'set-act': {
      if (action.act === state.act) return state
      const goingBackBeforeXray =
        action.act.startsWith('act1_') || action.act.startsWith('act2_')
      return {
        ...state,
        act: action.act,
        xray: goingBackBeforeXray ? createInitialState().xray : state.xray,
      }
    }

    case 'go-next': {
      const go = nextAct(state.act)
      return go === state.act ? state : { ...state, act: go }
    }

    case 'patch-telemetry':
      return { ...state, telemetry: { ...state.telemetry, ...action.patch } }

    case 'bump':
      return {
        ...state,
        telemetry: {
          ...state.telemetry,
          [action.key]: Math.max(0, state.telemetry[action.key] + clampDelta(action.delta)),
        },
      }

    case 'patch-xray': {
      const next = { ...state.xray, ...action.patch }
      let changed = false
      for (const key of XRAY_KEYS) {
        if (next[key] !== state.xray[key]) changed = true
      }
      return changed ? { ...state, xray: next } : state
    }

    case 'toggle-muted':
      return { ...state, muted: !state.muted }

    case 'clear-resume-notice':
      return state.resumed ? { ...state, resumed: false } : state

    case 'dismiss-brief':
      return state.briefDismissed ? state : { ...state, briefDismissed: true }

    case 'reset':
      return createInitialState()

    default:
      return state
  }
}

/* ------------------------------------------------------------------ *
 * Context
 * ------------------------------------------------------------------ */

export interface GameApi extends GameState {
  actMeta: ActMeta
  isFinalAct: boolean
  setMode: (mode: AppMode) => void
  setAct: (act: Act) => void
  goNext: () => void
  /** 累加一个计数器，例如 bump('fakeCloseClicks') */
  bump: (key: CounterKey, delta?: number) => void
  patchTelemetry: (patch: Partial<Telemetry>) => void
  /** 累加双重否定犹豫时长 */
  addHesitation: (ms: number) => void
  /** 标记被默认勾选搭售拿下（幂等） */
  trapDefaultAddon: () => void
  patchXray: (patch: Partial<XrayState>) => void
  toggleMuted: () => void
  clearResumeNotice: () => void
  /** 关掉首次访问的任务弹窗，之后不再出现 */
  dismissBrief: () => void
  /** 彻底清空存档并重启体验 */
  resetGame: () => void
}

const GameContext = createContext<GameApi | null>(null)

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadState)

  useEffect(() => {
    writeStorage(state)
  }, [state])

  const setMode = useCallback((mode: AppMode) => dispatch({ type: 'set-mode', mode }), [])
  const setAct = useCallback((act: Act) => dispatch({ type: 'set-act', act }), [])
  const goNext = useCallback(() => dispatch({ type: 'go-next' }), [])
  const bump = useCallback(
    (key: CounterKey, delta = 1) => dispatch({ type: 'bump', key, delta }),
    [],
  )
  const patchTelemetry = useCallback(
    (patch: Partial<Telemetry>) => dispatch({ type: 'patch-telemetry', patch }),
    [],
  )
  const addHesitation = useCallback(
    (ms: number) =>
      dispatch({ type: 'bump', key: 'doubleNegHesitationMs', delta: Math.round(ms) }),
    [],
  )
  const trapDefaultAddon = useCallback(
    () => dispatch({ type: 'patch-telemetry', patch: { defaultAddonTrapped: true } }),
    [],
  )
  const patchXray = useCallback(
    (patch: Partial<XrayState>) => dispatch({ type: 'patch-xray', patch }),
    [],
  )
  const toggleMuted = useCallback(() => dispatch({ type: 'toggle-muted' }), [])
  const clearResumeNotice = useCallback(() => dispatch({ type: 'clear-resume-notice' }), [])
  const dismissBrief = useCallback(() => dispatch({ type: 'dismiss-brief' }), [])
  const resetGame = useCallback(() => {
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* 忽略：内存状态仍会被重置 */
    }
    dispatch({ type: 'reset' })
  }, [])

  const value = useMemo<GameApi>(
    () => ({
      ...state,
      actMeta: ACT_META[state.act],
      isFinalAct: state.act === FINAL_ACT,
      setMode,
      setAct,
      goNext,
      bump,
      patchTelemetry,
      addHesitation,
      trapDefaultAddon,
      patchXray,
      toggleMuted,
      clearResumeNotice,
      dismissBrief,
      resetGame,
    }),
    [
      state,
      setMode,
      setAct,
      goNext,
      bump,
      patchTelemetry,
      addHesitation,
      trapDefaultAddon,
      patchXray,
      toggleMuted,
      clearResumeNotice,
      dismissBrief,
      resetGame,
    ],
  )

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>
}

export function useGame(): GameApi {
  const ctx = useContext(GameContext)
  if (!ctx) throw new Error('useGame 必须在 <GameProvider> 内部使用')
  return ctx
}

/**
 * 把静默埋点折算成 0~100 的「套路浓度」。
 * 第 2 幕的引擎吐槽与第 4 幕的体检报告共用这一把尺子，避免两处口径打架。
 */
export function trapConcentration(t: Telemetry): number {
  const score =
    6 +
    (t.defaultAddonTrapped ? 14 : 0) +
    t.misdirectionClicks * 8 +
    t.hoverSwitchCount * 5 +
    t.fakeCloseClicks * 11 +
    t.timerResetsSeen * 4 +
    t.tabSwitchCount * 9 +
    t.reloadAttempts * 9 +
    t.elderMisclicks * 12 +
    Math.min(8, Math.round(t.doubleNegHesitationMs / 900))

  return Math.max(0, Math.min(100, score))
}

export function trapPersona(score: number): string {
  if (score >= 78) return '「熟练地掉进每一个坑」型用户'
  if (score >= 56) return '「清醒但懒得反抗」型用户'
  if (score >= 34) return '「警惕性高但会心软」型用户'
  return '「几乎没给套路留机会」型用户'
}

export { STORAGE_KEY as GAME_STORAGE_KEY }
