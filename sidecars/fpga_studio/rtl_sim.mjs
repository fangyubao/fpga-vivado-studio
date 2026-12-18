import { readFileSync } from 'node:fs';

// ---------------------------------------------------------------------------
// Fast, Zero-Dependency Cycle-Accurate Verilog RTL Simulator (BigInt-backed)
// ---------------------------------------------------------------------------

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/gm, '');
}

function maskOf(width) {
  if (width <= 0) return 0n;
  return (1n << BigInt(width)) - 1n;
}

function parseWidthExpr(expr, params) {
  if (!expr) return { width: 1, msb: 0, lsb: 0 };
  const parts = expr.split(':');
  if (parts.length !== 2) return { width: 1, msb: 0, lsb: 0 };
  const msb = Number(evalConstExpr(parts[0], params));
  const lsb = Number(evalConstExpr(parts[1], params));
  if (!Number.isFinite(msb) || !Number.isFinite(lsb)) return { width: 1, msb: 0, lsb: 0 };
  return { width: Math.abs(msb - lsb) + 1, msb, lsb };
}

function evalConstExpr(expr, params = {}) {
  const s = String(expr).trim();
  if (!s) return 0n;
  try {
    const val = evalExpr(s, { params, signals: {} });
    return val;
  } catch {
    return 0n;
  }
}

// Parse Verilog numeric literal: 8'hFF, 4'b1010, 'd0, 100_000
function parseLiteral(tok) {
  const clean = tok.replace(/_/g, '').trim();
  const m = /^(\d+)?'([bBoOdDhH])([0-9a-fA-FxXzZ]+)$/.exec(clean);
  if (m) {
    const baseChar = m[2].toLowerCase();
    const digits = m[3].replace(/[xXzZ]/g, '0');
    const radix = baseChar === 'b' ? 2 : baseChar === 'o' ? 8 : baseChar === 'd' ? 10 : 16;
    return BigInt(parseInt(digits || '0', radix) || 0);
  }
  if (/^\d+$/.test(clean)) return BigInt(clean);
  return null;
}

