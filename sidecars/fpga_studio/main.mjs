import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SidecarApp, Response } from 'sidecar_sdk';
import { analyzeProject, generateTimingDiagram } from './core/verilog_parser.mjs';
import {
  detectAllToolchains,
  detectVivadoInstallations,
  parseXprMetadata,
  sharedVivadoSession,
  VivadoJobManager,
} from './core/vivado_runner.mjs';
import { InteractiveSimSession } from './core/rtl_sim.mjs';
import { handleCodeAssistantChat } from './core/code_assistant.mjs';
import { buildProjectOverview } from './core/project_inspector.mjs';
import {
  readLiveWorkspaceState,
  startAgentBridgeServer,
  updateLiveWorkspaceState,
} from './core/workspace_sync.mjs';
import {
  createFpgaProject,
  createProjectFromWizard,
  FPGA_PARTS,
  generateRequirementQuestions,
  listProjects,
  loadSettings,
  openNativeFolderDialog,
  readSourceFile,
  saveSettings,
  saveSourceFile,
  scanReferenceLibrary,
} from './core/project_manager.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = new SidecarApp();
const vivadoJobs = new VivadoJobManager();
const analysisCache = new Map();
let simSession = null;

function getAnalysis(projectDir) {
  if (!analysisCache.has(projectDir)) {
    analysisCache.set(projectDir, analyzeProject(projectDir));
  }
  return analysisCache.get(projectDir);
}

// Static frontend assets (inline CSS & JS into index.html to prevent any WebView cache mismatch)
const NO_CACHE_HEADERS = { 'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0' };

app.page('/', () => {
  const html = readFileSync(join(__dirname, 'index.html'), 'utf-8');
  const css = readFileSync(join(__dirname, 'styles.css'), 'utf-8');
  const js = readFileSync(join(__dirname, 'app.js'), 'utf-8');
  const bundled = html
    .replace('<link rel="stylesheet" href="/styles.css">', `<style>\n${css}\n</style>`)
    .replace('<script src="/app.js"></script>', `<script>\n${js}\n</script>`);
  return new Response(bundled, { contentType: 'text/html; charset=utf-8', headers: NO_CACHE_HEADERS });
});
app.api('/styles.css', () => new Response(readFileSync(join(__dirname, 'styles.css'), 'utf-8'), { contentType: 'text/css; charset=utf-8', headers: NO_CACHE_HEADERS }), 'GET');
app.api('/app.js', () => new Response(readFileSync(join(__dirname, 'app.js'), 'utf-8'), { contentType: 'application/javascript; charset=utf-8', headers: NO_CACHE_HEADERS }), 'GET');

// --- Auto-Discovery, Settings & Project Wizard APIs ---
app.api('/api/toolchains', () => detectAllToolchains(), 'GET');
app.api('/api/settings', () => loadSettings(), 'GET');
app.api('/api/settings', (data) => saveSettings(data), 'POST');

app.api('/api/wizard/scan_ref', (data) => {
  return scanReferenceLibrary(typeof data.dir === 'string' ? data.dir : '');
}, 'GET');

app.api('/api/wizard/questions', (data) => {
  return generateRequirementQuestions(data || {});
}, 'POST');

app.api('/api/wizard/create', (data) => {
  try {
    return createProjectFromWizard(data || {});
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 400, contentType: 'application/json' });
  }
}, 'POST');

app.api('/api/dialog/folder', async (data) => {
  const res = await openNativeFolderDialog(typeof data.initial === 'string' ? data.initial : '');
  return new Response(JSON.stringify(res), { contentType: 'application/json; charset=utf-8', headers: NO_CACHE_HEADERS });
}, 'GET');

app.api('/api/dialog/folder', async (data) => {
  const res = await openNativeFolderDialog(typeof data.initial === 'string' ? data.initial : '');
  return new Response(JSON.stringify(res), { contentType: 'application/json; charset=utf-8', headers: NO_CACHE_HEADERS });
}, 'POST');

app.api('/api/parts', () => ({ parts: FPGA_PARTS }), 'GET');

app.api('/api/projects', (data) => {
  return listProjects(typeof data.root === 'string' ? data.root : '');
}, 'GET');

app.api('/api/project/create', (data) => {
  try {
    return createFpgaProject(data);
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 400, contentType: 'application/json' });
  }
}, 'POST');

