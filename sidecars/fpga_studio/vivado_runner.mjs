import { spawn, execSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

export function detectVivadoInstallations() {
  const found = [];
  const seen = new Set();

  const roots = ['C:\\Xilinx\\Vivado', 'D:\\Xilinx\\Vivado', 'E:\\Xilinx\\Vivado'];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    try {
      for (const ver of readdirSync(root)) {
        const bat = join(root, ver, 'bin', 'vivado.bat');
        if (existsSync(bat) && !seen.has(bat.toLowerCase())) {
          seen.add(bat.toLowerCase());
          found.push({ version: ver, path: bat });
        }
      }
    } catch {
      // ignore
    }
  }

  try {
    const whereOut = execSync('where vivado', { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] });
    for (const line of whereOut.split(/\r?\n/)) {
      const p = line.trim();
      if (p && existsSync(p) && !seen.has(p.toLowerCase())) {
        seen.add(p.toLowerCase());
        const m = /Vivado[\\/]([^\\/]+)[\\/]bin/i.exec(p);
        found.push({ version: m ? m[1] : 'PATH', path: p });
      }
    }
  } catch {
    // not in PATH
  }

  found.sort((a, b) => b.version.localeCompare(a.version));
  return found;
}

function findBitstream(xprPath) {
  const prjDir = dirname(xprPath);
  const prjName = basename(xprPath, '.xpr');
  const implDir = join(prjDir, `${prjName}.runs`, 'impl_1');
  if (!existsSync(implDir)) return null;
  try {
    const files = readdirSync(implDir).filter((f) => f.endsWith('.bit'));
    return files.length ? join(implDir, files[0]) : null;
  } catch {
    return null;
  }
}

function toTclPath(p) {
  return p.replace(/\\/g, '/');
}

export function buildTclScript(action, xprPath, customTcl = '') {
  const xpr = toTclPath(xprPath);
  if (action === 'custom') {
    return customTcl;
  }
  if (action === 'synth') {
    return [
      `open_project "${xpr}"`,
      `reset_run synth_1`,
      `launch_runs synth_1 -jobs 4`,
      `wait_on_run synth_1`,
      `puts "=== SYNTHESIS STATUS: [get_property STATUS [get_runs synth_1]] ==="`,
      `open_run synth_1 -name synth_1`,
      `report_timing_summary -delay_type max -max_paths 5 -nworst 1`,
      `close_project`,
      `exit`,
    ].join('\n');
  }
  if (action === 'impl') {
    return [
      `open_project "${xpr}"`,
      `if {[get_property PROGRESS [get_runs synth_1]] != "100%"} {`,
      `  launch_runs synth_1 -jobs 4`,
      `  wait_on_run synth_1`,
      `}`,
      `reset_run impl_1`,
      `launch_runs impl_1 -to_step write_bitstream -jobs 4`,
      `wait_on_run impl_1`,
      `puts "=== IMPL STATUS: [get_property STATUS [get_runs impl_1]] ==="`,
      `close_project`,
      `exit`,
    ].join('\n');
  }
  if (action === 'program') {
    const bit = findBitstream(xprPath);
    const bitTcl = bit ? toTclPath(bit) : '';
    return [
      `open_hw_manager`,
      `connect_hw_server -allow_non_jtag`,
      `open_hw_target`,
      `set dev [lindex [get_hw_devices] 0]`,
      `current_hw_device $dev`,
      `refresh_hw_device -update_hw_probes false $dev`,
      bitTcl
        ? `set_property PROGRAM.FILE "${bitTcl}" $dev`
        : `puts "ERROR: No .bit file found in impl_1. Run Implementation & Bitstream first."`,
      bitTcl ? `program_hw_devices $dev` : ``,
      bitTcl ? `puts "=== PROGRAMMED SUCCESSFULLY ==="` : ``,
      `close_hw_manager`,
      `exit`,
    ].filter(Boolean).join('\n');
  }
  if (action === 'sim') {
    return [
      `open_project "${xpr}"`,
      `launch_simulation -mode behavioral`,
      `run 1000 ns`,
      `close_sim`,
      `close_project`,
      `exit`,
    ].join('\n');
  }
  throw new Error(`Unknown Vivado action: ${action}`);
}

export class VivadoJobManager {
  constructor() {
    this.current = null;
    this.child = null;
  }

  status() {
    if (!this.current) {
      return { state: 'idle', action: null, logs: [], exitCode: null };
    }
    return {
      state: this.current.state,
      action: this.current.action,
      xprPath: this.current.xprPath,
      startedAt: this.current.startedAt,
      finishedAt: this.current.finishedAt,
      exitCode: this.current.exitCode,
      logs: this.current.logs.slice(-250),
    };
  }

  start({ vivadoPath, action, xprPath, customTcl }) {
    if (this.current && this.current.state === 'running') {
      throw new Error('A Vivado job is already running. Stop it before starting a new one.');
    }
    if (!vivadoPath || !existsSync(vivadoPath)) {
      throw new Error(`Vivado executable not found: ${vivadoPath}`);
    }
    if (action !== 'custom' && (!xprPath || !existsSync(xprPath))) {
      throw new Error(`.xpr project file not found: ${xprPath}`);
    }

    const workDir = join(tmpdir(), 'fpga_vivado_studio');
    mkdirSync(workDir, { recursive: true });
    const tclPath = join(workDir, `run_${action}_${Date.now()}.tcl`);
    const tclContent = buildTclScript(action, xprPath || '', customTcl || '');
    writeFileSync(tclPath, tclContent, 'utf-8');

    const job = {
      state: 'running',
      action,
      xprPath,
      tclPath,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      exitCode: null,
      logs: [`[FPGA Studio] Running ${action} using ${vivadoPath}`, `[FPGA Studio] Tcl: ${tclPath}`, '---'],
    };
    this.current = job;

    const child = spawn(`"${vivadoPath}"`, ['-mode', 'batch', '-source', `"${tclPath}"`, '-nojournal', '-nolog'], {
      shell: true,
      windowsHide: true,
    });
    this.child = child;

    const pushChunk = (chunk) => {
      const lines = chunk.toString('utf-8').split(/\r?\n/);
      for (const line of lines) {
        if (line.trim()) {
          job.logs.push(line);
          if (job.logs.length > 600) job.logs.shift();
        }
      }
    };

    child.stdout.on('data', pushChunk);
    child.stderr.on('data', pushChunk);
    child.on('error', (err) => {
      job.logs.push(`[ERROR] ${err.message}`);
      job.state = 'error';
      job.finishedAt = new Date().toISOString();
      this.child = null;
    });
    child.on('close', (code) => {
      job.exitCode = code;
      job.state = code === 0 ? 'done' : 'error';
      job.finishedAt = new Date().toISOString();
      job.logs.push(`---`, `[FPGA Studio] Process exited with code ${code}`);
      this.child = null;
    });

    return this.status();
  }

  stop() {
    if (this.child) {
      try {
        if (process.platform === 'win32' && this.child.pid) {
          execSync(`taskkill /pid ${this.child.pid} /T /F`, { stdio: 'ignore' });
        } else {
          this.child.kill('SIGTERM');
        }
      } catch {
        // ignore
      }
      if (this.current) {
        this.current.state = 'stopped';
        this.current.finishedAt = new Date().toISOString();
        this.current.logs.push('[FPGA Studio] Job stopped by user.');
      }
      this.child = null;
    }
    return this.status();
  }
}
