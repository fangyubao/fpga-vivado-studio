#!/usr/bin/env node
/**
 * FPGA Vivado Studio — Native MCP Server (JSON-RPC 2.0 over Stdio)
 * Gives the Antigravity Agent direct, unrestricted access to:
 *  - Auto-detected FPGA/Zynq toolchains (Vivado, Vitis/XSCT, SDK, Quartus)
 *  - Persistent interactive `vivado -mode tcl` session (`vivado_exec_tcl`)
 *  - Auto-adaptive .xpr project loader (2020.2 -> 2019.2 transparent adaptation)
 *  - Interactive Vivado XSim control (launch, incremental run, force, get_value)
 *  - Quartus Tcl & Zynq XSCT execution
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { detectAllToolchains, parseXprMetadata } from './core/toolchain_detector.mjs';
import { sharedVivadoSession } from './core/vivado_runner.mjs';
import { analyzeProject } from './core/verilog_parser.mjs';
import { formatTranslatedLogs } from './core/log_translator.mjs';
import {
  callSidecarBridge,
  readLiveWorkspaceState,
  updateLiveWorkspaceState,
} from './core/workspace_sync.mjs';

const SERVER_INFO = {
  name: 'fpga-vivado-studio-mcp',
  version: '0.2.0',
};

const TOOLS = [
  {
    name: 'eda_detect_toolchains',
    description: '【识别本机开发工具】自动扫描并识别电脑上安装的 Vivado、Vitis、SDK、Quartus 及 ModelSim 等工具链的版本与可执行文件路径。(Auto-detect all installed FPGA and Zynq/SoC toolchains on this computer.)',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'vivado_open_project',
    description: '【打开/自适配 Vivado 工程】在常驻 Vivado Tcl 会话中打开 .xpr 工程。自动解决中文/括号路径报错，并在检测到高版本 .xpr（如 2020.2 在 2019.2 上打开）时自动降级重建适配工程。(Open a Vivado .xpr project with automatic version & path adaptation.)',
    inputSchema: {
      type: 'object',
      properties: {
        xprPath: { type: 'string', description: '.xpr 工程文件的绝对路径 (Absolute path to the .xpr project file).' },
        vivadoPath: { type: 'string', description: '可选：指定使用的 vivado.bat 路径 (Optional path to vivado.bat).' },
      },
      required: ['xprPath'],
    },
  },
  {
    name: 'vivado_exec_tcl',
    description: '【执行任意 Vivado Tcl 命令】在常驻内存的 `vivado -mode tcl` 会话中毫秒级执行任意单行或多行 Tcl 脚本，完整支持 Vivado 100% 功能（工程查询、RTL 预综合、逻辑综合、布局布线、生成比特流、IP 核与 Block Design、时序/资源报告、硬件烧录）。(Execute ANY arbitrary Vivado Tcl command in the persistent live session.)',
    inputSchema: {
      type: 'object',
      properties: {
        tcl: { type: 'string', description: '要执行的 Vivado Tcl 命令或脚本 (The Vivado Tcl command(s) to execute).' },
        timeoutMs: { type: 'number', description: '可选：超时毫秒数，默认 180000 (Optional timeout in ms).' },
        vivadoPath: { type: 'string', description: '可选：首次启动时指定的 vivado.bat 路径.' },
      },
      required: ['tcl'],
    },
  },
  {
    name: 'vivado_xsim_control',
    description: '【控制 Vivado XSim 交互仿真】在常驻会话中控制真实 XSim 仿真，支持免重编译无限续跑任意时长（如 "100 us"）、重置、强制引脚信号值、读取内部信号值。(Control real Vivado XSim interactively without recompiling on every run.)',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['launch', 'run', 'restart', 'force', 'get_value', 'list_signals', 'close'],
          description: 'XSim 操作类型：launch(启动) | run(续跑) | restart(重置) | force(强制赋值) | get_value(读值) | list_signals(列信号) | close(关闭).',
        },
        duration: { type: 'string', description: '当 action="run" 时的续跑时长，如 "500 ns", "100 us", "all".' },
        signal: { type: 'string', description: '当 action="force" 或 "get_value" 时的信号路径，如 "/tb_top_uart_packet/sys_rst_n".' },
        value: { type: 'string', description: '当 action="force" 时写入的数值，如 "1" 或 "0x55".' },
        scope: { type: 'string', description: '当 action="list_signals" 时的作用域，默认 "/*".' },
      },
      required: ['action'],
    },
  },
  {
    name: 'quartus_exec_tcl',
    description: '【执行 Quartus Tcl 脚本】调用本机自动识别到的 Intel/Altera Quartus `quartus_sh.exe` 执行 Tcl 脚本。(Execute an Intel/Altera Quartus Tcl script.)',
    inputSchema: {
      type: 'object',
      properties: {
        tcl: { type: 'string', description: 'Quartus Tcl 脚本内容.' },
        cwd: { type: 'string', description: '可选：工程工作目录.' },
      },
      required: ['tcl'],
    },
  },
  {
    name: 'zynq_xsct_exec',
    description: '【执行 Zynq Vitis/SDK XSCT 脚本】调用本机 Vitis/SDK `xsct.bat` 执行 Zynq-7000 或 Zynq UltraScale+ MPSoC 的 PS 端配置、FSBL 或 JTAG 调试脚本。(Execute a Xilinx Vitis/SDK XSCT Tcl script.)',
    inputSchema: {
      type: 'object',
      properties: {
        tcl: { type: 'string', description: 'XSCT Tcl 命令内容.' },
        cwd: { type: 'string', description: '可选：工作目录.' },
      },
      required: ['tcl'],
    },
  },
  {
    name: 'fpga_analyze_project',
    description: '【快速解析/实时同步 FPGA 工程】静态分析工程目录并提取 RTL 模块例化层级树、输入输出端口、FSM 状态机、引脚约束及工作台实时状态。若不传 projectDir，则直接读取用户在侧边栏工作台当前打开的实时工程与仿真状态；也可传入 stepCycles / layerMode 实时联动控制工作台波形。(Analyze or sync with the active FPGA project and live workbench state.)',
    inputSchema: {
      type: 'object',
      properties: {
        projectDir: { type: 'string', description: '可选：FPGA 工程目录的绝对路径；留空则自动读取用户在工作台当前打开的实时工程.' },
        module: { type: 'string', description: '可选：指定切换工作台当前激活的顶层模块.' },
        layerMode: { type: 'string', enum: ['current', 'children', 'full', 'ports'], description: '可选：同步切换实时仿真/时序图的分层显示模式.' },
        stepCycles: { type: 'number', description: '可选：在工作台实时仿真中自动推进指定时钟周期数.' },
      },
    },
  },
];

function runExternalTcl(exePath, args, cwd) {
  return new Promise((resolvePromise) => {
    execFile(exePath, args, { cwd: cwd || process.cwd(), encoding: 'utf-8', timeout: 180000, shell: true, windowsHide: true }, (err, stdout, stderr) => {
      const outStr = (stdout || '').trim();
      const errStr = (stderr || '').trim();
      resolvePromise({
        ok: !err,
        stdout: outStr,
        translatedStdout: formatTranslatedLogs(outStr, 'bi'),
        stderr: errStr,
        translatedStderr: errStr ? formatTranslatedLogs(errStr, 'bi') : '',
        error: err ? err.message : null,
      });
    });
  });
}

async function execVivadoTclSynced(tcl, timeoutMs = 180000, vivadoPath = null) {
  const bridged = await callSidecarBridge('vivado_tcl', { tcl, timeoutMs, vivadoPath });
  if (bridged) return bridged;
  if (vivadoPath && sharedVivadoSession.state === 'stopped') {
    await sharedVivadoSession.ensureStarted(vivadoPath);
  }
  const res = await sharedVivadoSession.evalTcl(tcl, timeoutMs);
  updateLiveWorkspaceState({
    vivadoState: {
      state: sharedVivadoSession.state,
      currentProject: sharedVivadoSession.currentProject,
      vivadoVersion: sharedVivadoSession.vivadoVersion,
    },
  }, 'agent', `Agent 执行 Vivado Tcl: ${String(tcl || '').slice(0, 40)}`);
  return res;
}

async function handleToolCall(name, args = {}) {
  if (name === 'eda_detect_toolchains') {
    return {
      ...detectAllToolchains(),
      liveWorkspace: readLiveWorkspaceState(),
    };
  }
  if (name === 'vivado_open_project') {
    const bridged = await callSidecarBridge('vivado_open', {
      xprPath: args.xprPath,
      vivadoPath: args.vivadoPath || null,
      timeoutMs: 125000,
    });
    if (bridged) return bridged;
    const res = await sharedVivadoSession.openProject(args.xprPath, args.vivadoPath || null);
    updateLiveWorkspaceState({
      xprPath: args.xprPath,
      vivadoState: {
        state: sharedVivadoSession.state,
        currentProject: sharedVivadoSession.currentProject,
        vivadoVersion: sharedVivadoSession.vivadoVersion,
      },
    }, 'agent', `Agent 在 Vivado 中打开工程 ${args.xprPath}`);
    return res;
  }
  if (name === 'vivado_exec_tcl') {
    return execVivadoTclSynced(args.tcl, args.timeoutMs || 180000, args.vivadoPath || null);
  }
  if (name === 'vivado_xsim_control') {
    const act = args.action;
    if (act === 'launch') {
      return execVivadoTclSynced('if {[current_sim -quiet] ne ""} { close_sim -force -quiet }\nlaunch_simulation -mode behavioral\nputs "SIM=[current_sim]"', 240000);
    }
    if (act === 'run') {
      const dur = args.duration || '1000 ns';
      return execVivadoTclSynced(`run ${dur}\nputs "SIM_TIME=[current_time]"`, 180000);
    }
    if (act === 'restart') {
      return execVivadoTclSynced(`restart\nputs "SIM_TIME=[current_time]"`, 60000);
    }
    if (act === 'force') {
      return execVivadoTclSynced(`add_force {${args.signal}} ${args.value}`, 30000);
    }
    if (act === 'get_value') {
      return execVivadoTclSynced(`get_value {${args.signal}}`, 30000);
    }
    if (act === 'list_signals') {
      const scope = args.scope || '/*';
      return execVivadoTclSynced(`get_objects -r ${scope}`, 30000);
    }
    if (act === 'close') {
      return execVivadoTclSynced(`close_sim -force -quiet`, 30000);
    }
    throw new Error(`Unknown vivado_xsim_control action: ${act}`);
  }
  if (name === 'quartus_exec_tcl') {
    const tc = detectAllToolchains();
    if (!tc.preferredQuartus) throw new Error('No Intel/Altera Quartus installation detected.');
    const dir = join(tmpdir(), 'fpga_studio_quartus');
    mkdirSync(dir, { recursive: true });
    const tclFile = join(dir, `q_${Date.now()}.tcl`);
    writeFileSync(tclFile, args.tcl, 'utf-8');
    return runExternalTcl(`"${tc.preferredQuartus.path}"`, ['-t', `"${tclFile}"`], args.cwd);
  }
  if (name === 'zynq_xsct_exec') {
    const tc = detectAllToolchains();
    const xsct = tc.preferredVitis?.companions?.xsct || tc.preferredVitis?.path;
    if (!xsct) throw new Error('No Xilinx Vitis / SDK XSCT installation detected.');
    const dir = join(tmpdir(), 'fpga_studio_xsct');
    mkdirSync(dir, { recursive: true });
    const tclFile = join(dir, `xsct_${Date.now()}.tcl`);
    writeFileSync(tclFile, args.tcl, 'utf-8');
    return runExternalTcl(`"${xsct}"`, [`"${tclFile}"`], args.cwd);
  }
  if (name === 'fpga_analyze_project') {
    const liveState = readLiveWorkspaceState();
    const targetDir = (args.projectDir && args.projectDir !== 'current') ? args.projectDir : liveState.projectDir;
    if (!targetDir) {
      const bridgeState = await callSidecarBridge('get_state', {});
      return bridgeState || { ok: true, liveWorkspace: liveState, message: '当前工作台尚未选择工程目录' };
    }
    // Sync with live running sidecar if available
    if (args.projectDir && args.projectDir !== liveState.projectDir) {
      await callSidecarBridge('switch_project', {
        projectDir: targetDir,
        module: args.module,
        layerMode: args.layerMode || 'children',
      });
    } else if (args.layerMode || args.stepCycles || args.module) {
      await callSidecarBridge('sim_control', {
        projectDir: targetDir,
        module: args.module,
        layerMode: args.layerMode,
        stepCycles: args.stepCycles,
      });
    }
    const a = analyzeProject(targetDir);
    const updatedState = updateLiveWorkspaceState({
      projectDir: targetDir,
      projectName: a.projectName,
      xprPath: a.xprPath || null,
      topModules: a.topModules || [],
      selectedModule: args.module || a.topModules?.[0] || liveState.selectedModule,
    }, 'agent', `Agent 同步分析工程 ${a.projectName}`);
    return {
      projectName: a.projectName,
      projectDir: targetDir,
      xprPath: a.xprPath,
      xprMetadata: a.xprPath ? parseXprMetadata(a.xprPath) : null,
      topModules: a.topModules,
      hierarchy: a.hierarchy,
      constraints: a.constraints,
      liveWorkspace: updatedState,
    };
  }
  throw new Error(`Unknown tool: ${name}`);
}

// ---------------------------------------------------------------------------
// Dual-Mode Stdio JSON-RPC 2.0 Transport (supports newline-delimited & Content-Length)
// ---------------------------------------------------------------------------

let useContentLength = false;
let rawBuf = Buffer.alloc(0);

function sendMessage(msg) {
  const json = JSON.stringify(msg);
  if (useContentLength) {
    const byteLen = Buffer.byteLength(json, 'utf-8');
    process.stdout.write(`Content-Length: ${byteLen}\r\n\r\n${json}`);
  } else {
    process.stdout.write(`${json}\n`);
  }
}

async function onJsonRpcMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  const { id, method, params } = msg;

  try {
    if (method === 'initialize') {
      sendMessage({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params?.protocolVersion || '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
      return;
    }
    if (method === 'notifications/initialized' || method === 'initialized') {
      return;
    }
    if (method === 'ping') {
      sendMessage({ jsonrpc: '2.0', id, result: {} });
      return;
    }
    if (method === 'tools/list') {
      sendMessage({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      return;
    }
    if (method === 'tools/call') {
      const res = await handleToolCall(params?.name, params?.arguments || {});
      sendMessage({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(res, null, 2) }],
          isError: res && res.ok === false,
        },
      });
      return;
    }
    if (id !== undefined) {
      sendMessage({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    }
  } catch (err) {
    if (id !== undefined) {
      sendMessage({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify({ ok: false, error: err.message }) }],
          isError: true,
        },
      });
    }
  }
}

process.stdin.on('data', (chunk) => {
  rawBuf = Buffer.concat([rawBuf, chunk]);

  while (rawBuf.length > 0) {
    const str = rawBuf.toString('utf-8');
    if (str.startsWith('Content-Length:')) {
      useContentLength = true;
      const headerEnd = rawBuf.indexOf('\r\n\r\n');
      if (headerEnd === -1) break;
      const header = rawBuf.slice(0, headerEnd).toString('utf-8');
      const m = /Content-Length:\s*(\d+)/i.exec(header);
      if (!m) break;
      const len = Number(m[1]);
      const bodyStart = headerEnd + 4;
      if (rawBuf.length < bodyStart + len) break;
      const body = rawBuf.slice(bodyStart, bodyStart + len).toString('utf-8');
      rawBuf = rawBuf.slice(bodyStart + len);
      try { onJsonRpcMessage(JSON.parse(body)); } catch {}
    } else {
      const nl = rawBuf.indexOf('\n');
      if (nl === -1) break;
      const line = rawBuf.slice(0, nl).toString('utf-8').trim();
      rawBuf = rawBuf.slice(nl + 1);
      if (!line) continue;
      try { onJsonRpcMessage(JSON.parse(line)); } catch {}
    }
  }
});
