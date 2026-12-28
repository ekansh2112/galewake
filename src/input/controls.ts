import Phaser from "phaser";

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

export class GameControls {
  private readonly keys: Record<string, Phaser.Input.Keyboard.Key>;
  private pointerId: number | null = null;
  private stickX = 0;
  private stickY = 0;
  private attackQueued = false;
  private dashQueued = false;
  private echoQueued = false;
  private swapQueued = false;
  private interactQueued = false;
  private logQueued = false;
  private buildQueued = false;
  hideTouch = false;
  private readonly stickOrigin = { x: 122, y: 594 };
  private readonly buttons = {
    attack: { x: 1178, y: 598, r: 48 },
    dash: { x: 1068, y: 626, r: 38 },
    echo: { x: 1118, y: 512, r: 40 },
    log: { x: 986, y: 46, r: 28 },
    build: { x: 1055, y: 46, r: 28 },
    interact: { x: 1140, y: 440, r: 36 },
  };

  constructor(scene: Phaser.Scene) {
    const keyboard = scene.input.keyboard;
    if (!keyboard) {
      throw new Error("Keyboard input is required");
    }
    this.keys = keyboard.addKeys({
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
    }) as Record<string, Phaser.Input.Keyboard.Key>;

    scene.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.onPointerDown(pointer);
    });
    scene.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      this.onPointerMove(pointer);
    });
    scene.input.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      this.onPointerUp(pointer);
    });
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
    }
    const mag = Math.hypot(axisX, axisY);
    if (mag > 1) {
      axisX /= mag;
      axisY /= mag;
    }

    const state: ControlState = {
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
    return state;
  }

  stickVector(): { x: number; y: number } {
    return { x: this.stickX, y: this.stickY };
  }

  private down(name: string): boolean {
    return this.keys[name]?.isDown ?? false;
  }

  private just(name: string): boolean {
    const key = this.keys[name];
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
    const { x, y } = pointer;
    if (!this.hideTouch && this.inCircle(x, y, this.stickOrigin.x, this.stickOrigin.y, 78)) {
      this.pointerId = pointer.id;
      this.updateStick(x, y);
      return;
    }
    if (this.hideTouch) return;
    if (this.inCircle(x, y, this.buttons.attack.x, this.buttons.attack.y, this.buttons.attack.r)) {
      this.attackQueued = true;
    } else if (this.inCircle(x, y, this.buttons.dash.x, this.buttons.dash.y, this.buttons.dash.r)) {
      this.dashQueued = true;
    } else if (this.inCircle(x, y, this.buttons.echo.x, this.buttons.echo.y, this.buttons.echo.r)) {
      this.echoQueued = true;
    } else if (this.inCircle(x, y, this.buttons.log.x, this.buttons.log.y, this.buttons.log.r)) {
      this.logQueued = true;
    } else if (this.inCircle(x, y, this.buttons.build.x, this.buttons.build.y, this.buttons.build.r)) {
      this.buildQueued = true;
    } else if (this.inCircle(x, y, this.buttons.interact.x, this.buttons.interact.y, this.buttons.interact.r)) {
      this.interactQueued = true;
    }
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.pointerId === pointer.id) {
      this.updateStick(pointer.x, pointer.y);
    }
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.pointerId === pointer.id) {
      this.pointerId = null;
      this.stickX = 0;
      this.stickY = 0;
    }
  }

  private updateStick(x: number, y: number): void {
    const dx = x - this.stickOrigin.x;
    const dy = y - this.stickOrigin.y;
    const mag = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(1, mag / 54);
    this.stickX = (dx / mag) * clamped;
    this.stickY = (dy / mag) * clamped;
  }

  private inCircle(x: number, y: number, cx: number, cy: number, r: number): boolean {
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  }
}
