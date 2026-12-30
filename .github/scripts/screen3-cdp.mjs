#!/usr/bin/env node
import { execSync } from "node:child_process";

const action = process.argv[2] ?? "eval";
const expression = process.argv[3] ?? "window.__galewake?.scene ?? null";

function sh(cmd) {
  return execSync(cmd, { encoding: "utf8" }).trim();
}

function findSocket() {
  const unix = sh("adb shell cat /proc/net/unix");
  const match = unix.match(/webview_devtools_remote_\d+/);
  if (!match) throw new Error("webview debug socket not found");
  return match[0];
}

async function pageWs() {
  const socket = findSocket();
  try {
    sh("adb forward --remove tcp:9222");
  } catch {
    // Forward may not exist yet.
  }
  sh(`adb forward tcp:9222 localabstract:${socket}`);
  const pages = await fetch("http://127.0.0.1:9222/json").then((res) => res.json());
  const page = pages.find((entry) => entry.webSocketDebuggerUrl) ?? pages[0];
  if (!page?.webSocketDebuggerUrl) throw new Error("no WebView page");
  return page.webSocketDebuggerUrl;
}

function send(ws, id, method, params = {}) {
  ws.send(JSON.stringify({ id, method, params }));
}

async function withCdp(fn) {
  const url = await pageWs();
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", reject);
  });
  let nextId = 1;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  });
  const call = (method, params) =>
    new Promise((resolve) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, resolve);
      send(ws, id, method, params);
    });
  try {
    return await fn(call);
  } finally {
    ws.close();
  }
}

if (action === "eval") {
  const result = await withCdp(async (call) => {
    await call("Runtime.enable");
    return call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  });
  if (result.result?.exceptionDetails) {
    console.error(JSON.stringify(result.result.exceptionDetails));
    process.exit(1);
  }
  const value = result.result?.result?.value;
  process.stdout.write(typeof value === "string" ? value : JSON.stringify(value ?? null));
} else if (action === "multitouch-attack") {
  const joyX = Number(process.argv[3]);
  const joyY = Number(process.argv[4]);
  const walkX = Number(process.argv[5]);
  const walkY = Number(process.argv[6]);
  const atkX = Number(process.argv[7]);
  const atkY = Number(process.argv[8]);
  await withCdp(async (call) => {
    await call("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: joyX, y: joyY, id: 1 }],
    });
    await call("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: walkX, y: walkY, id: 1 }],
    });
    await new Promise((resolve) => setTimeout(resolve, 180));
    await call("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { x: walkX, y: walkY, id: 1 },
        { x: atkX, y: atkY, id: 2 },
      ],
    });
    await new Promise((resolve) => setTimeout(resolve, 80));
    await call("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [{ x: walkX, y: walkY, id: 1 }],
    });
    await new Promise((resolve) => setTimeout(resolve, 40));
    await call("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: walkX, y: walkY, id: 1 }],
    });
  });
} else if (action === "release-touches") {
  await withCdp(async (call) => {
    await call("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  });
} else if (action === "tap") {
  const x = Number(process.argv[3]);
  const y = Number(process.argv[4]);
  await withCdp(async (call) => {
    await call("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y, id: 1 }],
    });
    await new Promise((resolve) => setTimeout(resolve, 60));
    await call("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  });
} else {
  throw new Error(`unknown action ${action}`);
}