// Expression tokenizer & recursive-descent evaluator using BigInt
function tokenizeExpr(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    // Multi-char operators
    const two = src.slice(i, i + 2);
    const three = src.slice(i, i + 3);
    if (three === '===' || three === '!==' || three === '<<<' || three === '>>>') {
      tokens.push({ t: 'op', v: three }); i += 3; continue;
    }
    if (['==', '!=', '<=', '>=', '&&', '||', '<<', '>>'].includes(two)) {
      tokens.push({ t: 'op', v: two }); i += 2; continue;
    }
    if ('+-*/%&|^~!<>=?:(){}[],'.includes(ch)) {
      tokens.push({ t: 'op', v: ch }); i++; continue;
    }
    // Verilog literal starting with digits or '
    if (/\d/.test(ch) || ch === "'") {
      let j = i;
      while (j < src.length && /[0-9a-fA-FxXzZ'_bBoOdDhH]/.test(src[j])) j++;
      const raw = src.slice(i, j);
      const val = parseLiteral(raw);
      tokens.push({ t: 'num', v: val !== null ? val : 0n });
      i = j;
      continue;
    }
    if (/[a-zA-Z_$]/.test(ch)) {
      let j = i;
      while (j < src.length && /[a-zA-Z0-9_$]/.test(src[j])) j++;
      tokens.push({ t: 'id', v: src.slice(i, j) });
      i = j;
      continue;
    }
    i++;
  }
  return tokens;
}

function evalExpr(exprStr, ctx) {
  const tokens = tokenizeExpr(exprStr);
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function getVar(name) {
    if (ctx.signals && name in ctx.signals) return ctx.signals[name];
    if (ctx.params && name in ctx.params) return ctx.params[name];
    return 0n;
  }

  function parseTernary() {
    let cond = parseOr();
    if (peek()?.v === '?') {
      next();
      const tVal = parseTernary();
      if (peek()?.v === ':') next();
      const fVal = parseTernary();
      return cond !== 0n ? tVal : fVal;
    }
    return cond;
  }

  function parseOr() {
    let left = parseAnd();
    while (peek()?.v === '||') { next(); const r = parseAnd(); left = (left !== 0n || r !== 0n) ? 1n : 0n; }
    return left;
  }

  function parseAnd() {
    let left = parseBitOr();
    while (peek()?.v === '&&') { next(); const r = parseBitOr(); left = (left !== 0n && r !== 0n) ? 1n : 0n; }
    return left;
  }

  function parseBitOr() {
    let left = parseBitXor();
    while (peek()?.v === '|') { next(); left = left | parseBitXor(); }
    return left;
  }

  function parseBitXor() {
    let left = parseBitAnd();
    while (peek()?.v === '^') { next(); left = left ^ parseBitAnd(); }
    return left;
  }

  function parseBitAnd() {
    let left = parseEq();
    while (peek()?.v === '&') { next(); left = left & parseEq(); }
    return left;
  }

  function parseEq() {
    let left = parseRel();
    while (['==', '!=', '===', '!=='].includes(peek()?.v)) {
      const op = next().v;
      const right = parseRel();
      left = (op === '==' || op === '===') ? (left === right ? 1n : 0n) : (left !== right ? 1n : 0n);
    }
    return left;
  }

  function parseRel() {
    let left = parseShift();
    while (['<', '<=', '>', '>='].includes(peek()?.v)) {
      const op = next().v;
      const right = parseShift();
      if (op === '<') left = left < right ? 1n : 0n;
      else if (op === '<=') left = left <= right ? 1n : 0n;
      else if (op === '>') left = left > right ? 1n : 0n;
      else left = left >= right ? 1n : 0n;
    }
    return left;
  }

  function parseShift() {
    let left = parseAdd();
    while (['<<', '>>', '<<<', '>>>'].includes(peek()?.v)) {
      const op = next().v;
      const right = parseAdd();
      left = (op === '<<' || op === '<<<') ? (left << right) : (left >> right);
    }
    return left;
  }

  function parseAdd() {
    let left = parseMul();
    while (peek()?.v === '+' || peek()?.v === '-') {
      const op = next().v;
      const right = parseMul();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseMul() {
    let left = parseUnary();
    while (['*', '/', '%'].includes(peek()?.v)) {
      const op = next().v;
      const right = parseUnary();
      if (op === '*') left = left * right;
      else if (op === '/') left = right === 0n ? 0n : left / right;
      else left = right === 0n ? 0n : left % right;
    }
    return left;
  }

  function parseUnary() {
    const p = peek();
    if (!p) return 0n;
    if (p.v === '!') { next(); return parseUnary() === 0n ? 1n : 0n; }
    if (p.v === '~') { next(); return ~parseUnary(); }
    if (p.v === '-') { next(); return -parseUnary(); }
    if (p.v === '+') { next(); return parseUnary(); }
    if (p.v === '&') { next(); const v = parseUnary(); return v !== 0n ? 1n : 0n; }
    if (p.v === '|') { next(); const v = parseUnary(); return v !== 0n ? 1n : 0n; }
    return parsePrimary();
  }

  function parsePrimary() {
    const p = peek();
    if (!p) return 0n;
    if (p.t === 'num') { next(); return p.v; }
    if (p.v === '(') {
      next();
      const v = parseTernary();
      if (peek()?.v === ')') next();
      return v;
    }
    if (p.v === '{') {
      next();
      const parts = [];
      while (peek() && peek().v !== '}') {
        const val = parseTernary();
        if (peek()?.v === '{') {
          // Replication {N{expr}}
          next();
          const inner = parseTernary();
          if (peek()?.v === '}') next();
          const count = Number(val);
          let acc = 0n;
          for (let k = 0; k < Math.min(count, 64); k++) acc = (acc << 1n) | (inner & 1n);
          parts.push({ val: acc, width: Math.min(count, 64) });
        } else {
          parts.push({ val, width: 1 });
        }
        if (peek()?.v === ',') next();
      }
      if (peek()?.v === '}') next();
      let acc = 0n;
      for (const pt of parts) acc = (acc << BigInt(pt.width)) | (pt.val & maskOf(pt.width));
      return acc;
    }
    if (p.t === 'id') {
      next();
      let val = getVar(p.v);
      const width = ctx.widths?.[p.v] ?? 32;
      val = val & maskOf(width);
      if (peek()?.v === '[') {
        next();
        const hi = Number(parseTernary());
        if (peek()?.v === ':') {
          next();
          const lo = Number(parseTernary());
          if (peek()?.v === ']') next();
          const w = Math.abs(hi - lo) + 1;
          const shift = Math.min(hi, lo);
          return (val >> BigInt(shift)) & maskOf(w);
        }
        if (peek()?.v === ']') next();
        return (val >> BigInt(hi)) & 1n;
      }
      return val;
    }
    next();
    return 0n;
  }

  return parseTernary();
}

// ---------------------------------------------------------------------------
// Statement Parser for always / initial blocks
// ---------------------------------------------------------------------------

function parseStatements(src) {
  let i = 0;
  const len = src.length;

  function skipWs() {
    while (i < len && /\s/.test(src[i])) i++;
  }

  function readParen() {
    skipWs();
    if (src[i] !== '(') return '';
    i++;
    let depth = 1;
    const start = i;
    while (i < len && depth > 0) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')') depth--;
      i++;
    }
    return src.slice(start, i - 1).trim();
  }

  function readUntilSemi() {
    const start = i;
    while (i < len && src[i] !== ';') i++;
    const s = src.slice(start, i).trim();
    if (src[i] === ';') i++;
    return s;
  }

  function peekWord() {
    skipWs();
    const m = /^[a-zA-Z_][a-zA-Z0-9_$]*/.exec(src.slice(i));
    return m ? m[0] : '';
  }

  function parseBlockOrStmt() {
    skipWs();
    if (i >= len) return null;
    const w = peekWord();
    if (w === 'begin') {
      i += 5;
      skipWs();
      if (src[i] === ':') { while (i < len && !/\s/.test(src[i])) i++; }
      const stmts = [];
      while (i < len) {
        skipWs();
        if (peekWord() === 'end') { i += 3; break; }
        const st = parseBlockOrStmt();
        if (st) stmts.push(st);
        else i++;
      }
      return { type: 'block', stmts };
    }
    if (w === 'if') {
      i += 2;
      const cond = readParen();
      const thenBranch = parseBlockOrStmt();
      let elseBranch = null;
      skipWs();
      if (peekWord() === 'else') {
        i += 4;
        elseBranch = parseBlockOrStmt();
      }
      return { type: 'if', cond, thenBranch, elseBranch };
    }
    if (w === 'case' || w === 'casex' || w === 'casez') {
      i += w.length;
      const expr = readParen();
      const branches = [];
      let defBranch = null;
      while (i < len) {
        skipWs();
        if (peekWord() === 'endcase') { i += 7; break; }
        if (peekWord() === 'default') {
          i += 7;
          skipWs();
          if (src[i] === ':') i++;
          defBranch = parseBlockOrStmt();
          continue;
        }
        // Read case label up to ':'
        const colonIdx = src.indexOf(':', i);
        if (colonIdx === -1) break;
        const labelStr = src.slice(i, colonIdx).trim();
        i = colonIdx + 1;
        const body = parseBlockOrStmt();
        branches.push({ labels: labelStr.split(',').map((s) => s.trim()), body });
      }
      return { type: 'case', expr, branches, defBranch };
    }
    // Assignment statement
    const line = readUntilSemi();
    if (!line) return null;
    const nb = /^([a-zA-Z_][a-zA-Z0-9_$]*(?:\s*\[[^\]]+\])?)\s*<=\s*([\s\S]+)$/.exec(line);
    if (nb) return { type: 'assign', nonBlocking: true, lhs: nb[1].trim(), rhs: nb[2].trim() };
    const blk = /^([a-zA-Z_][a-zA-Z0-9_$]*(?:\s*\[[^\]]+\])?)\s*=\s*([\s\S]+)$/.exec(line);
    if (blk) return { type: 'assign', nonBlocking: false, lhs: blk[1].trim(), rhs: blk[2].trim() };
    return null;
  }

  return parseBlockOrStmt();
}

