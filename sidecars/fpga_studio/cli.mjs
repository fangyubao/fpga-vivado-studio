#!/usr/bin/env node
/**
 * Headless CLI for FPGA Vivado Studio backend.
 * Usage:
 *   node cli.mjs toolchains
 *   node cli.mjs analyze <projectDir>
 *   node cli.mjs timing <projectDir> [moduleName] [layerMode] [cycles]
 *   node cli.mjs create <name> <parentDir> [part] [template]
 *   node cli.mjs sim <projectDir> <cycles> [stopExpr]
 *   node cli.mjs vivado-open <xprPath>
 *   node cli.mjs vivado-tcl "<tclScript>"
 */
import { analyzeProject, generateTimingDiagram } from './core/verilog_parser.mjs';
import { createFpgaProject } from './core/project_manager.mjs';
import { InteractiveSimSession } from './core/rtl_sim.mjs';
import { detectAllToolchains, parseXprMetadata, sharedVivadoSession } from './core/vivado_runner.mjs';

const [, , cmd, ...args] = process.argv;

async function main() {
  if (cmd === 'toolchains') {
    console.log(JSON.stringify(detectAllToolchains(), null, 2));
  } else if (cmd === 'analyze') {
    const res = analyzeProject(args[0]);
    console.log(JSON.stringify({
      projectName: res.projectName,
      xprPath: res.xprPath,
      xprMeta: res.xprPath ? parseXprMetadata(res.xprPath) : null,
      topModules: res.topModules,
      hierarchy: res.hierarchy,
      constraintsCount: res.constraints.length,
    }, null, 2));
  } else if (cmd === 'timing') {
    const a = analyzeProject(args[0]);
    const res = generateTimingDiagram(a, args[1] || a.topModules[0], args[2] || 'children', Number(args[3]) || 32);
    console.log(JSON.stringify(res, null, 2));
  } else if (cmd === 'create') {
    const res = createFpgaProject({ name: args[0], parentDir: args[1], part: args[2], template: args[3] });
    console.log(JSON.stringify(res, null, 2));
  } else if (cmd === 'sim') {
    const a = analyzeProject(args[0]);
    const sim = new InteractiveSimSession(a, a.topModules[0]);
    const res = sim.stepCycles(Number(args[1]) || 50, args[2] || null);
    console.log(JSON.stringify({ ...res, catalog: sim.getCatalog().map((c) => c.hierPath) }, null, 2));
  } else if (cmd === 'vivado-open') {
    const res = await sharedVivadoSession.openProject(args[0]);
    const projInfo = await sharedVivadoSession.evalTcl('puts "OPEN_PROJ=[current_project] PART=[get_property PART [current_project]] TOP=[get_property TOP [get_filesets sources_1]]"');
    sharedVivadoSession.stop();
    console.log(JSON.stringify({ openResult: res, projInfo }, null, 2));
  } else if (cmd === 'vivado-tcl') {
    const res = await sharedVivadoSession.evalTcl(args.join(' '));
    sharedVivadoSession.stop();
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.error('Unknown command. Use: toolchains | analyze | timing | create | sim | vivado-open | vivado-tcl');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
