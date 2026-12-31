export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;

export const SAFE = {
  top: 18,
  side: 16,
  bottom: 14,
} as const;

export const JOYSTICK = {
  baseX: 128,
  baseY: 592,
  ring: 54,
  maxRadius: 32,
  hitRadius: 118,
  knobRadius: 22,
  zoneLeft: 8,
  zoneRight: 390,
  zoneTop: 400,
  zoneBottom: 712,
} as const;

export const TOUCH_BUTTONS = {
  attack: { x: 1174, y: 590, r: 50 },
  dash: { x: 1062, y: 622, r: 40 },
  echo: { x: 1048, y: 492, r: 40 },
  interact: { x: 1148, y: 428, r: 46 },
  swap: { x: 968, y: 500, r: 32 },
  log: { x: 980, y: 43, r: 32 },
  build: { x: 1053, y: 43, r: 34 },
} as const;

export const HUD_TOP = SAFE.top;

export const HUD_UI = [
  { id: "joystick", x: JOYSTICK.baseX - JOYSTICK.ring, y: JOYSTICK.baseY - JOYSTICK.ring, w: JOYSTICK.ring * 2, h: JOYSTICK.ring * 2 },
  { id: "attack", x: TOUCH_BUTTONS.attack.x - TOUCH_BUTTONS.attack.r, y: TOUCH_BUTTONS.attack.y - TOUCH_BUTTONS.attack.r, w: TOUCH_BUTTONS.attack.r * 2, h: TOUCH_BUTTONS.attack.r * 2 },
  { id: "dash", x: TOUCH_BUTTONS.dash.x - TOUCH_BUTTONS.dash.r, y: TOUCH_BUTTONS.dash.y - TOUCH_BUTTONS.dash.r, w: TOUCH_BUTTONS.dash.r * 2, h: TOUCH_BUTTONS.dash.r * 2 },
  { id: "echo", x: TOUCH_BUTTONS.echo.x - TOUCH_BUTTONS.echo.r, y: TOUCH_BUTTONS.echo.y - TOUCH_BUTTONS.echo.r, w: TOUCH_BUTTONS.echo.r * 2, h: TOUCH_BUTTONS.echo.r * 2 },
  { id: "interact", x: TOUCH_BUTTONS.interact.x - TOUCH_BUTTONS.interact.r, y: TOUCH_BUTTONS.interact.y - TOUCH_BUTTONS.interact.r, w: TOUCH_BUTTONS.interact.r * 2, h: TOUCH_BUTTONS.interact.r * 2 },
  { id: "swap", x: TOUCH_BUTTONS.swap.x - TOUCH_BUTTONS.swap.r, y: TOUCH_BUTTONS.swap.y - TOUCH_BUTTONS.swap.r, w: TOUCH_BUTTONS.swap.r * 2, h: TOUCH_BUTTONS.swap.r * 2 },
  { id: "log", x: 948, y: HUD_TOP, w: 64, h: 50 },
  { id: "build", x: 1020, y: HUD_TOP, w: 66, h: 50 },
  { id: "heat", x: 1094, y: HUD_TOP, w: 166, h: 54 },
  { id: "bounty", x: 1094, y: HUD_TOP + 60, w: 166, h: 30 },
  { id: "location", x: 440, y: HUD_TOP, w: 492, h: 42 },
  { id: "clock", x: 178, y: HUD_TOP + 96, w: 248, h: 26 },
] as const;