function execStmt(stmt, ctx, pending) {
  if (!stmt) return;
  if (stmt.type === 'block') {
    for (const s of stmt.stmts) execStmt(s, ctx, pending);
  } else if (stmt.type === 'if') {
    const c = evalExpr(stmt.cond, ctx);
    if (c !== 0n) execStmt(stmt.thenBranch, ctx, pending);
    else if (stmt.elseBranch) execStmt(stmt.elseBranch, ctx, pending);
  } else if (stmt.type === 'case') {
    const val = evalExpr(stmt.expr, ctx);
    let matched = false;
    for (const br of stmt.branches) {
      if (br.labels.some((l) => evalExpr(l, ctx) === val)) {
        execStmt(br.body, ctx, pending);
        matched = true;
        break;
      }
    }
    if (!matched && stmt.defBranch) execStmt(stmt.defBranch, ctx, pending);
  } else if (stmt.type === 'assign') {
    const val = evalExpr(stmt.rhs, ctx);
    const slice = /^([a-zA-Z_][a-zA-Z0-9_$]*)\s*\[([^\]]+)\]$/.exec(stmt.lhs);
    if (slice) {
      const name = slice[1];
      const idxParts = slice[2].split(':');
      const cur = ctx.signals[name] ?? 0n;
      let nextVal = cur;
      if (idxParts.length === 1) {
        const bit = BigInt(Number(evalExpr(idxParts[0], ctx)));
        nextVal = (val & 1n) ? (cur | (1n << bit)) : (cur & ~(1n << bit));
      } else {
        const hi = Number(evalExpr(idxParts[0], ctx));
        const lo = Number(evalExpr(idxParts[1], ctx));
        const shift = BigInt(Math.min(hi, lo));
        const w = Math.abs(hi - lo) + 1;
        const m = maskOf(w) << shift;
        nextVal = (cur & ~m) | ((val & maskOf(w)) << shift);
      }
      const w = ctx.widths[name] ?? 32;
      nextVal &= maskOf(w);
      if (stmt.nonBlocking) pending[name] = nextVal;
      else ctx.signals[name] = nextVal;
    } else {
      const w = ctx.widths[stmt.lhs] ?? 32;
      const masked = val & maskOf(w);
      if (stmt.nonBlocking) pending[stmt.lhs] = masked;
      else ctx.signals[stmt.lhs] = masked;
    }
  }
}

