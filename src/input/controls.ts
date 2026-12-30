import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH, JOYSTICK, TOUCH_BUTTONS } from "../ui/layout";
import { applyStickCurve, clampStickKnob } from "./stickMath";

export interface ControlState {
  axisX: number;
  axisY: number;
  attack: boolean;
  dash: boolean;
  echo: boolean;
  swap: boolean;
  interact: boolean;
  log: boolean;
  build: boolean;
}

export interface JoystickVisual {
  baseX: number;
  baseY: number;
  knobX: number;
  knobY: number;
  dx: number;
  dy: number;
  active: boolean;
}

interface GamePoint {
  x: number;
  y: number;
}

export class GameControls {
  private readonly keys: Record<string, Phaser.Input.Keyboard.Key> | null;
  private pointerId: number | null = null;
  private nativeTouchId: number | null = null;
  private stickX = 0;
  private stickY = 0;
  private baseX: number = JOYSTICK.baseX;
  private baseY: number = JOYSTICK.baseY;
  private knobX: number = JOYSTICK.baseX;
  private knobY: number = JOYSTICK.baseY;
  private attackQueued = false;
  private dashQueued = false;
  private echoQueued = false;
  private swapQueued = false;
  private interactQueued = false;
  private logQueued = false;
  private buildQueued = false;
  hideTouch = false;
  showSwap = false;
  showInteract = false;

  private readonly onTouchStart = (event: TouchEvent) => this.handleTouchStart(event);
  private readonly onTouchMove = (event: TouchEvent) => this.handleTouchMove(event);
  private readonly onTouchEnd = (event: TouchEvent) => this.handleTouchEnd(event);
  private readonly onPointerDown = (event: PointerEvent) => this.handlePointerDown(event);
  private readonly onPointerMove = (event: PointerEvent) => this.handlePointerMove(event);
  private readonly onPointerUp = (event: PointerEvent) => this.handlePointerUp(event);

