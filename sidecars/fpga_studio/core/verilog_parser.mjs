import { readdirSync, readFileSync } from 'node:fs';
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
  'ip_user_files', 'managed_ip_project', 'node_modules', '.git', 'db', 'incremental_db', 'output_files'
]);

function stripVerilogComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/gm, '');
}

function stripVhdlComments(src) {
  return src.replace(/--.*$/gm, '');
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
        if (
          SKIP_DIRS.has(ent.name) ||
          ent.name.startsWith('adapted_') ||
          ent.name.endsWith('.runs') ||
          ent.name.endsWith('.sim') ||
          ent.name.endsWith('.ip_user_files') ||
          ent.name.endsWith('.cache')
        ) {
          continue;
        }
        walk(full, depth + 1);
      } else if (ent.isFile()) {
        const ext = extname(ent.name).toLowerCase();
        const rel = relative(projectDir, full);
        const lower = ent.name.toLowerCase();
        if (ext === '.xpr' || ext === '.qpf') {
          result.xprFiles.push({ name: ent.name, path: full, rel, kind: ext === '.qpf' ? 'quartus' : 'vivado' });
        } else if (ext === '.xdc' || ext === '.qsf' || (ext === '.csv' && lower.includes('pin'))) {
          result.xdcFiles.push({ name: ent.name, path: full, rel });
        } else if (ext === '.v' || ext === '.sv' || ext === '.vhd' || ext === '.vhdl') {
          if (lower === 'glbl.v') continue;
          if (lower.startsWith('tb_') || lower.endsWith('_tb.v') || lower.endsWith('_tb.vhd') || rel.toLowerCase().includes('sim')) {
            result.simFiles.push({ name: ent.name, path: full, rel });
          } else {
            result.rtlFiles.push({ name: ent.name, path: full, rel, lang: (ext === '.vhd' || ext === '.vhdl') ? 'vhdl' : 'verilog' });
          }
        }
      }
    }
  }

  walk(projectDir);
  return result;
}

// ---------------------------------------------------------------------------
// Verilog Module Parser
// ---------------------------------------------------------------------------