// ---------------------------------------------------------------------------
// Module Compiler & Hierarchical Instance Builder
// ---------------------------------------------------------------------------

function compileModuleDef(rawText, paramOverrides = {}) {
  const clean = stripComments(rawText);
  const header = /^\s*module\s+([a-zA-Z_][a-zA-Z0-9_$]*)\s*(?:#\s*\(([\s\S]*?)\))?\s*\(([\s\S]*?)\)\s*;([\s\S]*?)endmodule/m.exec(clean);
  if (!header) return null;

  const name = header[1];
  const paramHeader = header[2] || '';
  const portHeader = header[3] || '';
  const body = header[4] || '';

  const params = {};
  const widths = {};
  const ports = [];
  const signals = {};

  // Parse header & body parameters
  const paramRe = /\b(?:parameter|localparam)\s+(?:\[[^\]]+\]\s+)?([a-zA-Z_][a-zA-Z0-9_$]*)\s*=\s*([^;,)]+)/g;
  let pm;
  while ((pm = paramRe.exec(paramHeader + '\n' + body)) !== null) {
    const pName = pm[1];
    if (pName in paramOverrides) {
      params[pName] = BigInt(paramOverrides[pName]);
    } else {
      params[pName] = evalConstExpr(pm[2], params);
    }
  }

  // Parse ports
  const portLines = portHeader.split(',');
  let lastDir = 'input';
  let lastW = 1;
  for (const raw of portLines) {
    const line = raw.trim();
    if (!line) continue;
    const dm = /\b(input|output|inout)\b/.exec(line);
    if (dm) lastDir = dm[1];
    const wm = /\[([^\]]+)\]/.exec(line);
    if (wm) lastW = parseWidthExpr(wm[1], params).width;
    else if (dm) lastW = 1;
    const nm = /([a-zA-Z_][a-zA-Z0-9_$]*)\s*(?:=.*)?$/.exec(line);
    if (nm) {
      ports.push({ name: nm[1], dir: lastDir, width: lastW });
      widths[nm[1]] = lastW;
      signals[nm[1]] = 0n;
    }
  }

  // Parse internal reg/wire/logic
  const declRe = /\b(reg|wire|logic)\s+(?:\[([^\]]+)\])?\s*([^;]+);/g;
  let sm;
  while ((sm = declRe.exec(body)) !== null) {
    const w = sm[2] ? parseWidthExpr(sm[2], params).width : 1;
    for (const part of sm[3].split(',')) {
      const n = part.trim().replace(/\s*=.*$/, '').replace(/\[.*\]$/, '');
      if (n && !(n in widths)) {
        widths[n] = w;
        signals[n] = 0n;
      }
    }
  }

  // Parse continuous assign statements
  const assigns = [];
  const assignRe = /\bassign\s+([a-zA-Z_][a-zA-Z0-9_$]*)\s*=\s*([^;]+);/g;
  let am;
  while ((am = assignRe.exec(body)) !== null) {
    assigns.push({ lhs: am[1].trim(), rhs: am[2].trim() });
  }

  // Parse always blocks
  const alwaysBlocks = [];
  const alwaysRe = /\balways\s*@\s*\(([^)]+)\)/g;
  let alm;
  while ((alm = alwaysRe.exec(body)) !== null) {
    const sens = alm[1].trim();
    const rest = body.slice(alm.index + alm[0].length);
    const ast = parseStatements(rest);
    if (ast) {
      const isComb = sens === '*';
      const posedges = [...sens.matchAll(/\bposedge\s+([a-zA-Z_][a-zA-Z0-9_$]*)/g)].map((m) => m[1]);
      const negedges = [...sens.matchAll(/\bnegedge\s+([a-zA-Z_][a-zA-Z0-9_$]*)/g)].map((m) => m[1]);
      alwaysBlocks.push({ isComb, posedges, negedges, ast });
    }
  }

  // Parse child instantiations
  const instances = [];
  const kw = new Set(['module', 'if', 'else', 'for', 'case', 'begin', 'end', 'always', 'assign', 'wire', 'reg', 'input', 'output', 'inout', 'parameter', 'localparam']);
  const instRe = /(?:^|[;\n])\s*([a-zA-Z_][a-zA-Z0-9_$]*)\s*(?:#\s*\(([\s\S]*?)\))?\s+([a-zA-Z_][a-zA-Z0-9_$]*)\s*\(([\s\S]*?)\)\s*;/g;
  let im;
  while ((im = instRe.exec(body)) !== null) {
    const modType = im[1];
    const pOvText = im[2] || '';
    const instName = im[3];
    const connText = im[4];
    if (kw.has(modType) || kw.has(instName)) continue;
    const connections = [];
    for (const cm of connText.matchAll(/\.([a-zA-Z_][a-zA-Z0-9_$]*)\s*\(\s*([^)]*)\s*\)/g)) {
      connections.push({ port: cm[1], signal: cm[2].trim() });
    }
    const instParams = {};
    for (const pm2 of pOvText.matchAll(/\.([a-zA-Z_][a-zA-Z0-9_$]*)\s*\(\s*([^)]*)\s*\)/g)) {
      instParams[pm2[1]] = evalConstExpr(pm2[2], params);
    }
    if (connections.length > 0) {
      instances.push({ module: modType, instance: instName, connections, instParams });
    }
  }

  return { name, ports, params, widths, signals, assigns, alwaysBlocks, instances };
}