app.api('/api/project/analyze', (data) => {
  const projectDir = typeof data.path === 'string' ? data.path.trim() : '';
  if (!projectDir || !existsSync(projectDir)) {
    return new Response(JSON.stringify({ error: 'Project directory not found' }), { status: 404, contentType: 'application/json' });
  }
  if (data.refresh === 'true') analysisCache.delete(projectDir);
  const analysis = getAnalysis(projectDir);
  const xprMeta = (analysis.xprPath && analysis.xprPath.toLowerCase().endsWith('.xpr')) ? parseXprMetadata(analysis.xprPath) : null;
  const overview = buildProjectOverview(analysis, xprMeta);
  updateLiveWorkspaceState({
    projectDir,
    projectName: analysis.projectName,
    xprPath: analysis.xprPath || null,
    topModules: analysis.topModules || [],
    selectedModule: analysis.topModules?.[0] || '',
  }, data.actor || 'ui', `加载工程 ${analysis.projectName}`);
  return { ...analysis, xprMeta, overview };
}, 'GET');

app.api('/api/file', (data) => {
  try {
    return readSourceFile(data.path);
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 404, contentType: 'application/json' });
  }
}, 'GET');

app.api('/api/file', (data) => {
  try {
    const res = saveSourceFile(data.path, data.content ?? '');
    analysisCache.clear();
    updateLiveWorkspaceState({}, data.actor || 'ui', `保存源码文件 ${data.path}`);
    return res;
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 400, contentType: 'application/json' });
  }
}, 'POST');

// --- Inline Bypass AI Code Chat (Explain / Diagnose / Modify Current Source File) ---
app.api('/api/ai/code_chat', (data) => {
  try {
    const res = handleCodeAssistantChat({
      filePath: data.filePath || '',
      code: data.code || '',
      selectedText: data.selectedText || '',
      prompt: data.prompt || '',
      mode: data.mode || 'auto',
    });
    updateLiveWorkspaceState({}, 'ui', `AI 旁路代码助手: ${String(data.prompt || data.mode || '分析代码').slice(0, 32)}`);
    return res;
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err.message }), { status: 400, contentType: 'application/json' });
  }
}, 'POST');

// --- Hierarchical Timing Diagram API ---
app.api('/api/timing', (data) => {
  const projectDir = typeof data.path === 'string' ? data.path.trim() : '';
  if (!projectDir || !existsSync(projectDir)) {
    return new Response(JSON.stringify({ error: 'Project directory not found' }), { status: 404, contentType: 'application/json' });
  }
  const analysis = getAnalysis(projectDir);
  const mod = data.module || analysis.topModules[0];
  const layer = data.layer || 'children';
  const cycles = Number(data.cycles) || 32;
  const clockCfg = data.clockCfg || {};
  const inputConfigs = data.inputConfigs || {};
  updateLiveWorkspaceState({
    projectDir,
    selectedModule: mod,
    timingConfig: { module: mod, layer, cycles, clockCfg, inputConfigs },
  }, data.actor || 'ui', `更新模块 ${mod} 分层时序图 (${layer})`);
  return generateTimingDiagram(analysis, mod, layer, cycles, clockCfg, inputConfigs);
}, 'POST');

// --- Interactive RTL Simulator APIs ---
function startOrResetSimSession(data = {}, actor = 'ui') {
  const projectDir = typeof data.path === 'string' ? data.path.trim() : '';
  if (!projectDir || !existsSync(projectDir)) {
    throw new Error('Project directory not found');
  }
  const analysis = getAnalysis(projectDir);
  const topMod = data.module || analysis.topModules[0];
  const layerMode = data.layerMode || 'children';
  simSession = new InteractiveSimSession(analysis, topMod, data.paramOverrides || {});
  simSession.layerMode = layerMode;
  if (data.periodNs) simSession.periodNs = Number(data.periodNs) || 10;
  simSession.initDefaultWatch();
  if ('uart_rxd' in simSession.inputs) {
    simSession.stepCycles(4);
    simSession.queueUartBytes('uart_rxd', [0x55], 10);
    simSession.stepCycles(36);
  } else {
    simSession.stepCycles(34);
  }
  const wf = simSession.getWaveformSlice(null, 0, 200, layerMode);
  updateLiveWorkspaceState({
    projectDir,
    projectName: analysis.projectName,
    simState: {
      running: true,
      topModule: simSession.topModuleName,
      layerMode,
      cycle: simSession.cycle,
      totalSamples: wf.totalSamples,
      inputs: wf.inputs,
    },
  }, actor, `启动 ${simSession.topModuleName} 实时分层仿真 (${layerMode})`);
  return {
    ok: true,
    topModule: simSession.topModuleName,
    layerMode,
    catalog: simSession.getCatalog(),
    waveform: wf,
  };
}