export function parseVerilogModuleBlock(rawBlock, fileInfo) {
  const clean = stripVerilogComments(rawBlock);
  const headerMatch = /^\s*module\s+([a-zA-Z_][a-zA-Z0-9_$]*)\s*(?:#\s*\(([\s\S]*?)\))?\s*\(([\s\S]*?)\)\s*;/m.exec(clean);
  if (!headerMatch) return null;

  const moduleName = headerMatch[1];
  const portListText = headerMatch[3] || '';
  const bodyStart = headerMatch.index + headerMatch[0].length;
  const bodyText = clean.slice(bodyStart);

  const ports = [];
  const portMap = new Map();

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

  const params = [];
  const paramRe = /\b(?:localparam|parameter)\s+(?:\[[^\]]+\]\s+)?([a-zA-Z_][a-zA-Z0-9_$]*)\s*=\s*([^;,)]+)/g;
  let pm;
  while ((pm = paramRe.exec(clean)) !== null) {
    params.push({ name: pm[1], value: pm[2].trim() });
  }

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

  const stateParams = params.filter((p) =>
    /^(?:ST_|STATE_|S_|IDLE|START|STOP|DATA|WAIT|DONE|READ|WRITE|INIT|CHECK|ACK|TX|RX)/i.test(p.name)
  );
  const hasFsm = /\bcase\s*\([^)]*(?:state|st|fsm|c_state|n_state|cur_state)[^)]*\)/i.test(bodyText) || stateParams.length >= 2;

  const instances = [];
  const instRe = /(?:^|[;\n])\s*([a-zA-Z_][a-zA-Z0-9_$]*)\s*(?:#\s*\([\s\S]*?\))?\s+([a-zA-Z_][a-zA-Z0-9_$]*)\s*\(([\s\S]*?)\)\s*;/g;
  let im;
  while ((im = instRe.exec(bodyText)) !== null) {
    const modType = im[1];
    const instName = im[2];
    const connText = im[3];
    if (VERILOG_KEYWORDS.has(modType) || VERILOG_KEYWORDS.has(instName)) continue;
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
    lang: 'verilog',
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

// ---------------------------------------------------------------------------
// VHDL Entity & Architecture Parser (.vhd / .vhdl)
// ---------------------------------------------------------------------------

function parseVhdlTypeWidth(typeStr) {
  const t = String(typeStr || '').trim();
  const vecMatch = /\(\s*(-?\d+)\s+(downto|to)\s+(-?\d+)\s*\)/i.exec(t);
  if (vecMatch) {
    const a = Number(vecMatch[1]);
    const b = Number(vecMatch[3]);
    if (/string/i.test(t)) return `[${Math.min(63, Math.abs(a - b) * 8 - 1)}:0]`;
    return `[${a}:${b}]`;
  }
  if (/integer|natural|positive/i.test(t)) return '[15:0]';
  if (/character/i.test(t)) return '[7:0]';
  return '1';
}

export function parseVhdlFile(rawContent, fileInfo) {
  const clean = stripVhdlComments(rawContent);
  const parsedModules = [];

  // Find all `entity <name> is ... end [entity] [<name>];`
  const entRe = /\bentity\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+is\b([\s\S]*?)\bend\s*(?:entity\b)?\s*(?:\1\b)?\s*;/gi;
  let em;
  while ((em = entRe.exec(clean)) !== null) {
    const entityName = em[1];
    const entBody = em[2];

    const ports = [];
    // Extract outer `port ( ... );` inside entity
    const portStart = entBody.search(/\bport\s*\(/i);
    if (portStart !== -1) {
      const openParen = entBody.indexOf('(', portStart);
      let depth = 1;
      let i = openParen + 1;
      while (i < entBody.length && depth > 0) {
        if (entBody[i] === '(') depth++;
        else if (entBody[i] === ')') depth--;
        i++;
      }
      const portBlock = entBody.slice(openParen + 1, i - 1);
      for (const rawDecl of portBlock.split(';')) {
        const decl = rawDecl.trim();
        if (!decl) continue;
        const m = /^([^:]+):\s*(in|out|inout|buffer)\s+([\s\S]+)$/i.exec(decl);
        if (!m) continue;
        const names = m[1].split(',').map((s) => s.trim()).filter(Boolean);
        const rawDir = m[2].toLowerCase();
        const dir = rawDir === 'in' ? 'input' : rawDir === 'inout' ? 'inout' : 'output';
        const typePart = m[3].replace(/:=[\s\S]*$/, '').trim();
        const width = parseVhdlTypeWidth(typePart);
        for (const n of names) {
          ports.push({ name: n, dir, width });
        }
      }
    }

    // Match corresponding `architecture <arch> of <entityName> is ... end [architecture] [<arch>];`
    const archRe = new RegExp(`\\barchitecture\\s+([a-zA-Z_][a-zA-Z0-9_]*)\\s+of\\s+${entityName}\\s+is\\b([\\s\\S]*?)\\bend\\s*(?:architecture\\b)?\\s*(?:\\1\\b)?\\s*;`, 'i');
    const am = archRe.exec(clean);
    const stateNames = [];
    const internals = [];
    const params = [];
    const instances = [];
    let hasFsm = false;

    if (am) {
      const archFull = am[2];
      // Split at top-level `begin` of architecture (before `process`)
      const beginMatch = /\bbegin\b/i.exec(archFull);
      const declSection = beginMatch ? archFull.slice(0, beginMatch.index) : archFull;
      const bodySection = beginMatch ? archFull.slice(beginMatch.index + 5) : '';

      // 1. Parse enum types: `type <name> is (idle, hadamard1, ...);`
      const enumRe = /\btype\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+is\s*\(([^)]+)\)\s*;/gi;
      let enm;
      while ((enm = enumRe.exec(declSection)) !== null) {
        const states = enm[2].split(',').map((s) => s.trim()).filter((s) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(s));
        if (states.length >= 2) {
          stateNames.push(...states);
          hasFsm = true;
        }
      }

      // 2. Parse constants
      const constRe = /\bconstant\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*([^:=]+):=\s*([^;]+);/gi;
      let cm;
      while ((cm = constRe.exec(declSection)) !== null) {
        params.push({ name: cm[1].trim(), value: cm[3].trim() });
      }

      // 3. Parse internal signals
      const sigRe = /\bsignal\s+([^:]+):\s*([^;]+);/gi;
      let sm;
      while ((sm = sigRe.exec(declSection)) !== null) {
        const names = sm[1].split(',').map((s) => s.trim()).filter(Boolean);
        const typeStr = sm[2].replace(/:=[\s\S]*$/, '').trim();
        const width = stateNames.length && /state/i.test(typeStr) ? '[3:0]' : parseVhdlTypeWidth(typeStr);
        for (const n of names) {
          internals.push({ name: n, kind: 'signal', width });
        }
      }

      if (!hasFsm && /\bcase\s+[a-zA-Z0-9_]+\s+is\b/i.test(bodySection)) {
        hasFsm = true;
      }

      // 4. Parse component instantiations: `Init_lcd : lcd PORT MAP ( clk=>clk, ... );`
      const instRe = /\b([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*(?:entity\s+[a-zA-Z0-9_.]+\.)?([a-zA-Z_][a-zA-Z0-9_]*)\s+(?:generic\s+map\s*\([\s\S]*?\)\s*)?port\s+map\s*\(([\s\S]*?)\)\s*;/gi;
      let im;
      while ((im = instRe.exec(bodySection)) !== null) {
        const instName = im[1];
        const modType = im[2];
        const mapText = im[3];
        const connections = [];
        for (const part of mapText.split(',')) {
          const arrow = /([a-zA-Z_][a-zA-Z0-9_]*)\s*=>\s*([a-zA-Z_][a-zA-Z0-9_()*'"]*)/i.exec(part);
          if (arrow) {
            connections.push({ port: arrow[1].trim(), signal: arrow[2].trim() });
          }
        }
        instances.push({ module: modType, instance: instName, connections });
      }
    }

    parsedModules.push({
      name: entityName,
      lang: 'vhdl',
      file: fileInfo.rel,
      fullPath: fileInfo.path,
      ports,
      params,
      internals: internals.slice(0, 40),
      stateNames,
      hasFsm,
      instances,
    });
  }

  return parsedModules;
}

// ---------------------------------------------------------------------------
// Constraints Parser (.xdc, Quartus .qsf, and pin .csv)
// ---------------------------------------------------------------------------

export function parseXdcConstraints(xdcFiles) {
  const constraints = [];
  for (const f of xdcFiles) {
    let text = '';
    try {
      text = readFileSync(f.path, 'utf-8');
    } catch {
      continue;
    }
    const ext = extname(f.name).toLowerCase();
    const pinMap = new Map();
    const lines = text.split(/\r?\n/);

    if (ext === '.qsf') {
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        // set_location_assignment PIN_A8 -to clk
        const loc = /set_location_assignment\s+([A-Za-z0-9_]+)\s+.*?-to\s+([^\s#]+)/i.exec(trimmed);
        if (loc) {
          const port = loc[2].replace(/^"|"$/g, '');
          pinMap.set(port, { port, pin: loc[1], iostandard: 'Quartus QSF', file: f.name });
        }
      }
    } else if (ext === '.csv') {
      for (const line of lines.slice(1)) {
        const cols = line.split(',').map((s) => s.trim());
        if (cols.length >= 2 && cols[0] && cols[1]) {
          pinMap.set(cols[0], { port: cols[0], pin: cols[1], iostandard: cols[2] || 'CSV Pin', file: f.name });
        }
      }
    } else {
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
    }
    constraints.push(...pinMap.values());
  }
  return constraints;
}

export function analyzeProject(projectDir) {
  const files = scanProjectFiles(projectDir);
  const modules = {};

  // Sort RTL files so files in `final/` or root or `rtl/` take priority over `.bak` or older copies
  const sortedRtl = [...files.rtlFiles].sort((a, b) => {
    const score = (f) => {
      const r = f.rel.toLowerCase();
      if (r.startsWith('final') || r.startsWith('rtl')) return 2;
      if (!r.includes('\\') && !r.includes('/')) return 1;
      return 0;
    };
    return score(a) - score(b);
  });

  for (const f of sortedRtl) {
    let content = '';
    try {
      content = readFileSync(f.path, 'utf-8');
    } catch {
      continue;
    }
    if (f.lang === 'vhdl') {
      const vhdlMods = parseVhdlFile(content, f);
      for (const vm of vhdlMods) {
        modules[vm.name] = vm;
      }
    } else {
      const modBlocks = content.match(/\bmodule\b[\s\S]*?\bendmodule\b/g) || [];
      for (const block of modBlocks) {
        const parsed = parseVerilogModuleBlock(block, f);
        if (parsed) modules[parsed.name] = parsed;
      }
    }
  }

  // Check if a Quartus .qsf specifies TOP_LEVEL_ENTITY or DEVICE
  let qsfTop = null;
  let qsfPart = null;
  let qsfVersion = null;
  for (const xf of files.xdcFiles) {
    if (xf.name.toLowerCase().endsWith('.qsf')) {
      try {
        const qsfText = readFileSync(xf.path, 'utf-8');
        const tm = /set_global_assignment\s+-name\s+TOP_LEVEL_ENTITY\s+([^\s#"]+)/i.exec(qsfText);
        if (tm && !qsfTop) qsfTop = tm[1].trim();
        const dm = /set_global_assignment\s+-name\s+DEVICE\s+([^\s#"]+)/i.exec(qsfText);
        if (dm && !qsfPart) qsfPart = dm[1].trim();
        const vm = /set_global_assignment\s+-name\s+LAST_QUARTUS_VERSION\s+"?([^"\r\n]+)"?/i.exec(qsfText);
        if (vm && !qsfVersion) qsfVersion = `Quartus ${vm[1].trim()}`;
      } catch {}
    }
  }

  const instantiated = new Set();
  for (const mod of Object.values(modules)) {
    for (const inst of mod.instances) instantiated.add(inst.module.toLowerCase());
  }

  let topModules = Object.keys(modules).filter((m) => !instantiated.has(m.toLowerCase()));
  if (topModules.length === 0) topModules = Object.keys(modules).slice(0, 1);

  const projBase = basename(projectDir).replace(/^\d+_/, '').toLowerCase();
  topModules.sort((a, b) => {
    const aLow = a.toLowerCase();
    const bLow = b.toLowerCase();
    const aScore = (qsfTop && aLow === qsfTop.toLowerCase() ? 10 : 0) + (aLow.includes(projBase) ? 4 : 0) + (aLow.startsWith('top') || aLow === 'interface' ? 3 : 0) + (modules[a]?.instances?.length || 0);
    const bScore = (qsfTop && bLow === qsfTop.toLowerCase() ? 10 : 0) + (bLow.includes(projBase) ? 4 : 0) + (bLow.startsWith('top') || bLow === 'interface' ? 3 : 0) + (modules[b]?.instances?.length || 0);
    return bScore - aScore;
  });

  // Case-insensitive module lookup helper for VHDL component port maps
  const findMod = (name) => {
    if (modules[name]) return modules[name];
    const key = Object.keys(modules).find((k) => k.toLowerCase() === String(name).toLowerCase());
    return key ? modules[key] : null;
  };

  function buildTree(modName, instName = null, depth = 0, seen = new Set()) {
    const mod = findMod(modName);
    const canonicalName = mod ? mod.name : modName;
    const node = {
      module: canonicalName,
      instance: instName || canonicalName,
      depth,
      resolved: Boolean(mod),
      file: mod ? mod.file : null,
      portCount: mod ? mod.ports.length : 0,
      hasFsm: mod ? mod.hasFsm : false,
      children: [],
    };
    if (!mod || depth >= 5 || seen.has(canonicalName.toLowerCase())) return node;
    const nextSeen = new Set(seen);
    nextSeen.add(canonicalName.toLowerCase());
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
    qsfMeta: qsfPart ? { part: qsfPart, createdVersion: qsfVersion || 'Quartus', topModule: qsfTop || topModules[0] } : null,
    files,
    topModules,
    modules,
    hierarchy,
    constraints,
  };
}

export function classifySignal(name, width) {
  const n = name.toLowerCase();
  if (/(^|_)clk($|_)|clock/.test(n)) return 'clk';
  if (/(^|_)rst($|_)|reset/.test(n)) return 'rst';
  if (/valid|en$|enable|start|req|trig|tx_en|rx_done|done|finished|ack|ready|lcd_write|^e$|^rs$|^rw$/.test(n)) return 'ctrl';
  if (/state|fsm|st_/.test(n)) return 'fsm';
  if (/led|pwm|out/.test(n) && width === '1') return 'pulse';
  if (width !== '1' || /data|addr|cmd|byte|din|dout|tx_data|rx_data|cnt|input1|output|qstate|result/.test(n)) return 'bus';
  return 'bit';
}

export function freqToPeriodNs(freqVal, freqUnit) {
  const f = Number(freqVal) || 100;
  let hz = f;
  if (freqUnit === 'MHz') hz = f * 1e6;
  else if (freqUnit === 'kHz') hz = f * 1e3;
  if (hz <= 0) return 10;
  return 1e9 / hz;
}

export function formatTimeNs(ns) {
  if (ns >= 1e6) return `${(ns / 1e6).toFixed(2)} ms`;
  if (ns >= 1e3) return `${(ns / 1e3).toFixed(2)} us`;
  return `${Number(ns.toFixed(2))} ns`;
}

/**
 * Causal waveform builder:
 * Input pin configurations (reset, start/trigger pulseAt, custom values) causally
 * drive downstream FSM transitions, output pulses, and bus data!
 */
function buildWaveForSignal(sig, cycles, offset = 0, stateNames = [], customCfg = null, causalCtx = {}) {
  const kind = classifySignal(sig.name, sig.width);
  const len = cycles;
  const n = sig.name.toLowerCase();
  const baseTrigger = (causalCtx.triggerCycle ?? 3) + offset;
  const heldInReset = Boolean(causalCtx.heldInReset);
  const customBusSeed = causalCtx.customBusTokens || ['0x38', '0x01', '0x55', '0xAA', '0x0F', '0x7E'];

  // 1. User-configured input signal
  if (customCfg) {
    const mode = customCfg.mode || (kind === 'clk' ? 'clk' : 'const');
    if (mode === 'clk') {
      const lbl = customCfg.freqVal ? `${sig.name} (${customCfg.freqVal}${customCfg.freqUnit || 'MHz'})` : sig.name;
      return { name: lbl, wave: 'p' + '.'.repeat(Math.max(0, len - 1)) };
    }
    if (mode === 'const') {
      const v = String(customCfg.value ?? '0').trim();
      const at = Math.max(0, Math.min(len - 1, Number(customCfg.pulseAt) || 0));
      if (sig.width === '1' && (v === '0' || v === '1')) {
        const opp = v === '1' ? '0' : '1';
        const prefix = at > 0 ? (opp + '.'.repeat(at - 1)) : '';
        return { name: sig.name, wave: (prefix + v + '.'.repeat(Math.max(0, len - at - 1))).slice(0, len) };
      }
      const prefix = 'x'.repeat(at);
      return {
        name: `${sig.name}${sig.width !== '1' ? sig.width : ''}`,
        wave: (prefix + '=' + '.'.repeat(Math.max(0, len - at - 1))).slice(0, len),
        data: [v || '0'],
      };
    }
    if (mode === 'pulse') {
      const at = Math.max(0, Math.min(len - 1, Number(customCfg.pulseAt) || 0));
      const width = Math.max(1, Math.min(len - at, Number(customCfg.pulseWidth) || 2));
      const active = String(customCfg.value ?? '1').trim() === '0' ? '0' : '1';
      const idle = active === '1' ? '0' : '1';
      let w = '';
      for (let i = 0; i < len; i++) {
        w += (i >= at && i < at + width) ? active : idle;
      }
      return { name: sig.name, wave: w };
    }
    if (mode === 'bus_seq') {
      const vals = String(customCfg.value || '0x55, 0xAA, 0x01').split(/[\s,]+/).filter(Boolean);
      const startAt = Math.max(0, Math.min(len - 1, Number(customCfg.pulseAt) || 2));
      const stepPerVal = Math.max(1, Number(customCfg.pulseWidth) || 3);
      let wave = 'x'.repeat(startAt);
      const data = [];
      let vi = 0;
      for (let i = startAt; i < len; i++) {
        if ((i - startAt) % stepPerVal === 0) {
          wave += '=';
          data.push(vals[vi++ % Math.max(1, vals.length)]);
        } else {
          wave += '.';
        }
      }
      return { name: `${sig.name}${sig.width !== '1' ? sig.width : ''}`, wave: wave.slice(0, len), data };
    }
  }

  // 2. Clock & Reset
  if (kind === 'clk') {
    return { name: sig.name, wave: 'p' + '.'.repeat(len - 1) };
  }
  if (kind === 'rst') {
    const activeLow = n.endsWith('_n') || n.includes('rst_n') || n === 'reset';
    const init = activeLow ? '0' : '1';
    const steady = activeLow ? '1' : '0';
    return { name: sig.name, wave: init + init + steady + '.'.repeat(Math.max(0, len - 3)) };
  }

  // If held in reset by user config, downstream outputs stay idle
  if (heldInReset) {
    if (kind === 'fsm') {
      return { name: sig.name, wave: '=' + '.'.repeat(len - 1), data: [stateNames[0] || 'IDLE (RESET)'] };
    }
    if (kind === 'bus') {
      return { name: `${sig.name}${sig.width !== '1' ? sig.width : ''}`, wave: '=' + '.'.repeat(len - 1), data: ['0x00'] };
    }
    return { name: sig.name, wave: '0' + '.'.repeat(len - 1) };
  }

  // 3. Downstream FSM, Control, Bus, and Pulse signals (causally shifted by baseTrigger!)
  if (kind === 'fsm') {
    const states = stateNames.length >= 2 ? stateNames : ['IDLE', 'EXEC', 'WAIT', 'DONE'];
    let wave = '';
    const data = [];
    let idx = 0;
    const step = Math.max(2, Math.floor(Math.max(4, len - baseTrigger) / Math.max(2, states.length)));
    for (let i = 0; i < len; i++) {
      if (i === 0) {
        wave += '=';
        data.push(states[0]);
      } else if (i >= baseTrigger && (i - baseTrigger) % step === 0 && idx + 1 < states.length) {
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
    const isFinish = /done|finished|ack|ready/.test(n);
    const firstPulse = Math.min(len - 2, Math.max(1, baseTrigger + (isFinish ? 4 : 1)));
    const period = isFinish ? Math.max(6, Math.floor(len / 3)) : 4;
    let wave = '';
    for (let i = 0; i < len; i++) {
      if (i >= firstPulse && (i - firstPulse) % period === 0) wave += '1';
      else wave += '0';
    }
    return { name: sig.name, wave };
  }

  if (kind === 'bus') {
    const startAt = Math.min(len - 2, Math.max(1, baseTrigger));
    let wave = 'x'.repeat(startAt);
    const data = [];
    let v = offset;
    const step = Math.max(2, Math.floor(Math.max(4, len - startAt) / 5));
    for (let i = startAt; i < len; i++) {
      if ((i - startAt) % step === 0) {
        wave += '=';
        data.push(customBusSeed[v++ % customBusSeed.length]);
      } else {
        wave += '.';
      }
    }
    return { name: `${sig.name}${sig.width !== '1' ? sig.width : ''}`, wave: wave.slice(0, len), data };
  }

  if (kind === 'pulse') {
    const t = Math.min(len - 2, Math.max(1, baseTrigger + 1));
    const wave = '0'.repeat(t) + '1010'.repeat(Math.ceil(len / 4));
    return { name: sig.name, wave: wave.slice(0, len) };
  }

  const t = Math.min(len - 2, Math.max(1, baseTrigger));
  const wave = '0'.repeat(t) + '1' + '.'.repeat(Math.max(0, len - t - 1));
  return { name: sig.name, wave: wave.slice(0, len) };
}

export function generateTimingDiagram(analysis, targetModuleName, layerMode = 'children', cycles = 32, clockCfg = {}, inputConfigs = {}) {
  const findMod = (name) => {
    if (!name) return null;
    if (analysis.modules[name]) return analysis.modules[name];
    const key = Object.keys(analysis.modules).find((k) => k.toLowerCase() === String(name).toLowerCase());
    return key ? analysis.modules[key] : null;
  };

  const mod = findMod(targetModuleName) || findMod(analysis.topModules[0]) || Object.values(analysis.modules)[0];
  if (!mod) {
    return { error: `当前工程未解析到有效 Verilog/VHDL 模块 (${targetModuleName || '空'})`, signal: [] };
  }

  const clampedCycles = Math.max(8, Math.min(500, Number(cycles) || 32));
  const freqVal = Number(clockCfg.freqVal) || 100;
  const freqUnit = clockCfg.freqUnit || 'MHz';
  const periodNs = freqToPeriodNs(freqVal, freqUnit);
  const totalTimeStr = formatTimeNs(clampedCycles * periodNs);

  // Derive causal trigger cycle & bus data tokens from user's configured inputConfigs
  let triggerCycle = 3;
  let heldInReset = false;
  const customBusTokens = [];

  for (const [pName, cfg] of Object.entries(inputConfigs || {})) {
    if (!cfg) continue;
    const low = pName.toLowerCase();
    const at = Number(cfg.pulseAt) || 0;
    const val = String(cfg.value ?? '').trim();
    if (/rst|reset/.test(low)) {
      if (cfg.mode === 'pulse') {
        triggerCycle = Math.max(triggerCycle, at + (Number(cfg.pulseWidth) || 2));
      } else if (cfg.mode === 'const' && at === 0 && ((low.includes('_n') && val === '0') || (!low.includes('_n') && val === '1'))) {
        heldInReset = true;
      }
    } else if (/start|en|write|trig|rx|row|key/.test(low)) {
      if (at > 0) triggerCycle = Math.max(2, at);
    }
    if (cfg.mode === 'bus_seq' && val) {
      customBusTokens.push(...val.split(/[\s,]+/).filter(Boolean));
    } else if (val && val !== '0' && val !== '1') {
      customBusTokens.push(val);
    }
  }
  if (customBusTokens.length === 0) {
    customBusTokens.push('0x38', '0x01', '0x06', '0x0F', '0x55', '0xAA');
  }
  const causalCtx = { triggerCycle, heldInReset, customBusTokens };

  const signals = [];
  const sortedPorts = [...mod.ports].sort((a, b) => {
    const rank = (p) => {
      const k = classifySignal(p.name, p.width);
      if (k === 'clk') return 0;
      if (k === 'rst') return 1;
      return p.dir === 'input' ? 2 : 3;
    };
    return rank(a) - rank(b);
  });

  const currentGroup = [`${mod.name} (${mod.lang === 'vhdl' ? 'VHDL Entity' : 'Verilog Module'})`];
  for (const p of sortedPorts.slice(0, 12)) {
    const k = classifySignal(p.name, p.width);
    const cfg = (p.dir === 'input' && inputConfigs[p.name])
      ? inputConfigs[p.name]
      : (k === 'clk' ? { mode: 'clk', freqVal, freqUnit } : null);
    currentGroup.push(buildWaveForSignal(p, clampedCycles, 0, mod.stateNames, cfg, causalCtx));
  }

  if (mod.hasFsm) {
    const fsmSig = mod.internals.find((s) => /state|fsm|st/i.test(s.name)) || { name: 'fsm_state', width: '[2:0]' };
    currentGroup.push(buildWaveForSignal({ name: fsmSig.name, width: fsmSig.width }, clampedCycles, 0, mod.stateNames, null, causalCtx));
  }
  signals.push(currentGroup);

  if ((layerMode === 'children' || layerMode === 'full') && mod.instances.length > 0) {
    mod.instances.forEach((inst, idx) => {
      const childMod = findMod(inst.module);
      const childGroup = [`${inst.instance} : ${inst.module}`];
      const offset = (idx % 3) + 1;

      if (childMod) {
        const childPorts = childMod.ports.filter((p) => classifySignal(p.name, p.width) !== 'clk' && classifySignal(p.name, p.width) !== 'rst');
        for (const p of childPorts.slice(0, 5)) {
          const parentCfg = inputConfigs[p.name] || null;
          childGroup.push(buildWaveForSignal(p, clampedCycles, offset, childMod.stateNames, parentCfg, causalCtx));
        }
        if (childMod.hasFsm) {
          childGroup.push(buildWaveForSignal({ name: 'state', width: '[2:0]' }, clampedCycles, offset, childMod.stateNames, null, causalCtx));
        }
      } else {
        for (const c of inst.connections.slice(0, 5)) {
          childGroup.push(buildWaveForSignal({ name: c.port, width: '1' }, clampedCycles, offset, [], null, causalCtx));
        }
      }

      if (childGroup.length > 1) signals.push(childGroup);

      if (layerMode === 'full' && childMod && childMod.instances.length > 0) {
        for (const grand of childMod.instances.slice(0, 3)) {
          const grandMod = findMod(grand.module);
          const grandGroup = [`↳ ${grand.instance} : ${grand.module}`];
          const ports = grandMod ? grandMod.ports.filter((p) => classifySignal(p.name, p.width) !== 'clk').slice(0, 3) : [];
          for (const p of ports) {
            grandGroup.push(buildWaveForSignal(p, clampedCycles, offset + 1, grandMod?.stateNames || [], null, causalCtx));
          }
          if (grandGroup.length > 1) signals.push(grandGroup);
        }
      }
    });
  }

  return {
    module: mod.name,
    lang: mod.lang,
    layerMode,
    cycles: clampedCycles,
    periodNs,
    freqLabel: `${freqVal} ${freqUnit}`,
    triggerCycle,
    wavedrom: {
      signal: signals,
      head: {
        text: `${mod.name} | 时钟: ${freqVal} ${freqUnit} (${formatTimeNs(periodNs)}/拍) | 共 ${clampedCycles} 拍 (总时长 ${totalTimeStr}) | 触发拍: #${triggerCycle}`,
        tick: 0,
      },
      foot: {
        text: `源码: ${mod.file} | 端口: ${mod.ports.length} | 子模块: ${mod.instances.length}${mod.stateNames.length ? ` | 状态机: ${mod.stateNames.join(' → ')}` : ''}`,
      },
    },
  };
}