// ---------------------------------------------------------------------------
// Interactive Simulation Session
// ---------------------------------------------------------------------------

export class InteractiveSimSession {
  constructor(analysis, topModuleName, paramOverrides = {}) {
    this.analysis = analysis;
    this.topModuleName = topModuleName || analysis.topModules[0];
    this.paramOverrides = paramOverrides;
    this.cycle = 0;
    this.periodNs = 10; // 100 MHz default (10ns per cycle)
    this.inputs = {};   // top-level forced input values
    this.stimulusQueue = []; // { atCycle, signal, value }
    this.history = [];  // array of snapshots: { cycle, values: { 'path.sig': hex/dec } }
    this.watchedSignals = [];
    this.instances = new Map(); // hierarchical path -> runtime state
    this.rawModuleTexts = new Map();

    for (const f of analysis.files.rtlFiles) {
      try {
        const txt = readFileSync(f.path, 'utf-8');
        const blocks = txt.match(/\bmodule\b[\s\S]*?\bendmodule\b/g) || [];
        for (const b of blocks) {
          const m = /^\s*module\s+([a-zA-Z_][a-zA-Z0-9_$]*)/.exec(stripComments(b));
          if (m) this.rawModuleTexts.set(m[1], b);
        }
      } catch {
        // ignore
      }
    }

    this.rootInst = this.instantiate(this.topModuleName, this.topModuleName, paramOverrides);
    this.initDefaultInputs();
    this.initDefaultWatch();
    this.evalCombinationalAll(this.rootInst);
    this.recordSnapshot();
  }