app.api('/api/sim/start', (data) => {
  try {
    return startOrResetSimSession(data || {}, data?.actor || 'ui');
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 400, contentType: 'application/json' });
  }
}, 'POST');

app.api('/api/sim/layer', (data) => {
  if (!simSession) return new Response(JSON.stringify({ error: 'Simulation not started' }), { status: 400, contentType: 'application/json' });
  const layerMode = data.layerMode || 'children';
  const win = Number(data.window) || 160;
  const startIdx = Math.max(0, simSession.history.length - win);
  const wf = simSession.getWaveformSlice(null, startIdx, win, layerMode);
  updateLiveWorkspaceState({
    simState: {
      running: true,
      topModule: simSession.topModuleName,
      layerMode,
      cycle: simSession.cycle,
      totalSamples: wf.totalSamples,
      inputs: wf.inputs,
    },
  }, data.actor || 'ui', `切换实时仿真分层模式为 ${layerMode}`);
  return {
    ok: true,
    layerMode,
    watchedSignals: simSession.watchedSignals.map((w) => w.path),
    waveform: wf,
  };
}, 'POST');

app.api('/api/sim/step', (data) => {
  if (!simSession) return new Response(JSON.stringify({ error: 'Simulation not started' }), { status: 400, contentType: 'application/json' });
  const cycles = Number(data.cycles) || 1;
  const stopExpr = typeof data.stopExpr === 'string' && data.stopExpr.trim() ? data.stopExpr.trim() : null;
  const res = simSession.stepCycles(cycles, stopExpr);
  const win = Number(data.window) || 160;
  const startIdx = Math.max(0, simSession.history.length - win);
  const wf = simSession.getWaveformSlice(data.signals || null, startIdx, win, data.layerMode || null);
  updateLiveWorkspaceState({
    simState: {
      running: true,
      topModule: simSession.topModuleName,
      layerMode: simSession.layerMode || 'children',
      cycle: simSession.cycle,
      totalSamples: wf.totalSamples,
      inputs: wf.inputs,
    },
  }, data.actor || 'ui', `实时仿真推进 +${cycles} 周期 (当前第 ${simSession.cycle} 拍)`);
  return {
    ...res,
    waveform: wf,
  };
}, 'POST');

app.api('/api/sim/input', (data) => {
  if (!simSession) return new Response(JSON.stringify({ error: 'Simulation not started' }), { status: 400, contentType: 'application/json' });
  simSession.setInput(data.signal, data.value);
  simSession.evalCombinationalAll(simSession.rootInst);
  const startIdx = Math.max(0, simSession.history.length - 160);
  const wf = simSession.getWaveformSlice(data.signals || null, startIdx, 160);
  updateLiveWorkspaceState({
    simState: {
      running: true,
      topModule: simSession.topModuleName,
      layerMode: simSession.layerMode || 'children',
      cycle: simSession.cycle,
      totalSamples: wf.totalSamples,
      inputs: wf.inputs,
    },
  }, data.actor || 'ui', `翻转输入引脚 ${data.signal}=${data.value}`);
  return { ok: true, waveform: wf };
}, 'POST');

app.api('/api/sim/uart', (data) => {
  if (!simSession) return new Response(JSON.stringify({ error: 'Simulation not started' }), { status: 400, contentType: 'application/json' });
  const bytes = String(data.hex || '').trim().split(/[\s,]+/).filter(Boolean).map((h) => parseInt(h.replace(/^0x/i, ''), 16) & 0xff);
  const totalCycles = simSession.queueUartBytes(data.signal || 'uart_rxd', bytes, Math.max(2, Number(data.cyclesPerBit) || 10));
  return { ok: true, queuedBytes: bytes.length, estimatedCycles: totalCycles };
}, 'POST');

