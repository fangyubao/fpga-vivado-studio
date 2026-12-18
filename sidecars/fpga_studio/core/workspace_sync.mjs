import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STATE_FILE = join(__dirname, '..', '.live_workspace_state.json');
const BRIDGE_FILE = join(__dirname, '..', '.sidecar_bridge.json');

const DEFAULT_STATE = {
  version: 1,
  updatedAt: new Date().toISOString(),
  lastActor: 'ui',
  lastActionSummary: '初始化工作台',
  projectDir: '',
  projectName: '',
  xprPath: null,
  topModules: [],
  selectedModule: '',
  activeView: 'home',
  timingConfig: {
    module: '',
    layer: 'children',
    cycles: 32,
    clockCfg: { freqValue: 50, freqUnit: 'MHz' },
    inputConfigs: {},
  },
  simState: {
    running: false,
    topModule: '',
    layerMode: 'children',
    cycle: 0,
    totalSamples: 0,
    inputs: {},
  },
  vivadoState: {
    state: 'stopped',
    currentProject: null,
    vivadoVersion: null,
  },
};

let memoryState = null;

export function readLiveWorkspaceState() {
  try {
    if (existsSync(STATE_FILE)) {
      const parsed = JSON.parse(readFileSync(STATE_FILE, 'utf-8'));
      memoryState = { ...DEFAULT_STATE, ...parsed };
      return memoryState;
    }
  } catch {
    // ignore corrupt read
  }
  if (!memoryState) {
    memoryState = { ...DEFAULT_STATE };
  }
  return memoryState;
}

export function updateLiveWorkspaceState(patch = {}, actor = 'ui', actionSummary = '') {
  const cur = readLiveWorkspaceState();
  const next = {
    ...cur,
    ...patch,
    timingConfig: patch.timingConfig ? { ...cur.timingConfig, ...patch.timingConfig } : cur.timingConfig,
    simState: patch.simState ? { ...cur.simState, ...patch.simState } : cur.simState,
    vivadoState: patch.vivadoState ? { ...cur.vivadoState, ...patch.vivadoState } : cur.vivadoState,
    version: (Number(cur.version) || 1) + 1,
    updatedAt: new Date().toISOString(),
    lastActor: actor,
    lastActionSummary: actionSummary || cur.lastActionSummary,
  };
  memoryState = next;
  try {
    writeFileSync(STATE_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // ignore write error
  }
  return next;
}

/**
 * Starts a localhost-only IPC HTTP bridge inside `main.mjs` so that `mcp_server.mjs`
 * (the Agent's MCP server process) shares the exact same live in-memory `simSession`,
 * `sharedVivadoSession`, `analysisCache`, and UI workspace state in real time.
 */
export function startAgentBridgeServer(routeHandler) {
  const srv = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const bodyStr = Buffer.concat(chunks).toString('utf-8');
      const payload = bodyStr ? JSON.parse(bodyStr) : {};
      const result = await routeHandler(req.url || '/', payload);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(result ?? { ok: true }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
  });

  srv.listen(0, '127.0.0.1', () => {
    const addr = srv.address();
    if (addr && typeof addr === 'object') {
      try {
        writeFileSync(BRIDGE_FILE, JSON.stringify({
          port: addr.port,
          pid: process.pid,
          startedAt: new Date().toISOString(),
        }, null, 2), 'utf-8');
      } catch {}
    }
  });

  srv.unref();
  return srv;
}

/**
 * Called by `mcp_server.mjs` to forward Agent tool calls directly into the running
 * Sidecar Workbench process (`main.mjs`) for 100% real-time synchronization.
 */
export async function callSidecarBridge(action, payload = {}) {
  try {
    if (!existsSync(BRIDGE_FILE)) return null;
    const info = JSON.parse(readFileSync(BRIDGE_FILE, 'utf-8'));
    if (!info?.port) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), payload.timeoutMs || 185000);
    const resp = await fetch(`http://127.0.0.1:${info.port}/bridge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}