  instantiate(modName, hierPath, overrides = {}) {
    const raw = this.rawModuleTexts.get(modName);
    let def;
    if (raw) {
      def = compileModuleDef(raw, { ...overrides, ...(this.paramOverrides[modName] || {}) });
    } else if (modName === 'IBUFDS') {
      // Built-in Xilinx differential clock buffer stub
      def = {
        name: 'IBUFDS',
        ports: [{ name: 'I', dir: 'input', width: 1 }, { name: 'IB', dir: 'input', width: 1 }, { name: 'O', dir: 'output', width: 1 }],
        params: {}, widths: { I: 1, IB: 1, O: 1 }, signals: { I: 0n, IB: 1n, O: 0n },
        assigns: [{ lhs: 'O', rhs: 'I' }], alwaysBlocks: [], instances: [],
      };
    } else {
      def = { name: modName, ports: [], params: {}, widths: {}, signals: {}, assigns: [], alwaysBlocks: [], instances: [] };
    }

    const inst = {
      hierPath,
      module: modName,
      ...def,
      prevSignals: { ...def.signals },
      children: [],
    };
    this.instances.set(hierPath, inst);

    for (const ch of def.instances) {
      const childInst = this.instantiate(ch.module, `${hierPath}.${ch.instance}`, ch.instParams);
      inst.children.push({ inst: childInst, connections: ch.connections });
    }
    return inst;
  }

  initDefaultInputs() {
    for (const p of this.rootInst.ports) {
      if (p.dir !== 'input') continue;
      const n = p.name.toLowerCase();
      if (n.includes('rst_n')) this.inputs[p.name] = 0n; // start in reset for 2 cycles
      else if (n.includes('rst')) this.inputs[p.name] = 1n;
      else if (n.includes('uart_rx')) this.inputs[p.name] = 1n; // UART idle high
      else this.inputs[p.name] = 0n;
    }
  }

  initDefaultWatch() {
    const list = [];
    for (const p of this.rootInst.ports) {
      list.push({ path: `${this.rootInst.hierPath}.${p.name}`, width: p.width });
    }
    for (const ch of this.rootInst.children.slice(0, 4)) {
      for (const p of ch.inst.ports.slice(0, 4)) {
        list.push({ path: `${ch.inst.hierPath}.${p.name}`, width: p.width });
      }
    }
    this.watchedSignals = list;
  }

  setInput(name, value) {
    this.inputs[name] = BigInt(value);
  }

  queueUartBytes(signalName, bytes, cyclesPerBit = 10) {
    let c = this.cycle + 1;
    for (const byte of bytes) {
      // Start bit (0)
      this.stimulusQueue.push({ atCycle: c, signal: signalName, value: 0n });
      c += cyclesPerBit;
      // 8 data bits LSB first
      for (let b = 0; b < 8; b++) {
        this.stimulusQueue.push({ atCycle: c, signal: signalName, value: BigInt((byte >> b) & 1) });
        c += cyclesPerBit;
      }
      // Stop bit (1)
      this.stimulusQueue.push({ atCycle: c, signal: signalName, value: 1n });
      c += cyclesPerBit * 2;
    }
    return c - this.cycle;
  }

