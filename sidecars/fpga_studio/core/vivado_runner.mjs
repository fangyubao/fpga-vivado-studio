import { spawn, execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { detectAllToolchains, parseXprMetadata } from './toolchain_detector.mjs';
import { formatTranslatedLogs, translateEdaLogLine } from './log_translator.mjs';

export function detectVivadoInstallations() {
  return detectAllToolchains().vivado;
}

export { detectAllToolchains, parseXprMetadata };

function toTclPath(p) {
  return String(p || '').replace(/\\/g, '/');
}

/**
 * Vivado on Windows rejects paths containing Chinese/non-ASCII characters or
 * parentheses like "(A盘)" with `ERROR: [ProjectBase 2-104] Project name is illegal`.
 * We solve this transparently by creating a zero-copy Windows directory junction (`mklink /J`)
 * from an ASCII-safe directory in TEMP to the real project folder.
 */
export function ensureAsciiSafePath(fullPath) {
  if (!fullPath) return fullPath;
  const abs = resolve(fullPath);
  if (!/[^\x20-\x7E]|[()]/.test(abs)) {
    return abs;
  }

  // Mount the parent of `prj` (or the directory containing the file)
  const isFile = existsSync(abs) && !abs.endsWith('\\') && /\.[a-z0-9]+$/i.test(basename(abs));
  const fileDir = isFile ? dirname(abs) : abs;
  const mountTarget = basename(fileDir).toLowerCase() === 'prj' ? dirname(fileDir) : fileDir;

  const hash = createHash('md5').update(mountTarget.toLowerCase()).digest('hex').slice(0, 8);
  const safeBase = basename(mountTarget).replace(/[^a-zA-Z0-9_]/g, '_') || 'fpga_proj';
  const mountRoot = join(tmpdir(), 'agy_fpga_mounts');
  mkdirSync(mountRoot, { recursive: true });
  const junctionDir = join(mountRoot, `${safeBase}_${hash}`);

  if (!existsSync(junctionDir)) {
    try {
      execSync(`cmd /c mklink /J "${junctionDir}" "${mountTarget}"`, { stdio: 'ignore', windowsHide: true });
    } catch {
      return abs;
    }
  }

  const rel = relative(mountTarget, abs);
  return rel ? join(junctionDir, rel) : junctionDir;
}

function findBitstream(xprPath) {
  if (!xprPath) return null;
  const safeXpr = ensureAsciiSafePath(xprPath);
  const prjDir = dirname(safeXpr);
  const prjName = basename(safeXpr, '.xpr');
  for (const dir of [
    join(prjDir, `${prjName}.runs`, 'impl_1'),
    join(prjDir, 'adapted_local', `${prjName}_adapted.runs`, 'impl_1'),
    ...readdirSync(prjDir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && e.name.startsWith('adapted_'))
      .map((e) => join(prjDir, e.name, `${prjName}_adapted.runs`, 'impl_1')),
  ]) {
    if (!existsSync(dir)) continue;
    try {
      const files = readdirSync(dir).filter((f) => f.endsWith('.bit'));
      if (files.length) return join(dir, files[0]);
    } catch {}
  }
  return null;
}

/**
 * Generates Tcl that either opens an .xpr directly OR automatically adapts it
 * if the .xpr was created by a newer Vivado version (e.g. 2020.2 on a 2019.2 host),
 * while transparently routing around Chinese/parenthesis paths via directory junctions.
 */
export function buildOpenOrAdaptProjectTcl(xprPath, installedVivadoVersion = '') {
  const safeXprPath = ensureAsciiSafePath(xprPath);
  const meta = parseXprMetadata(safeXprPath);
  const xprTcl = toTclPath(safeXprPath);
  if (!meta) {
    return `open_project {${xprTcl}}`;
  }

  const hostVer = String(installedVivadoVersion || '').trim();
  const xprVer = String(meta.createdVersion || '').trim();
  const needsAdapt = Boolean(hostVer && xprVer && xprVer.localeCompare(hostVer, undefined, { numeric: true }) > 0);

  const safeVerSlug = (hostVer || 'local').replace(/[^a-zA-Z0-9_]/g, '_');
  const adaptedDir = toTclPath(join(dirname(safeXprPath), `adapted_${safeVerSlug}`));
  const adaptedName = `${meta.projectName}_adapted`;
  const adaptedXpr = `${adaptedDir}/${adaptedName}.xpr`;

  const srcFiles = meta.filesets.sources_1
    .filter((f) => f.exists && ['.v', '.sv', '.vhd', '.vh'].includes(f.ext))
    .map((f) => `{${toTclPath(ensureAsciiSafePath(f.path))}}`);
  const xdcFiles = meta.filesets.constrs_1
    .filter((f) => f.exists && f.ext === '.xdc')
    .map((f) => `{${toTclPath(ensureAsciiSafePath(f.path))}}`);
  const simFiles = meta.filesets.sim_1
    .filter((f) => f.exists && ['.v', '.sv', '.vhd'].includes(f.ext))
    .map((f) => `{${toTclPath(ensureAsciiSafePath(f.path))}}`);

  const reconstructTcl = [
    `puts "(FPGA Studio) Auto-adapting project ${meta.projectName} (created in Vivado ${xprVer || 'unknown'}) for installed Vivado [version -short]..."`,
    `if {[file exists {${adaptedXpr}}]} {`,
    `  open_project {${adaptedXpr}}`,
    `} else {`,
    `  create_project -force ${adaptedName} {${adaptedDir}} -part ${meta.part || 'xczu4ev-sfvc784-2-i'}`,
    srcFiles.length ? `  add_files -fileset sources_1 [list ${srcFiles.join(' ')}]` : '',
    xdcFiles.length ? `  add_files -fileset constrs_1 [list ${xdcFiles.join(' ')}]` : '',
    simFiles.length ? `  add_files -fileset sim_1 [list ${simFiles.join(' ')}]` : '',
    meta.topModule ? `  set_property top ${meta.topModule} [get_filesets sources_1]` : '',
    meta.simTopModule ? `  set_property top ${meta.simTopModule} [get_filesets sim_1]` : '',
    `  update_compile_order -fileset sources_1`,
    `}`,
  ].filter(Boolean).join('\n');

  if (needsAdapt) {
    return [
      `if {[llength [get_projects -quiet]] > 0} { close_project -quiet }`,
      reconstructTcl,
    ].join('\n');
  }

  return [
    `if {[llength [get_projects -quiet]] > 0} { close_project -quiet }`,
    `if {[catch {open_project {${xprTcl}}} __open_err]} {`,
    `  puts "(FPGA Studio) Direct open_project failed ($__open_err). Falling back to auto-adaptation..."`,
    reconstructTcl,
    `}`,
  ].join('\n');
}

/**
 * Persistent Interactive Vivado Tcl Session (`vivado -mode tcl`).
 * Stays alive across commands so both the Agent (via MCP) and the User (via Sidecar UI)
 * can run arbitrary Tcl commands, inspect the design, or step XSim with zero startup delay.
 */
export class PersistentVivadoSession {
  constructor() {
    this.child = null;
    this.vivadoPath = null;
    this.vivadoVersion = null;
    this.state = 'stopped';
    this.currentProject = null;
    this.logs = [];
    this.seq = 0;
    this.queue = Promise.resolve();
    this.activeListener = null;
    this.lineBuf = '';
    this.workDir = join(tmpdir(), 'fpga_vivado_studio_session');
    mkdirSync(this.workDir, { recursive: true });
  }

  pushLog(line) {
    if (!line) return;
    this.logs.push(line);
    if (this.logs.length > 1000) this.logs.shift();
  }

  status() {
    const recent = this.logs.slice(-300);
    return {
      state: this.state,
      vivadoPath: this.vivadoPath,
      vivadoVersion: this.vivadoVersion,
      currentProject: this.currentProject,
      pid: this.child?.pid || null,
      logs: recent,
      translatedLogs: recent.map((raw) => ({ raw, zh: translateEdaLogLine(raw) })),
      bilingualLogs: formatTranslatedLogs(recent, 'bi'),
    };
  }

  async ensureStarted(preferredVivadoPath = null) {
    if (this.child && (this.state === 'ready' || this.state === 'busy')) {
      return this.status();
    }
    const toolchains = detectAllToolchains();
    const target = preferredVivadoPath
      ? (toolchains.vivado.find((v) => v.path.toLowerCase() === preferredVivadoPath.toLowerCase()) || { path: preferredVivadoPath, version: 'custom' })
      : toolchains.preferredVivado;

    if (!target || !existsSync(target.path)) {
      throw new Error('No valid Vivado installation found on this computer.');
    }

    this.vivadoPath = target.path;
    this.vivadoVersion = target.version;
    this.state = 'starting';
    this.pushLog(`(Vivado Bridge) Launching persistent session: ${target.path} -mode tcl`);

    const child = spawn(`"${target.path}"`, ['-mode', 'tcl', '-nojournal', '-nolog'], {
      cwd: this.workDir,
      shell: true,
      windowsHide: true,
    });
    this.child = child;

    const handleChunk = (chunk) => {
      this.lineBuf += chunk.toString('utf-8');
      let nl;
      while ((nl = this.lineBuf.indexOf('\n')) !== -1) {
        const line = this.lineBuf.slice(0, nl).replace(/\r$/, '');
        this.lineBuf = this.lineBuf.slice(nl + 1);
        if (!line.startsWith('___AGY_')) {
          this.pushLog(line);
        }
        if (this.activeListener) {
          this.activeListener(line);
        }
      }
    };

    child.stdout.on('data', handleChunk);
    child.stderr.on('data', handleChunk);
    child.on('close', (code) => {
      this.pushLog(`(Vivado Bridge) Session exited with code ${code}`);
      this.state = 'stopped';
      this.child = null;
      if (this.activeListener) {
        this.activeListener(`___AGY_ABORT___:${code}`);
      }
    });

    const bootRes = await this.evalTcl('puts "Vivado [version -short] Persistent Tcl Bridge Ready"', 45000);
    if (!bootRes.ok) {
      throw new Error(`Failed to initialize Vivado Tcl session: ${bootRes.error}`);
    }
    return this.status();
  }

  evalTcl(tclScript, timeoutMs = 180000) {
    const runOne = async () => {
      if (!this.child) {
        await this.ensureStarted(this.vivadoPath);
      }
      const cmdId = `${Date.now()}_${++this.seq}`;
      const beginTag = `___AGY_BEGIN_${cmdId}___`;
      const endTag = `___AGY_END_${cmdId}___`;
      const errPrefix = `___AGY_ERR_${cmdId}___:`;
      const retPrefix = `___AGY_RET_${cmdId}___:`;

      // Stage user script to a temp file and source it so multi-line scripts and UTF-8 never break on Windows console stdin
      const scriptFile = join(this.workDir, `cmd_${cmdId}.tcl`);
      writeFileSync(scriptFile, tclScript, 'utf-8');

      const wrapped = [
        `puts "${beginTag}"`,
        `if {[catch {source -notrace {${toTclPath(scriptFile)}}} __agy_res]} {`,
        `  puts "${errPrefix}$__agy_res"`,
        `} else {`,
        `  if {$__agy_res ne ""} { puts "${retPrefix}$__agy_res" }`,
        `}`,
        `puts "${endTag}"`,
        ``,
      ].join('\n');

      this.state = 'busy';
      this.pushLog(`vivado% ${tclScript.split('\n').slice(0, 3).join(' ; ')}${tclScript.includes('\n') ? ' ...' : ''}`);
      const t0 = Date.now();

      return new Promise((resolvePromise) => {
        let capturing = false;
        const outLines = [];
        let retVal = '';
        let errVal = null;

        const cleanupFile = () => {
          try { unlinkSync(scriptFile); } catch {}
        };

        const timer = setTimeout(() => {
          cleanupFile();
          this.activeListener = null;
          this.state = 'ready';
          resolvePromise({
            ok: false,
            output: outLines.join('\n'),
            returnValue: retVal,
            error: `Command timed out after ${timeoutMs}ms`,
            elapsedMs: Date.now() - t0,
          });
        }, timeoutMs);

        this.activeListener = (line) => {
          if (line.startsWith('___AGY_ABORT___')) {
            clearTimeout(timer);
            cleanupFile();
            this.activeListener = null;
            resolvePromise({
              ok: false,
              output: outLines.join('\n'),
              returnValue: '',
              error: 'Vivado session terminated unexpectedly',
              elapsedMs: Date.now() - t0,
            });
            return;
          }
          if (line.includes(beginTag)) {
            capturing = true;
            return;
          }
          if (line.includes(endTag)) {
            clearTimeout(timer);
            cleanupFile();
            this.activeListener = null;
            this.state = 'ready';
            const rawOut = outLines.join('\n');
            resolvePromise({
              ok: errVal === null,
              output: rawOut,
              translatedOutput: formatTranslatedLogs(outLines, 'bi'),
              returnValue: retVal,
              error: errVal,
              elapsedMs: Date.now() - t0,
            });
            return;
          }
          if (!capturing) return;
          if (line.startsWith(errPrefix)) {
            errVal = line.slice(errPrefix.length);
            this.pushLog(`[TCL ERROR] ${errVal}`);
          } else if (line.startsWith(retPrefix)) {
            retVal = line.slice(retPrefix.length);
            if (retVal.trim()) {
              this.pushLog(`[Return] ${retVal}`);
              outLines.push(`[Return] ${retVal}`);
            }
          } else {
            outLines.push(line);
          }
        };

        this.child.stdin.write(wrapped, 'utf-8');
      });
    };

    const next = this.queue.then(runOne, runOne);
    this.queue = next.catch(() => {});
    return next;
  }

  async openProject(xprPath, preferredVivadoPath = null) {
    await this.ensureStarted(preferredVivadoPath || this.vivadoPath);
    const safeXpr = ensureAsciiSafePath(xprPath);
    const tcl = buildOpenOrAdaptProjectTcl(safeXpr, this.vivadoVersion);
    const res = await this.evalTcl(tcl, 120000);
    if (res.ok) {
      this.currentProject = xprPath;
    }
    return {
      ...res,
      mappedAsciiPath: safeXpr,
      xprMetadata: parseXprMetadata(safeXpr),
      session: this.status(),
    };
  }

  async runHighLevelAction(action, xprPath, customTcl = '', preferredVivadoPath = null) {
    await this.ensureStarted(preferredVivadoPath || this.vivadoPath);
    if (action === 'custom') {
      return this.evalTcl(customTcl, 300000);
    }
    if (xprPath && this.currentProject !== xprPath) {
      const openRes = await this.openProject(xprPath, preferredVivadoPath);
      if (!openRes.ok) return openRes;
    }

    const buildDumpRunLogTcl = (runName) => [
      `set __rdir [get_property DIRECTORY [get_runs ${runName}]]`,
      `if {[file exists "$__rdir/runme.log"]} {`,
      `  set __fp [open "$__rdir/runme.log" r]`,
      `  set __lines [split [read $__fp] "\\n"]`,
      `  close $__fp`,
      `  foreach __l $__lines {`,
      `    if {[regexp {^(INFO:\\s*\\[(Synth|Opt|Place|Physopt|Route|Timing|DRC|Project|Device|Common)|WARNING:|CRITICAL WARNING:|ERROR:|Command:|Starting |Finished |[a-z_]+_design completed|[0-9]+ Infos,)} $__l]} {`,
      `      puts $__l`,
      `    }`,
      `  }`,
      `}`,
    ].join('\n');

    if (action === 'synth') {
      const tcl = [
        `reset_run synth_1`,
        `launch_runs synth_1 -jobs 4`,
        `wait_on_run synth_1`,
        buildDumpRunLogTcl('synth_1'),
        `puts "SYNTH_STATUS=[get_property STATUS [get_runs synth_1]]"`,
        `puts "SYNTH_PROGRESS=[get_property PROGRESS [get_runs synth_1]]"`,
      ].join('\n');
      return this.evalTcl(tcl, 600000);
    }

    if (action === 'impl') {
      const tcl = [
        `if {[get_property PROGRESS [get_runs synth_1]] != "100%"} {`,
        `  reset_run synth_1`,
        `  launch_runs synth_1 -jobs 4`,
        `  wait_on_run synth_1`,
        buildDumpRunLogTcl('synth_1'),
        `}`,
        `reset_run impl_1`,
        `launch_runs impl_1 -to_step write_bitstream -jobs 4`,
        `wait_on_run impl_1`,
        buildDumpRunLogTcl('impl_1'),
        `puts "IMPL_STATUS=[get_property STATUS [get_runs impl_1]]"`,
      ].join('\n');
      return this.evalTcl(tcl, 900000);
    }

    if (action === 'program') {
      const bit = findBitstream(xprPath || this.currentProject);
      if (!bit) {
        return { ok: false, error: '未找到 .bit 比特流文件，请先执行“实现 & 比特流”。', output: '' };
      }
      const tcl = [
        `open_hw_manager -quiet`,
        `connect_hw_server -allow_non_jtag -quiet`,
        `open_hw_target -quiet`,
        `set dev [lindex [get_hw_devices] 0]`,
        `current_hw_device $dev`,
        `refresh_hw_device -update_hw_probes false $dev`,
        `set_property PROGRAM.FILE {${toTclPath(bit)}} $dev`,
        `program_hw_devices $dev`,
        `puts "PROGRAMMED_OK=${toTclPath(bit)}"`,
      ].join('\n');
      return this.evalTcl(tcl, 180000);
    }

    if (action === 'sim') {
      const tcl = [
        `if {[current_sim -quiet] ne ""} { close_sim -force -quiet }`,
        `launch_simulation -mode behavioral`,
        `puts "XSIM_ACTIVE=[current_sim]"`,
      ].join('\n');
      return this.evalTcl(tcl, 240000);
    }

    if (action === 'report_timing') {
      const tcl = [
        `if {[current_design -quiet] eq ""} { open_run synth_1 -name synth_1 }`,
        `report_timing_summary -delay_type max -max_paths 5 -nworst 1`,
      ].join('\n');
      return this.evalTcl(tcl, 120000);
    }

    if (action === 'report_utilization') {
      const tcl = [
        `if {[current_design -quiet] eq ""} { open_run synth_1 -name synth_1 }`,
        `report_utilization`,
      ].join('\n');
      return this.evalTcl(tcl, 120000);
    }

    throw new Error(`Unknown action: ${action}`);
  }

  stop() {
    if (this.child) {
      try {
        if (process.platform === 'win32' && this.child.pid) {
          execSync(`taskkill /pid ${this.child.pid} /T /F`, { stdio: 'ignore' });
        } else {
          this.child.kill('SIGTERM');
        }
      } catch {}
      this.child = null;
    }
    this.state = 'stopped';
    this.currentProject = null;
    this.pushLog('(Vivado Bridge) Persistent session stopped.');
    return this.status();
  }
}

export const sharedVivadoSession = new PersistentVivadoSession();

export class VivadoJobManager {
  constructor() {
    this.session = sharedVivadoSession;
  }

  status() {
    const st = this.session.status();
    return {
      state: st.state === 'busy' || st.state === 'starting' ? 'running' : (st.state === 'ready' ? 'ready (session alive)' : st.state),
      rawState: st.state,
      vivadoPath: st.vivadoPath,
      vivadoVersion: st.vivadoVersion,
      currentProject: st.currentProject,
      pid: st.pid,
      logs: st.logs,
      translatedLogs: st.translatedLogs,
      bilingualLogs: st.bilingualLogs,
    };
  }

  start({ vivadoPath, action, xprPath, customTcl }) {
    this.session.runHighLevelAction(action, xprPath, customTcl, vivadoPath).catch((err) => {
      this.session.pushLog(`[ERROR] ${err.message}`);
    });
    return this.status();
  }

  async evalTcl({ vivadoPath, tcl, timeoutMs }) {
    if (vivadoPath && this.session.vivadoPath !== vivadoPath && this.session.state === 'stopped') {
      await this.session.ensureStarted(vivadoPath);
    }
    return this.session.evalTcl(tcl, timeoutMs || 180000);
  }

  stop() {
    return this.session.stop();
  }
}
