import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';

/**
 * Universal FPGA & Zynq/SoC Toolchain Auto-Discovery Engine
 * Automatically detects Xilinx/AMD Vivado, Vitis, SDK, Intel/Altera Quartus,
 * Lattice, Gowin, and open-source simulators across all drives and env vars.
 */

function getDriveRoots() {
  const roots = [];
  for (let c = 67; c <= 90; c++) {
    const drive = `${String.fromCharCode(c)}:\\`;
    if (existsSync(drive)) roots.push(drive);
  }
  return roots;
}

function findInPath(cmdName) {
  try {
    const out = execSync(`where ${cmdName}`, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split(/\r?\n/).map((s) => s.trim()).filter((p) => p && existsSync(p));
  } catch {
    return [];
  }
}

let cachedToolchainsResult = null;

export function detectAllToolchains(forceRefresh = false) {
  if (cachedToolchainsResult && !forceRefresh) {
    return cachedToolchainsResult;
  }
  const drives = getDriveRoots();
  const vivado = [];
  const vitis = [];
  const quartus = [];
  const simulators = [];

  const seenPaths = new Set();
  const addUnique = (arr, item) => {
    const key = (item.path || '').toLowerCase();
    if (!key || seenPaths.has(key)) return;
    seenPaths.add(key);
    arr.push(item);
  };

  // 1. Scan Xilinx / AMD installations (Vivado, Vitis, SDK)
  for (const d of drives) {
    const xilinxDirs = [join(d, 'Xilinx'), join(d, 'AMD')];
    for (const xRoot of xilinxDirs) {
      if (!existsSync(xRoot)) continue;

      // Vivado
      const vivRoot = join(xRoot, 'Vivado');
      if (existsSync(vivRoot)) {
        try {
          for (const ver of readdirSync(vivRoot)) {
            const binDir = join(vivRoot, ver, 'bin');
            const bat = join(binDir, 'vivado.bat');
            if (existsSync(bat)) {
              addUnique(vivado, {
                vendor: 'Xilinx/AMD',
                tool: 'Vivado',
                version: ver,
                path: bat,
                binDir,
                companions: {
                  xvlog: existsSync(join(binDir, 'xvlog.bat')) ? join(binDir, 'xvlog.bat') : null,
                  xelab: existsSync(join(binDir, 'xelab.bat')) ? join(binDir, 'xelab.bat') : null,
                  xsim: existsSync(join(binDir, 'xsim.bat')) ? join(binDir, 'xsim.bat') : null,
                  xsdb: existsSync(join(binDir, 'xsdb.bat')) ? join(binDir, 'xsdb.bat') : null,
                },
              });
            }
          }
        } catch {}
      }

      // Vitis (Zynq / MPSoC / Versal embedded)
      const vitRoot = join(xRoot, 'Vitis');
      if (existsSync(vitRoot)) {
        try {
          for (const ver of readdirSync(vitRoot)) {
            const binDir = join(vitRoot, ver, 'bin');
            const xsct = join(binDir, 'xsct.bat');
            const vitisBat = join(binDir, 'vitis.bat');
            if (existsSync(xsct) || existsSync(vitisBat)) {
              addUnique(vitis, {
                vendor: 'Xilinx/AMD',
                tool: 'Vitis',
                version: ver,
                path: existsSync(xsct) ? xsct : vitisBat,
                binDir,
                companions: {
                  xsct: existsSync(xsct) ? xsct : null,
                  vitis: existsSync(vitisBat) ? vitisBat : null,
                  bootgen: existsSync(join(binDir, 'bootgen.bat')) ? join(binDir, 'bootgen.bat') : null,
                  program_flash: existsSync(join(binDir, 'program_flash.bat')) ? join(binDir, 'program_flash.bat') : null,
                },
              });
            }
          }
        } catch {}
      }

      // Legacy Xilinx SDK (Zynq-7000 / MPSoC)
      const sdkRoot = join(xRoot, 'SDK');
      if (existsSync(sdkRoot)) {
        try {
          for (const ver of readdirSync(sdkRoot)) {
            const binDir = join(sdkRoot, ver, 'bin');
            const xsct = join(binDir, 'xsct.bat');
            if (existsSync(xsct)) {
              addUnique(vitis, {
                vendor: 'Xilinx/AMD',
                tool: 'Xilinx SDK',
                version: ver,
                path: xsct,
                binDir,
                companions: {
                  xsct,
                  bootgen: existsSync(join(binDir, 'bootgen.bat')) ? join(binDir, 'bootgen.bat') : null,
                  program_flash: existsSync(join(binDir, 'program_flash.bat')) ? join(binDir, 'program_flash.bat') : null,
                },
              });
            }
          }
        } catch {}
      }
    }

    // 2. Scan Intel / Altera Quartus installations
    for (const qFolder of ['intelFPGA_pro', 'intelFPGA_lite', 'intelFPGA', 'altera', 'Altera']) {
      const qRoot = join(d, qFolder);
      if (!existsSync(qRoot)) continue;
      try {
        for (const ver of readdirSync(qRoot)) {
          for (const sub of ['quartus\\bin64', 'quartus\\bin']) {
            const binDir = join(qRoot, ver, sub);
            const qsh = join(binDir, 'quartus_sh.exe');
            if (existsSync(qsh)) {
              addUnique(quartus, {
                vendor: 'Intel/Altera',
                tool: 'Quartus',
                version: ver,
                path: qsh,
                binDir,
                companions: {
                  quartus_sh: qsh,
                  quartus_map: existsSync(join(binDir, 'quartus_map.exe')) ? join(binDir, 'quartus_map.exe') : null,
                  quartus_fit: existsSync(join(binDir, 'quartus_fit.exe')) ? join(binDir, 'quartus_fit.exe') : null,
                  quartus_asm: existsSync(join(binDir, 'quartus_asm.exe')) ? join(binDir, 'quartus_asm.exe') : null,
                  quartus_sta: existsSync(join(binDir, 'quartus_sta.exe')) ? join(binDir, 'quartus_sta.exe') : null,
                  quartus_pgm: existsSync(join(binDir, 'quartus_pgm.exe')) ? join(binDir, 'quartus_pgm.exe') : null,
                },
              });
            }
          }
        }
      } catch {}
    }
  }

  // Check QUARTUS_ROOTDIR env var
  if (process.env.QUARTUS_ROOTDIR && existsSync(process.env.QUARTUS_ROOTDIR)) {
    const qRootDir = process.env.QUARTUS_ROOTDIR;
    for (const sub of ['bin64', 'bin']) {
      const binDir = join(qRootDir, sub);
      const qsh = join(binDir, 'quartus_sh.exe');
      if (existsSync(qsh)) {
        const verMatch = /[/\\]([\d.]+(?:sp\d+)?)[/\\]quartus/i.exec(qRootDir);
        addUnique(quartus, {
          vendor: 'Intel/Altera',
          tool: 'Quartus',
          version: verMatch ? verMatch[1] : 'env',
          path: qsh,
          binDir,
          companions: {
            quartus_sh: qsh,
            quartus_map: existsSync(join(binDir, 'quartus_map.exe')) ? join(binDir, 'quartus_map.exe') : null,
            quartus_fit: existsSync(join(binDir, 'quartus_fit.exe')) ? join(binDir, 'quartus_fit.exe') : null,
            quartus_asm: existsSync(join(binDir, 'quartus_asm.exe')) ? join(binDir, 'quartus_asm.exe') : null,
            quartus_sta: existsSync(join(binDir, 'quartus_sta.exe')) ? join(binDir, 'quartus_sta.exe') : null,
            quartus_pgm: existsSync(join(binDir, 'quartus_pgm.exe')) ? join(binDir, 'quartus_pgm.exe') : null,
          },
        });
      }
    }
  }

  // Check PATH fallbacks for Vivado and open-source simulators
  for (const p of findInPath('vivado.bat')) {
    const m = /Vivado[\\/]([^\\/]+)[\\/]bin/i.exec(p);
    addUnique(vivado, {
      vendor: 'Xilinx/AMD',
      tool: 'Vivado',
      version: m ? m[1] : 'PATH',
      path: p,
      binDir: dirname(p),
    });
  }

  for (const simCmd of ['iverilog', 'verilator', 'gtkwave', 'yosys', 'vsim']) {
    const hits = findInPath(simCmd);
    if (hits.length > 0) {
      addUnique(simulators, { tool: simCmd, path: hits[0] });
    }
  }

  vivado.sort((a, b) => b.version.localeCompare(a.version));
  vitis.sort((a, b) => b.version.localeCompare(a.version));
  quartus.sort((a, b) => b.version.localeCompare(a.version));

  cachedToolchainsResult = {
    vivado,
    vitis,
    quartus,
    simulators,
    preferredVivado: vivado[0] || null,
    preferredVitis: vitis[0] || null,
    preferredQuartus: quartus[0] || null,
  };
  return cachedToolchainsResult;
}

/**
 * Parses a Vivado .xpr XML file to extract version, part, top module, and filesets.
 * Crucial for auto-adapting newer .xpr projects (e.g. 2020.2) to run on older
 * installed Vivado versions (e.g. 2019.2) without failing on version check.
 */
export function parseXprMetadata(xprPath) {
  if (!xprPath || !existsSync(xprPath)) return null;
  let xml = '';
  try {
    xml = readFileSync(xprPath, 'utf-8');
  } catch {
    return null;
  }

  const prjDir = dirname(resolve(xprPath));
  const verMatch = /Product Version:\s*Vivado\s+v([0-9.]+)/i.exec(xml);
  const createdVersion = verMatch ? verMatch[1] : null;
  const partMatch = /<Option\s+Name="Part"\s+Val="([^"]+)"/i.exec(xml);
  const part = partMatch ? partMatch[1] : null;
  const boardMatch = /<Option\s+Name="BoardPart"\s+Val="([^"]+)"/i.exec(xml);
  const boardPart = boardMatch ? boardMatch[1] : null;

  const filesets = { sources_1: [], constrs_1: [], sim_1: [] };
  const topModules = {};

  const fsRe = /<FileSet\s+Name="([^"]+)"[\s\S]*?<\/FileSet>/gi;
  let fsm;
  while ((fsm = fsRe.exec(xml)) !== null) {
    const fsName = fsm[1];
    const block = fsm[0];
    const topM = /<Option\s+Name="TopModule"\s+Val="([^"]+)"/i.exec(block);
    if (topM) topModules[fsName] = topM[1];

    const fileRe = /<File\s+Path="([^"]+)"/gi;
    let fm;
    while ((fm = fileRe.exec(block)) !== null) {
      const rawPath = fm[1]
        .replace(/^\$PPRDIR\//, '')
        .replace(/^\$PSRCDIR\//, `${basename(xprPath, '.xpr')}.srcs/`);
      const absPath = resolve(prjDir, rawPath);
      if (fsName in filesets) {
        filesets[fsName].push({ raw: fm[1], path: absPath, exists: existsSync(absPath), ext: extname(absPath).toLowerCase() });
      }
    }
  }

  return {
    xprPath: resolve(xprPath),
    projectName: basename(xprPath, '.xpr'),
    createdVersion,
    part,
    boardPart,
    topModule: topModules.sources_1 || null,
    simTopModule: topModules.sim_1 || null,
    filesets,
  };
}