  evalCombinationalAll(inst) {
    // Propagate top inputs
    if (inst === this.rootInst) {
      for (const [k, v] of Object.entries(this.inputs)) {
        if (k in inst.signals) inst.signals[k] = v & maskOf(inst.widths[k] ?? 32);
      }
    }

    const ctx = { params: inst.params, signals: inst.signals, widths: inst.widths };
    for (let iter = 0; iter < 3; iter++) {
      for (const a of inst.assigns) {
        const w = inst.widths[a.lhs] ?? 32;
        inst.signals[a.lhs] = evalExpr(a.rhs, ctx) & maskOf(w);
      }
      for (const blk of inst.alwaysBlocks) {
        if (blk.isComb) execStmt(blk.ast, ctx, {});
      }
    }

    // Push inputs down to children, eval children, pull outputs up
    for (const { inst: ch, connections } of inst.children) {
      for (const conn of connections) {
        const portDef = ch.ports.find((p) => p.name === conn.port);
        if (portDef && portDef.dir === 'input' && conn.signal) {
          ch.signals[conn.port] = evalExpr(conn.signal, ctx) & maskOf(portDef.width);
        }
      }
      this.evalCombinationalAll(ch);
      for (const conn of connections) {
        const portDef = ch.ports.find((p) => p.name === conn.port);
        if (portDef && portDef.dir === 'output' && conn.signal && conn.signal in inst.signals) {
          const w = inst.widths[conn.signal] ?? 32;
          inst.signals[conn.signal] = (ch.signals[conn.port] ?? 0n) & maskOf(w);
        }
      }
    }
  }

  stepSequential(inst, isRstRelease) {
    const ctx = { params: inst.params, signals: inst.signals, widths: inst.widths };
    const pending = {};
    for (const blk of inst.alwaysBlocks) {
      if (blk.isComb) continue;
      // Trigger posedge clk (every cycle) or negedge rst_n when rst_n transitions 1->0
      const hasClk = blk.posedges.some((s) => s.toLowerCase().includes('clk'));
      const rstLow = blk.negedges.some((s) => (inst.signals[s] ?? 1n) === 0n);
      if (hasClk || rstLow || isRstRelease) {
        execStmt(blk.ast, ctx, pending);
      }
    }
    for (const [k, v] of Object.entries(pending)) {
      inst.signals[k] = v;
    }
    for (const { inst: ch } of inst.children) {
      this.stepSequential(ch, isRstRelease);
    }
  }

  stepCycles(count = 1, stopExpr = null) {
    const steps = Math.max(1, Math.min(20000, Number(count) || 1));
    for (let i = 0; i < steps; i++) {
      this.cycle++;
      // Auto-release reset after cycle 2 if still at default
      if (this.cycle === 3) {
        for (const p of this.rootInst.ports) {
          if (p.dir !== 'input') continue;
          const n = p.name.toLowerCase();
          if (n.includes('rst_n') && this.inputs[p.name] === 0n) this.inputs[p.name] = 1n;
          else if (n.includes('rst') && !n.includes('rst_n') && this.inputs[p.name] === 1n) this.inputs[p.name] = 0n;
        }
      }

      // Apply scheduled stimulus
      if (this.stimulusQueue.length > 0) {
        const remaining = [];
        for (const ev of this.stimulusQueue) {
          if (ev.atCycle <= this.cycle) this.inputs[ev.signal] = ev.value;
          else remaining.push(ev);
        }
        this.stimulusQueue = remaining;
      }

      this.evalCombinationalAll(this.rootInst);
      this.stepSequential(this.rootInst, false);
      this.evalCombinationalAll(this.rootInst);
      this.recordSnapshot();

      if (stopExpr && this.checkCondition(stopExpr)) {
        return { stoppedByCondition: true, cycle: this.cycle };
      }
    }
    return { stoppedByCondition: false, cycle: this.cycle };
  }