app.api('/api/sim/waveform', (data) => {
  if (!simSession) return new Response(JSON.stringify({ error: 'Simulation not started' }), { status: 400, contentType: 'application/json' });
  const signals = typeof data.signals === 'string' && data.signals ? data.signals.split(',') : null;
  const layerMode = typeof data.layerMode === 'string' && data.layerMode ? data.layerMode : null;
  return simSession.getWaveformSlice(signals, Number(data.from) || 0, Math.min(500, Number(data.limit) || 160), layerMode);
}, 'GET');

app.api('/api/sim/vcd', () => {
  if (!simSession) return new Response('Simulation not started', { status: 400 });
  return new Response(simSession.exportVcd(), {
    contentType: 'text/plain',
    headers: { 'Content-Disposition': `attachment; filename="${simSession.topModuleName}.vcd"` },
  });
}, 'GET');

// --- Real-Time Workspace Sync API (UI <-> Agent Bidirectional Sync) ---
app.api('/api/workspace/sync', () => {
  const st = readLiveWorkspaceState();
  const viv = vivadoJobs.status();
  return {
    ...st,
    vivadoState: {
      state: viv.rawState,
      currentProject: viv.currentProject,
      vivadoVersion: viv.vivadoVersion,
      logCount: viv.logs?.length || 0,
    },
    hasActiveSim: Boolean(simSession),
  };
}, 'GET');

app.api('/api/workspace/sync', (data) => {
  return updateLiveWorkspaceState(data || {}, data?.actor || 'ui', data?.summary || '界面状态同步');
}, 'POST');

// --- Persistent Vivado Bridge & Full Tcl REPL APIs ---
app.api('/api/vivado/versions', () => ({
  versions: detectVivadoInstallations(),
  toolchains: detectAllToolchains(),
}), 'GET');

app.api('/api/vivado/status', () => vivadoJobs.status(), 'GET');

app.api('/api/vivado/open', async (data) => {
  try {
    const res = await sharedVivadoSession.openProject(data.xprPath, data.vivadoPath || null);
    updateLiveWorkspaceState({
      xprPath: data.xprPath,
      vivadoState: {
        state: sharedVivadoSession.state,
        currentProject: sharedVivadoSession.currentProject,
        vivadoVersion: sharedVivadoSession.vivadoVersion,
      },
    }, data.actor || 'ui', `在 Vivado 中打开工程 ${data.xprPath}`);
    return res;
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 400, contentType: 'application/json' });
  }
}, 'POST');

app.api('/api/vivado/tcl', async (data) => {
  try {
    const res = await vivadoJobs.evalTcl({
      vivadoPath: data.vivadoPath,
      tcl: data.tcl,
      timeoutMs: data.timeoutMs,
    });
    updateLiveWorkspaceState({
      vivadoState: {
        state: sharedVivadoSession.state,
        currentProject: sharedVivadoSession.currentProject,
        vivadoVersion: sharedVivadoSession.vivadoVersion,
      },
    }, data.actor || 'ui', `执行 Vivado Tcl: ${String(data.tcl || '').slice(0, 40)}`);
    return res;
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 400, contentType: 'application/json' });
  }
}, 'POST');

app.api('/api/vivado/run', (data) => {
  try {
    const res = vivadoJobs.start({
      vivadoPath: data.vivadoPath,
      action: data.action,
      xprPath: data.xprPath,
      customTcl: data.customTcl,
    });
    updateLiveWorkspaceState({
      vivadoState: {
        state: sharedVivadoSession.state,
        currentProject: sharedVivadoSession.currentProject,
        vivadoVersion: sharedVivadoSession.vivadoVersion,
      },
    }, data.actor || 'ui', `启动 Vivado 流程: ${data.action}`);
    return res;
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 400, contentType: 'application/json' });
  }
}, 'POST');

app.api('/api/vivado/stop', () => {
  const res = vivadoJobs.stop();
  updateLiveWorkspaceState({
    vivadoState: { state: 'stopped', currentProject: null, vivadoVersion: null },
  }, 'ui', '停止常驻 Vivado 会话');
  return res;
}, 'POST');

