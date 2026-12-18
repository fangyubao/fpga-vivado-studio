import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';

const VERILOG_KEYWORDS = new Set([
  'module', 'endmodule', 'input', 'output', 'inout', 'wire', 'reg', 'logic',
  'integer', 'real', 'time', 'parameter', 'localparam', 'genvar', 'generate',
  'endgenerate', 'begin', 'end', 'if', 'else', 'case', 'casex', 'casez',
  'endcase', 'default', 'for', 'while', 'repeat', 'forever', 'always',
  'always_ff', 'always_comb', 'always_latch', 'initial', 'assign', 'deassign',
  'force', 'release', 'function', 'endfunction', 'task', 'endtask', 'posedge',
  'negedge', 'or', 'and', 'not', 'nand', 'nor', 'xor', 'xnor', 'buf', 'supply0',
  'supply1', 'signed', 'unsigned', 'return', 'typedef', 'struct', 'enum'
]);

const SKIP_DIRS = new Set([
  '.Xil', '.cache', '.hw', '.ip_user_files', '.sim', 'runs', '.runs',
  'ip_user_files', 'managed_ip_project', 'node_modules', '.git'
]);

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/gm, '');
}

export function scanProjectFiles(projectDir) {
  const result = {
    projectDir,
    xprFiles: [],
    rtlFiles: [],
    simFiles: [],
    xdcFiles: [],
  };

  function walk(dir, depth = 0) {
    if (depth > 6) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) {
        if (SKIP_DIRS.has(ent.name) || ent.name.endsWith('.runs') || ent.name.endsWith('.sim') || ent.name.endsWith('.ip_user_files') || ent.name.endsWith('.cache')) {
          continue;
        }
        walk(full, depth + 1);
      } else if (ent.isFile()) {
        const ext = extname(ent.name).toLowerCase();
        const rel = relative(projectDir, full);
        if (ext === '.xpr') {
          result.xprFiles.push({ name: ent.name, path: full, rel });
        } else if (ext === '.xdc') {
          result.xdcFiles.push({ name: ent.name, path: full, rel });
        } else if (ext === '.v' || ext === '.sv') {
          const lower = ent.name.toLowerCase();
          if (lower === 'glbl.v') continue;
          if (lower.startsWith('tb_') || lower.endsWith('_tb.v') || rel.toLowerCase().includes(`${sepOrSlash('sim')}`)) {
            result.simFiles.push({ name: ent.name, path: full, rel });
          } else {
            result.rtlFiles.push({ name: ent.name, path: full, rel });
          }
        }
      }
    }
  }

  function sepOrSlash(s) { return s; }
  walk(projectDir);
  return result;
}