  checkCondition(expr) {
    // Support simple path.sig == val or sig == val
    const m = /^\s*([a-zA-Z0-9_.$]+)\s*(==|!=|>|<)\s*([0-9a-fA-Fx']+)\s*$/.exec(expr);
    if (!m) return false;
    const [, sigPath, op, rhsStr] = m;
    const rhs = evalConstExpr(rhsStr, {});
    const val = this.readSignalByPath(sigPath);
    if (val === null) return false;
    if (op === '==') return val === rhs;
    if (op === '!=') return val !== rhs;
    if (op === '>') return val > rhs;
    if (op === '<') return val < rhs;
    return false;
  }

  readSignalByPath(sigPath) {
    const parts = sigPath.split('.');
    if (parts.length === 1) {
      return this.rootInst.signals[parts[0]] ?? null;
    }
    const sigName = parts.pop();
    const inst = this.instances.get(parts.join('.'));
    return inst ? (inst.signals[sigName] ?? null) : null;
  }

  recordSnapshot() {
    const values = {};
    for (const [hierPath, inst] of this.instances.entries()) {
      for (const [sig, val] of Object.entries(inst.signals)) {
        values[`${hierPath}.${sig}`] = val.toString();
      }
    }
    this.history.push({ cycle: this.cycle, timeNs: this.cycle * this.periodNs, values });
    if (this.history.length > 5000) this.history.shift();
  }

  getCatalog() {
    const catalog = [];
    for (const [hierPath, inst] of this.instances.entries()) {
      const sigs = Object.keys(inst.widths).map((name) => ({
        name,
        path: `${hierPath}.${name}`,
        width: inst.widths[name],
        dir: inst.ports.find((p) => p.name === name)?.dir || 'internal',
        value: (inst.signals[name] ?? 0n).toString(),
      }));
      catalog.push({ hierPath, module: inst.module, signals: sigs });
    }
    return catalog;
  }

  getWaveformSlice(signalPaths, startIdx = 0, limit = 200) {
    const paths = signalPaths && signalPaths.length ? signalPaths : this.watchedSignals.map((w) => w.path);
    const total = this.history.length;
    const from = Math.max(0, Math.min(startIdx, Math.max(0, total - 1)));
    const slice = this.history.slice(from, from + limit);

    const series = paths.map((p) => {
      const parts = p.split('.');
      const sigName = parts.pop();
      const inst = this.instances.get(parts.join('.'));
      const width = inst?.widths?.[sigName] ?? 1;
      return {
        path: p,
        label: p.replace(`${this.rootInst.hierPath}.`, ''),
        width,
        samples: slice.map((h) => h.values[p] ?? '0'),
      };
    });

    return {
      cycle: this.cycle,
      totalSamples: total,
      fromIndex: from,
      cycles: slice.map((h) => h.cycle),
      timesNs: slice.map((h) => h.timeNs),
      series,
      inputs: Object.fromEntries(Object.entries(this.inputs).map(([k, v]) => [k, v.toString()])),
      pendingStimulus: this.stimulusQueue.length,
    };
  }

  exportVcd() {
    const lines = [
      `$date ${new Date().toISOString()} $end`,
      `$version FPGA Vivado Studio Interactive Sim $end`,
      `$timescale 1ns $end`,
    ];
    const idMap = new Map();
    let code = 33;
    const nextId = () => {
      const c = String.fromCharCode(code++);
      if (code > 126) code = 33;
      return c;
    };

    for (const [hierPath, inst] of this.instances.entries()) {
      lines.push(`$scope module ${hierPath.split('.').pop()} $end`);
      for (const [sig, w] of Object.entries(inst.widths)) {
        const id = nextId();
        idMap.set(`${hierPath}.${sig}`, { id, width: w });
        lines.push(`$var wire ${w} ${id} ${sig} $end`);
      }
      lines.push(`$upscope $end`);
    }
    lines.push(`$enddefinitions $end`);

    for (const snap of this.history) {
      lines.push(`#${snap.timeNs}`);
      for (const [path, info] of idMap.entries()) {
        const val = BigInt(snap.values[path] ?? '0');
        if (info.width === 1) lines.push(`${val & 1n}${info.id}`);
        else lines.push(`b${val.toString(2)} ${info.id}`);
      }
    }
    return lines.join('\n');
  }
}