// Start internal localhost IPC bridge so Agent MCP calls share the exact same live memory & UI state
startAgentBridgeServer(async (_url, payload) => {
  const { action } = payload || {};
  if (action === 'get_state') {
    const st = readLiveWorkspaceState();
    const viv = vivadoJobs.status();
    return {
      ok: true,
      workspace: st,
      simWaveform: simSession ? simSession.getWaveformSlice(null, Math.max(0, simSession.history.length - 40), 40) : null,
      vivado: viv,
    };
  }
  if (action === 'switch_project') {
    const projectDir = payload.projectDir;
    if (!projectDir || !existsSync(projectDir)) throw new Error(`Project directory not found: ${projectDir}`);
    analysisCache.delete(projectDir);
    const analysis = getAnalysis(projectDir);
    saveSettings({ lastProjectDir: projectDir });
    const simRes = startOrResetSimSession({
      path: projectDir,
      module: payload.module || analysis.topModules[0],
      layerMode: payload.layerMode || 'children',
    }, 'agent');
    const st = updateLiveWorkspaceState({
      projectDir,
      projectName: analysis.projectName,
      xprPath: analysis.xprPath || null,
      topModules: analysis.topModules || [],
      selectedModule: payload.module || analysis.topModules[0] || '',
      activeView: payload.activeView || 'workspace',
    }, 'agent', `Agent 切换工程至 ${analysis.projectName}`);
    return { ok: true, workspace: st, analysis, sim: simRes };
  }
  if (action === 'sim_control') {
    const st = readLiveWorkspaceState();
    const projectDir = payload.projectDir || st.projectDir;
    if (!simSession && projectDir) {
      startOrResetSimSession({ path: projectDir, module: payload.module, layerMode: payload.layerMode || 'children' }, 'agent');
    }
    if (!simSession) throw new Error('Simulation not started and no active projectDir');
    if (payload.layerMode) {
      simSession.getWaveformSlice(null, 0, 160, payload.layerMode);
    }
    if (payload.setInput && typeof payload.setInput === 'object') {
      for (const [k, v] of Object.entries(payload.setInput)) simSession.setInput(k, v);
      simSession.evalCombinationalAll(simSession.rootInst);
    }
    if (payload.stepCycles) {
      simSession.stepCycles(Number(payload.stepCycles) || 20, payload.stopExpr || null);
    }
    const wf = simSession.getWaveformSlice(null, Math.max(0, simSession.history.length - 120), 120);
    const nextSt = updateLiveWorkspaceState({
      activeView: payload.openView ? 'sim' : st.activeView,
      simState: {
        running: true,
        topModule: simSession.topModuleName,
        layerMode: simSession.layerMode || 'children',
        cycle: simSession.cycle,
        totalSamples: wf.totalSamples,
        inputs: wf.inputs,
      },
    }, 'agent', `Agent 控制实时仿真 (${simSession.topModuleName}, 周期=${simSession.cycle}, 层级=${simSession.layerMode})`);
    return { ok: true, workspace: nextSt, waveform: wf };
  }
  if (action === 'vivado_open') {
    const res = await sharedVivadoSession.openProject(payload.xprPath, payload.vivadoPath || null);
    updateLiveWorkspaceState({
      xprPath: payload.xprPath,
      vivadoState: {
        state: sharedVivadoSession.state,
        currentProject: sharedVivadoSession.currentProject,
        vivadoVersion: sharedVivadoSession.vivadoVersion,
      },
    }, 'agent', `Agent 在常驻 Vivado 中打开工程 ${payload.xprPath}`);
    return res;
  }
  if (action === 'vivado_tcl') {
    const res = await vivadoJobs.evalTcl({
      vivadoPath: payload.vivadoPath,
      tcl: payload.tcl,
      timeoutMs: payload.timeoutMs,
    });
    updateLiveWorkspaceState({
      vivadoState: {
        state: sharedVivadoSession.state,
        currentProject: sharedVivadoSession.currentProject,
        vivadoVersion: sharedVivadoSession.vivadoVersion,
      },
    }, 'agent', `Agent 执行 Vivado Tcl: ${String(payload.tcl || '').slice(0, 40)}`);
    return res;
  }
  return { ok: false, error: `Unknown bridge action: ${action}` };
});

app.run();