  constructor(private readonly scene: Phaser.Scene) {
    const keyboard = scene.input.keyboard;
    this.keys = keyboard
      ? (keyboard.addKeys({
          up: "W",
          down: "S",
          left: "A",
          right: "D",
          up2: "UP",
          down2: "DOWN",
          left2: "LEFT",
          right2: "RIGHT",
          attack: "SPACE",
          attack2: "J",
          dash: "SHIFT",
          dash2: "K",
          echo: "L",
          echo2: "Q",
          swap: "R",
          interact: "E",
          log: "TAB",
          log2: "M",
          build: "B",
        }) as Record<string, Phaser.Input.Keyboard.Key>)
      : null;

    scene.input.addPointer(2);
    scene.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.onPhaserDown(pointer);
    });
    scene.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      this.onPhaserMove(pointer);
    });
    scene.input.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      this.onPhaserUp(pointer);
    });
    scene.input.on("pointerupoutside", (pointer: Phaser.Input.Pointer) => {
      this.onPhaserUp(pointer);
    });

    const opts: AddEventListenerOptions = { capture: true, passive: false };
    window.addEventListener("touchstart", this.onTouchStart, opts);
    window.addEventListener("touchmove", this.onTouchMove, opts);
    window.addEventListener("touchend", this.onTouchEnd, opts);
    window.addEventListener("touchcancel", this.onTouchEnd, opts);
    window.addEventListener("pointerdown", this.onPointerDown, opts);
    window.addEventListener("pointermove", this.onPointerMove, opts);
    window.addEventListener("pointerup", this.onPointerUp, opts);
    window.addEventListener("pointercancel", this.onPointerUp, opts);

    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  update(dtMs: number): void {
    if (this.pointerId !== null || this.nativeTouchId !== null) return;
    const ease = 1 - Math.exp(-14 * (dtMs / 1000));
    this.baseX += (JOYSTICK.baseX - this.baseX) * ease;
    this.baseY += (JOYSTICK.baseY - this.baseY) * ease;
    this.knobX += (this.baseX - this.knobX) * ease;
    this.knobY += (this.baseY - this.knobY) * ease;
    if (Math.hypot(this.knobX - JOYSTICK.baseX, this.knobY - JOYSTICK.baseY) < 0.4) {
      this.baseX = JOYSTICK.baseX;
      this.baseY = JOYSTICK.baseY;
      this.knobX = JOYSTICK.baseX;
      this.knobY = JOYSTICK.baseY;
    }
  }

  poll(): ControlState {
    const left = this.down("left") || this.down("left2");
    const right = this.down("right") || this.down("right2");
    const up = this.down("up") || this.down("up2");
    const down = this.down("down") || this.down("down2");
    let axisX = (right ? 1 : 0) - (left ? 1 : 0);
    let axisY = (down ? 1 : 0) - (up ? 1 : 0);
    if (this.pointerId !== null || this.nativeTouchId !== null) {
      axisX = this.stickX;
      axisY = this.stickY;
    } else {
      const mag = Math.hypot(axisX, axisY);
      if (mag > 1) {
        axisX /= mag;
        axisY /= mag;
      }
    }

    return {
      axisX,
      axisY,
      attack: this.consume("attack") || this.just("attack") || this.just("attack2"),
      dash: this.consume("dash") || this.just("dash") || this.just("dash2"),
      echo: this.consume("echo") || this.just("echo") || this.just("echo2"),
      swap: this.consume("swap") || this.just("swap"),
      interact: this.consume("interact") || this.just("interact"),
      log: this.consume("log") || this.just("log") || this.just("log2"),
      build: this.consume("build") || this.just("build"),
    };
  }

  visual(): JoystickVisual {
    return {
      baseX: this.baseX,
      baseY: this.baseY,
      knobX: this.knobX,
      knobY: this.knobY,
      dx: this.knobX - this.baseX,
      dy: this.knobY - this.baseY,
      active: this.pointerId !== null || this.nativeTouchId !== null,
    };
  }

  destroy(): void {
    this.scene.input.off("pointerdown");
    this.scene.input.off("pointermove");
    this.scene.input.off("pointerup");
    this.scene.input.off("pointerupoutside");
    window.removeEventListener("touchstart", this.onTouchStart, true);
    window.removeEventListener("touchmove", this.onTouchMove, true);
    window.removeEventListener("touchend", this.onTouchEnd, true);
    window.removeEventListener("touchcancel", this.onTouchEnd, true);
    window.removeEventListener("pointerdown", this.onPointerDown, true);
    window.removeEventListener("pointermove", this.onPointerMove, true);
    window.removeEventListener("pointerup", this.onPointerUp, true);
    window.removeEventListener("pointercancel", this.onPointerUp, true);
    this.resetStick(true);
  }

  private down(name: string): boolean {
    return this.keys?.[name]?.isDown ?? false;
  }

  private just(name: string): boolean {
    const key = this.keys?.[name];
    return key ? Phaser.Input.Keyboard.JustDown(key) : false;
  }

  private consume(name: "attack" | "dash" | "echo" | "swap" | "interact" | "log" | "build"): boolean {
    const map = {
      attack: "attackQueued",
      dash: "dashQueued",
      echo: "echoQueued",
      swap: "swapQueued",
      interact: "interactQueued",
      log: "logQueued",
      build: "buildQueued",
    } as const;
    const field = map[name];
    const value = this[field];
    this[field] = false;
    return value;
  }

  private onPhaserDown(pointer: Phaser.Input.Pointer): void {
    if (this.hideTouch) return;
    if (this.nativeTouchId !== null) {
      this.queueButtons(pointer.x, pointer.y);
      return;
    }
    this.beginOrTap(pointer.id, pointer.x, pointer.y);
  }

  private onPhaserMove(pointer: Phaser.Input.Pointer): void {
    if (this.nativeTouchId !== null) return;
    if (this.pointerId === pointer.id) {
      this.updateStick(pointer.x, pointer.y);
    }
  }

  private onPhaserUp(pointer: Phaser.Input.Pointer): void {
    if (this.nativeTouchId !== null) return;
    if (this.pointerId === pointer.id) {
      this.resetStick(false);
    }
  }

  private handleTouchStart(event: TouchEvent): void {
    if (this.hideTouch) return;
    for (const touch of Array.from(event.changedTouches)) {
      const point = this.clientToGame(touch.clientX, touch.clientY);
      if (!point) continue;
      if (this.inJoystickZone(point.x, point.y) && this.nativeTouchId === null) {
        this.nativeTouchId = touch.identifier;
        this.pointerId = touch.identifier;
        this.placeBase(point.x, point.y);
        this.updateStick(point.x, point.y);
        if (event.cancelable) event.preventDefault();
        continue;
      }
      if (touch.identifier === this.nativeTouchId) continue;
      this.queueButtons(point.x, point.y);
    }
  }

  private handleTouchMove(event: TouchEvent): void {
    if (this.nativeTouchId === null) return;
    const touch = this.findTouch(event, this.nativeTouchId);
    if (!touch) return;
    const point = this.clientToGame(touch.clientX, touch.clientY);
    if (!point) return;
    this.updateStick(point.x, point.y);
    if (event.cancelable) event.preventDefault();
  }

  private handleTouchEnd(event: TouchEvent): void {
    if (this.nativeTouchId === null) return;
    const joystickEnded = Array.from(event.changedTouches).some((touch) => touch.identifier === this.nativeTouchId);
    if (!joystickEnded && event.type !== "touchcancel") return;
    this.nativeTouchId = null;
    this.resetStick(false);
  }

  private handlePointerDown(event: PointerEvent): void {
    if (this.hideTouch) return;
    if (event.pointerType === "touch") return;
    const point = this.clientToGame(event.clientX, event.clientY);
    if (!point) return;
    this.beginOrTap(event.pointerId, point.x, point.y);
  }

  private handlePointerMove(event: PointerEvent): void {
    if (event.pointerType === "touch") return;
    if (this.pointerId === event.pointerId) {
      const point = this.clientToGame(event.clientX, event.clientY);
      if (point) this.updateStick(point.x, point.y);
    }
  }

  private handlePointerUp(event: PointerEvent): void {
    if (event.pointerType === "touch") return;
    if (this.pointerId === event.pointerId) {
      this.resetStick(false);
    }
  }

  private beginOrTap(id: number, x: number, y: number): void {
    if (this.inJoystickZone(x, y)) {
      this.pointerId = id;
      this.placeBase(x, y);
      this.updateStick(x, y);
      return;
    }
    this.queueButtons(x, y);
  }

  private queueButtons(x: number, y: number): void {
    if (this.inCircle(x, y, TOUCH_BUTTONS.attack.x, TOUCH_BUTTONS.attack.y, TOUCH_BUTTONS.attack.r)) {
      this.attackQueued = true;
    } else if (this.inCircle(x, y, TOUCH_BUTTONS.dash.x, TOUCH_BUTTONS.dash.y, TOUCH_BUTTONS.dash.r)) {
      this.dashQueued = true;
    } else if (this.inCircle(x, y, TOUCH_BUTTONS.echo.x, TOUCH_BUTTONS.echo.y, TOUCH_BUTTONS.echo.r)) {
      this.echoQueued = true;
    } else if (this.inCircle(x, y, TOUCH_BUTTONS.log.x, TOUCH_BUTTONS.log.y, TOUCH_BUTTONS.log.r)) {
      this.logQueued = true;
    } else if (this.inCircle(x, y, TOUCH_BUTTONS.build.x, TOUCH_BUTTONS.build.y, TOUCH_BUTTONS.build.r)) {
      this.buildQueued = true;
    } else if (
      this.showInteract &&
      this.inCircle(x, y, TOUCH_BUTTONS.interact.x, TOUCH_BUTTONS.interact.y, TOUCH_BUTTONS.interact.r)
    ) {
      this.interactQueued = true;
    } else if (this.showSwap && this.inCircle(x, y, TOUCH_BUTTONS.swap.x, TOUCH_BUTTONS.swap.y, TOUCH_BUTTONS.swap.r)) {
      this.swapQueued = true;
    }
  }

  private placeBase(x: number, y: number): void {
    const margin = JOYSTICK.ring + 10;
    this.baseX = Phaser.Math.Clamp(x, JOYSTICK.zoneLeft + margin, JOYSTICK.zoneRight - 8);
    this.baseY = Phaser.Math.Clamp(y, JOYSTICK.zoneTop + 8, JOYSTICK.zoneBottom - margin);
    this.knobX = this.baseX;
    this.knobY = this.baseY;
  }

  private updateStick(x: number, y: number): void {
    const knob = clampStickKnob(x, y, this.baseX, this.baseY, JOYSTICK.maxRadius);
    this.knobX = knob.knobX;
    this.knobY = knob.knobY;
    const curved = applyStickCurve(knob.rawX, knob.rawY);
    this.stickX = curved.x;
    this.stickY = curved.y;
  }

  private resetStick(immediate: boolean): void {
    this.pointerId = null;
    this.nativeTouchId = null;
    this.stickX = 0;
    this.stickY = 0;
    if (immediate) {
      this.baseX = JOYSTICK.baseX;
      this.baseY = JOYSTICK.baseY;
      this.knobX = JOYSTICK.baseX;
      this.knobY = JOYSTICK.baseY;
    }
  }

  private inJoystickZone(x: number, y: number): boolean {
    if (
      x >= JOYSTICK.zoneLeft &&
      x <= JOYSTICK.zoneRight &&
      y >= JOYSTICK.zoneTop &&
      y <= JOYSTICK.zoneBottom
    ) {
      return true;
    }
    return this.inCircle(x, y, JOYSTICK.baseX, JOYSTICK.baseY, JOYSTICK.hitRadius);
  }

  private clientToGame(clientX: number, clientY: number): GamePoint | null {
    const canvas = this.scene.game.canvas;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * GAME_WIDTH,
      y: ((clientY - rect.top) / rect.height) * GAME_HEIGHT,
    };
  }

  private findTouch(event: TouchEvent, id: number): Touch | null {
    for (const list of [event.changedTouches, event.touches]) {
      for (const touch of Array.from(list)) {
        if (touch.identifier === id) return touch;
      }
    }
    return null;
  }

  private inCircle(x: number, y: number, cx: number, cy: number, r: number): boolean {
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  }
}
