import Phaser from "phaser";
import { JOYSTICK, TOUCH_BUTTONS } from "../ui/layout";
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

export class GameControls {
  private readonly keys: Record<string, Phaser.Input.Keyboard.Key> | null;
  private pointerId: number | null = null;
  private stickX = 0;
  private stickY = 0;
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
      this.onPointerDown(pointer);
    });
    scene.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      this.onPointerMove(pointer);
    });
    scene.input.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      this.onPointerUp(pointer);
    });
    scene.input.on("pointerupoutside", (pointer: Phaser.Input.Pointer) => {
      this.onPointerUp(pointer);
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  poll(): ControlState {
    const left = this.down("left") || this.down("left2");
    const right = this.down("right") || this.down("right2");
    const up = this.down("up") || this.down("up2");
    const down = this.down("down") || this.down("down2");
    let axisX = (right ? 1 : 0) - (left ? 1 : 0);
    let axisY = (down ? 1 : 0) - (up ? 1 : 0);
    if (this.pointerId !== null) {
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
      baseX: JOYSTICK.baseX,
      baseY: JOYSTICK.baseY,
      knobX: this.knobX,
      knobY: this.knobY,
      dx: this.knobX - JOYSTICK.baseX,
      dy: this.knobY - JOYSTICK.baseY,
      active: this.pointerId !== null,
    };
  }

  destroy(): void {
    this.scene.input.off("pointerdown");
    this.scene.input.off("pointermove");
    this.scene.input.off("pointerup");
    this.scene.input.off("pointerupoutside");
    this.resetStick();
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

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.hideTouch) return;
    const { x, y } = pointer;
    if (this.inCircle(x, y, JOYSTICK.baseX, JOYSTICK.baseY, JOYSTICK.hitRadius)) {
      this.pointerId = pointer.id;
      this.updateStick(x, y);
      return;
    }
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

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.pointerId === pointer.id) {
      this.updateStick(pointer.x, pointer.y);
    }
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.pointerId === pointer.id) {
      this.resetStick();
    }
  }

  private updateStick(x: number, y: number): void {
    const knob = clampStickKnob(x, y, JOYSTICK.baseX, JOYSTICK.baseY, JOYSTICK.maxRadius);
    this.knobX = knob.knobX;
    this.knobY = knob.knobY;
    const curved = applyStickCurve(knob.rawX, knob.rawY);
    this.stickX = curved.x;
    this.stickY = curved.y;
  }

  private resetStick(): void {
    this.pointerId = null;
    this.stickX = 0;
    this.stickY = 0;
    this.knobX = JOYSTICK.baseX;
    this.knobY = JOYSTICK.baseY;
  }

  private inCircle(x: number, y: number, cx: number, cy: number, r: number): boolean {
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  }
}