function parseModuleBlock(rawBlock, fileInfo) {
  const clean = stripComments(rawBlock);
  const headerMatch = /^\s*module\s+([a-zA-Z_][a-zA-Z0-9_$]*)\s*(?:#\s*\(([\s\S]*?)\))?\s*\(([\s\S]*?)\)\s*;/m.exec(clean);
  if (!headerMatch) return null;

  const moduleName = headerMatch[1];
  const portListText = headerMatch[3] || '';
  const bodyStart = headerMatch.index + headerMatch[0].length;
  const bodyText = clean.slice(bodyStart);

  // Parse ports (supports ANSI & non-ANSI)
  const ports = [];
  const portMap = new Map();

  // Check if ANSI style (contains input/output/inout inside header)
  if (/\b(input|output|inout)\b/.test(portListText)) {
    const lines = portListText.split(',');
    let lastDir = 'input';
    let lastWidth = '1';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      const dirMatch = /\b(input|output|inout)\b/.exec(line);
      if (dirMatch) lastDir = dirMatch[1];
      const widthMatch = /\[([^\]]+)\]/.exec(line);
      if (widthMatch) lastWidth = `[${widthMatch[1].trim()}]`;
      else if (dirMatch) lastWidth = '1';

      const nameMatch = /([a-zA-Z_][a-zA-Z0-9_$]*)\s*(?:=.*)?$/.exec(line);
      if (nameMatch) {
        const p = { name: nameMatch[1], dir: lastDir, width: lastWidth };
        ports.push(p);
        portMap.set(p.name, p);
      }
    }
  } else {
    // Non-ANSI: parse port names from header, then declarations in body
    const names = portListText.split(',').map((s) => s.trim()).filter(Boolean);
    for (const n of names) {
      const p = { name: n, dir: 'input', width: '1' };
      ports.push(p);
      portMap.set(n, p);
    }
    const declRe = /\b(input|output|inout)\s+(?:wire|reg|logic)?\s*(?:\[([^\]]+)\])?\s*([^;]+);/g;
    let dm;
    while ((dm = declRe.exec(bodyText)) !== null) {
      const dir = dm[1];
      const width = dm[2] ? `[${dm[2].trim()}]` : '1';
      for (const n of dm[3].split(',')) {
        const cleanName = n.trim().replace(/\s*=.*$/, '');
        if (portMap.has(cleanName)) {
          portMap.get(cleanName).dir = dir;
          portMap.get(cleanName).width = width;
        }
      }
    }
  }

  // Parse parameters / localparams (often FSM states)
  const params = [];
  const paramRe = /\b(?:localparam|parameter)\s+(?:\[[^\]]+\]\s+)?([a-zA-Z_][a-zA-Z0-9_$]*)\s*=\s*([^;,)]+)/g;
  let pm;
  while ((pm = paramRe.exec(clean)) !== null) {
    params.push({ name: pm[1], value: pm[2].trim() });
  }

  // Parse internal regs/wires (especially state registers)
  const internals = [];
  const sigRe = /\b(reg|wire|logic)\s+(?:\[([^\]]+)\])?\s*([^;]+);/g;
  let sm;
  while ((sm = sigRe.exec(bodyText)) !== null) {
    const kind = sm[1];
    const width = sm[2] ? `[${sm[2].trim()}]` : '1';
    for (const part of sm[3].split(',')) {
      const name = part.trim().replace(/\s*=.*$/, '').replace(/\[.*\]$/, '');
      if (name && !portMap.has(name) && !VERILOG_KEYWORDS.has(name)) {
        internals.push({ name, kind, width });
      }
    }
  }

  // Detect FSM state names from case(...) or state-like params
  const stateParams = params.filter((p) =>
    /^(?:ST_|STATE_|S_|IDLE|START|STOP|DATA|WAIT|DONE|READ|WRITE|INIT|CHECK|ACK|TX|RX)/i.test(p.name)
  );
  const hasFsm = /\bcase\s*\([^)]*(?:state|st|fsm|c_state|n_state|cur_state)[^)]*\)/i.test(bodyText) || stateParams.length >= 2;

  // Parse module instantiations: <mod_type> [#(...)] <inst_name> ( ... );
  const instances = [];
  const instRe = /(?:^|[;\n])\s*([a-zA-Z_][a-zA-Z0-9_$]*)\s*(?:#\s*\([\s\S]*?\))?\s+([a-zA-Z_][a-zA-Z0-9_$]*)\s*\(([\s\S]*?)\)\s*;/g;
  let im;
  while ((im = instRe.exec(bodyText)) !== null) {
    const modType = im[1];
    const instName = im[2];
    const connText = im[3];
    if (VERILOG_KEYWORDS.has(modType) || VERILOG_KEYWORDS.has(instName)) continue;
    // Heuristic: instantiations usually use named port connections `.port(sig)` or have >=1 comma
    const connections = [];
    const connRe = /\.([a-zA-Z_][a-zA-Z0-9_$]*)\s*\(\s*([^)]*)\s*\)/g;
    let cm;
    while ((cm = connRe.exec(connText)) !== null) {
      connections.push({ port: cm[1], signal: cm[2].trim() });
    }
    if (connections.length > 0 || !connText.includes(';')) {
      instances.push({ module: modType, instance: instName, connections });
    }
  }

  return {
    name: moduleName,
    file: fileInfo.rel,
    fullPath: fileInfo.path,
    ports,
    params,
    internals: internals.slice(0, 40),
    stateNames: stateParams.map((p) => p.name),
    hasFsm,
    instances,
  };
}

export function parseXdcConstraints(xdcFiles) {
  const constraints = [];
  for (const f of xdcFiles) {
    let text = '';
    try {
      text = readFileSync(f.path, 'utf-8');
    } catch {
      continue;
    }
    const pinMap = new Map();
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const pkg = /PACKAGE_PIN\s+([A-Za-z0-9_]+).*?\[get_ports\s+\{?([^}\]]+)\}?\]/.exec(trimmed);
      if (pkg) {
        const port = pkg[2].trim();
        const cur = pinMap.get(port) || { port, pin: '', iostandard: '', file: f.name };
        cur.pin = pkg[1];
        pinMap.set(port, cur);
      }
      const ios = /IOSTANDARD\s+([A-Za-z0-9_]+).*?\[get_ports\s+\{?([^}\]]+)\}?\]/.exec(trimmed);
      if (ios) {
        const port = ios[2].trim();
        const cur = pinMap.get(port) || { port, pin: '', iostandard: '', file: f.name };
        cur.iostandard = ios[1];
        pinMap.set(port, cur);
      }
    }
    constraints.push(...pinMap.values());
  }
  return constraints;
}

export function analyzeProject(projectDir) {
  const files = scanProjectFiles(projectDir);
  const modules = {};

  for (const f of files.rtlFiles) {
    let content = '';
    try {
      content = readFileSync(f.path, 'utf-8');
    } catch {
      continue;
    }
    const modBlocks = content.match(/\bmodule\b[\s\S]*?\bendmodule\b/g) || [];
    for (const block of modBlocks) {
      const parsed = parseModuleBlock(block, f);
      if (parsed) {
        modules[parsed.name] = parsed;
      }
    }
  }

  // Determine Top module(s) = modules not instantiated by any other parsed module
  const instantiated = new Set();
  for (const mod of Object.values(modules)) {
    for (const inst of mod.instances) {
      instantiated.add(inst.module);
    }
  }

  let topModules = Object.keys(modules).filter((m) => !instantiated.has(m));
  if (topModules.length === 0) {
    topModules = Object.keys(modules).slice(0, 1);
  }

  // Prefer module matching project folder or starting with top_
  const projBase = basename(projectDir).replace(/^\d+_/, '');
  topModules.sort((a, b) => {
    const aScore = (a.includes(projBase) ? 2 : 0) + (a.startsWith('top') ? 1 : 0);
    const bScore = (b.includes(projBase) ? 2 : 0) + (b.startsWith('top') ? 1 : 0);
    return bScore - aScore;
  });

  function buildTree(modName, instName = null, depth = 0, seen = new Set()) {
    const mod = modules[modName];
    const node = {
      module: modName,
      instance: instName || modName,
      depth,
      resolved: Boolean(mod),
      file: mod ? mod.file : null,
      portCount: mod ? mod.ports.length : 0,
      hasFsm: mod ? mod.hasFsm : false,
      children: [],
    };
    if (!mod || depth >= 5 || seen.has(modName)) return node;
    const nextSeen = new Set(seen);
    nextSeen.add(modName);
    for (const inst of mod.instances) {
      node.children.push(buildTree(inst.module, inst.instance, depth + 1, nextSeen));
    }
    return node;
  }

  const hierarchy = topModules.map((t) => buildTree(t));
  const constraints = parseXdcConstraints(files.xdcFiles);

  return {
    projectDir,
    projectName: basename(projectDir),
    xprPath: files.xprFiles[0]?.path || null,
    files,
    topModules,
    modules,
    hierarchy,
    constraints,
  };
}

function classifySignal(name, width) {
  const n = name.toLowerCase();
  if (/(^|_)clk($|_)|clock/.test(n)) return 'clk';
  if (/(^|_)rst($|_)|reset/.test(n)) return 'rst';
  if (/valid|en$|enable|start|req|trig|tx_en|rx_done|done|ack|ready/.test(n)) return 'ctrl';
  if (/state|fsm|st_/.test(n)) return 'fsm';
  if (/led|pwm|out/.test(n) && width === '1') return 'pulse';
  if (width !== '1' || /data|addr|cmd|byte|din|dout|tx_data|rx_data|cnt/.test(n)) return 'bus';
  return 'bit';
}

function buildWaveForSignal(sig, cycles, offset = 0, stateNames = []) {
  const kind = classifySignal(sig.name, sig.width);
  const len = cycles;
  const n = sig.name.toLowerCase();

  if (kind === 'clk') {
    return { name: sig.name, wave: 'p' + '.'.repeat(len - 1) };
  }
  if (kind === 'rst') {
    const activeLow = n.endsWith('_n') || n.includes('rst_n');
    const init = activeLow ? '0' : '1';
    const steady = activeLow ? '1' : '0';
    return { name: sig.name, wave: init + init + steady + '.'.repeat(Math.max(0, len - 3)) };
  }
  if (kind === 'fsm') {
    const states = stateNames.length >= 2 ? stateNames : ['IDLE', 'ACTIVE', 'DONE'];
    let wave = '';
    const data = [];
    let idx = 0;
    for (let i = 0; i < len; i++) {
      if (i === 0) {
        wave += '=';
        data.push(states[0]);
      } else if (i >= 3 + offset && (i - 3 - offset) % 3 === 0 && idx + 1 < states.length) {
        idx++;
        wave += '=';
        data.push(states[idx]);
      } else {
        wave += '.';
      }
    }
    return { name: sig.name, wave, data };
  }
  if (kind === 'ctrl') {
    const isAck = /done|ack|ready/.test(n);
    const pulseAt = Math.min(len - 2, (isAck ? 6 : 3) + offset);
    let wave = '0'.repeat(Math.max(0, pulseAt)) + '1' + '0'.repeat(Math.max(0, len - pulseAt - 1));
    return { name: sig.name, wave: wave.slice(0, len) };
  }
  if (kind === 'bus') {
    const startAt = Math.min(len - 3, 3 + offset);
    let wave = 'x'.repeat(Math.max(0, startAt));
    const data = [];
    const vals = ['D0', 'D1', 'D2', 'D3'];
    let v = 0;
    for (let i = startAt; i < len; i++) {
      if ((i - startAt) % 2 === 0 && v < vals.length) {
        wave += '=';
        data.push(vals[v++]);
      } else {
        wave += '.';
      }
    }
    return { name: `${sig.name}${sig.width !== '1' ? sig.width : ''}`, wave: wave.slice(0, len), data };
  }
  if (kind === 'pulse') {
    const t = Math.min(len - 2, 4 + offset);
    let wave = '0'.repeat(t) + '1010'.slice(0, Math.max(0, len - t));
    while (wave.length < len) wave += '.';
    return { name: sig.name, wave: wave.slice(0, len) };
  }
  // generic 1-bit
  const t = Math.min(len - 2, 3 + offset);
  const wave = '0'.repeat(t) + '1' + '.'.repeat(Math.max(0, len - t - 1));
  return { name: sig.name, wave: wave.slice(0, len) };
}

export function generateTimingDiagram(analysis, targetModuleName, layerMode = 'children', cycles = 14) {
  const mod = analysis.modules[targetModuleName] || analysis.modules[analysis.topModules[0]];
  if (!mod) {
    return { error: `Module "${targetModuleName}" not found`, signal: [] };
  }

  const signals = [];

  // 1. Current module ports (clocks & resets first, then inputs, then outputs)
  const sortedPorts = [...mod.ports].sort((a, b) => {
    const rank = (p) => {
      const k = classifySignal(p.name, p.width);
      if (k === 'clk') return 0;
      if (k === 'rst') return 1;
      return p.dir === 'input' ? 2 : 3;
    };
    return rank(a) - rank(b);
  });

  const currentGroup = [mod.name];
  for (const p of sortedPorts.slice(0, 10)) {
    currentGroup.push(buildWaveForSignal(p, cycles, 0, mod.stateNames));
  }

  // Add FSM state if detected in current module
  if (mod.hasFsm) {
    const fsmSig = mod.internals.find((s) => /state|fsm|st/i.test(s.name)) || { name: 'fsm_state', width: '[2:0]' };
    currentGroup.push(buildWaveForSignal({ name: fsmSig.name, width: fsmSig.width }, cycles, 0, mod.stateNames));
  }

  signals.push(currentGroup);

  // 2. Child layer(s) if requested
  if ((layerMode === 'children' || layerMode === 'full') && mod.instances.length > 0) {
    mod.instances.forEach((inst, idx) => {
      const childMod = analysis.modules[inst.module];
      const childGroup = [`${inst.instance} (${inst.module})`];
      const offset = (idx % 3) + 1;

      if (childMod) {
        const childPorts = childMod.ports.filter((p) => classifySignal(p.name, p.width) !== 'clk' && classifySignal(p.name, p.width) !== 'rst');
        for (const p of childPorts.slice(0, 5)) {
          childGroup.push(buildWaveForSignal(p, cycles, offset, childMod.stateNames));
        }
        if (childMod.hasFsm) {
          childGroup.push(buildWaveForSignal({ name: 'state', width: '[2:0]' }, cycles, offset, childMod.stateNames));
        }
      } else {
        for (const c of inst.connections.slice(0, 5)) {
          childGroup.push(buildWaveForSignal({ name: c.port, width: '1' }, cycles, offset, []));
        }
      }

      if (childGroup.length > 1) {
        signals.push(childGroup);
      }

      // 3rd level if 'full'
      if (layerMode === 'full' && childMod && childMod.instances.length > 0) {
        for (const grand of childMod.instances.slice(0, 3)) {
          const grandMod = analysis.modules[grand.module];
          const grandGroup = [`↳ ${grand.instance} (${grand.module})`];
          const ports = grandMod ? grandMod.ports.filter((p) => classifySignal(p.name, p.width) !== 'clk').slice(0, 3) : [];
          for (const p of ports) {
            grandGroup.push(buildWaveForSignal(p, cycles, offset + 1, grandMod?.stateNames || []));
          }
          if (grandGroup.length > 1) signals.push(grandGroup);
        }
      }
    });
  }

  return {
    module: mod.name,
    layerMode,
    cycles,
    wavedrom: {
      signal: signals,
      head: {
        text: `${mod.name} — ${layerMode === 'current' ? '当前模块层' : layerMode === 'children' ? '模块 + 子实例接口层' : '多层级全展开'} 时序图`,
        tick: 0,
      },
      foot: {
        text: `File: ${mod.file} | Ports: ${mod.ports.length} | Submodules: ${mod.instances.length}`,
      },
    },
  };
}
