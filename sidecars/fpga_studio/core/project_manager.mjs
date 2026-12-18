import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectAllToolchains, parseXprMetadata } from './toolchain_detector.mjs';
import { parseXdcConstraints, scanProjectFiles } from './verilog_parser.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SETTINGS_PATH = join(__dirname, '..', 'settings.json');

export const DEFAULT_ROOT = 'E:\\BaiduNetdiskDownload\\MPSoCP4A\\【新资料-Vivado_2020.2-持续更新中】正点原子MPSoC-P4开发板资料盘(A盘)\\4_SourceCode\\1_FPGA_Design\\XCZU4EV_FPGA';

export const FPGA_PARTS = [
  { label: 'Zynq UltraScale+ XCZU4EV-SFVC784-2-I (MPSoC-P4 高速级)', part: 'xczu4ev-sfvc784-2-i', family: 'Zynq UltraScale+' },
  { label: 'Zynq UltraScale+ XCZU4EV-SFVC784-1-I (MPSoC-P4 标准级)', part: 'xczu4ev-sfvc784-1-i', family: 'Zynq UltraScale+' },
  { label: 'Zynq UltraScale+ XCZU2CG-SFVC784-1-E', part: 'xczu2cg-sfvc784-1-e', family: 'Zynq UltraScale+' },
  { label: 'Zynq-7020 XC7Z020CLG400-2 (启明星/领航者)', part: 'xc7z020clg400-2', family: 'Zynq-7000' },
  { label: 'Zynq-7010 XC7Z010CLG400-1', part: 'xc7z010clg400-1', family: 'Zynq-7000' },
  { label: 'Artix-7 XC7A35TFGG484-2 (达芬奇/新起点)', part: 'xc7a35tfgg484-2', family: 'Artix-7' },
  { label: 'Artix-7 XC7A100TFGG484-2', part: 'xc7a100tfgg484-2', family: 'Artix-7' },
  { label: 'Kintex-7 XC7K325TFFG900-2', part: 'xc7k325tffg900-2', family: 'Kintex-7' },
  { label: 'Intel/Altera Cyclone IV EP4CE10F17C8', part: 'EP4CE10F17C8', family: 'Cyclone IV' },
];

export function loadSettings() {
  const auto = detectAllToolchains();
  let saved = {};
  if (existsSync(SETTINGS_PATH)) {
    try {
      saved = JSON.parse(readFileSync(SETTINGS_PATH, 'utf-8'));
    } catch {}
  }

  const vivadoPath = saved.vivadoPath || auto.preferredVivado?.path || '';
  const vitisPath = saved.vitisPath || auto.preferredVitis?.path || '';
  const quartusPath = saved.quartusPath || auto.preferredQuartus?.path || '';
  const modelsimPath = saved.modelsimPath || auto.simulators?.[0]?.path || '';
  const defaultRefDir = saved.defaultRefDir ?? (existsSync(DEFAULT_ROOT) ? DEFAULT_ROOT : '');
  const langMode = saved.langMode || 'bi_zh';

  return {
    vivadoPath,
    vivadoValid: Boolean(vivadoPath && existsSync(vivadoPath)),
    vitisPath,
    vitisValid: Boolean(vitisPath && existsSync(vitisPath)),
    quartusPath,
    quartusValid: Boolean(quartusPath && existsSync(quartusPath)),
    modelsimPath,
    modelsimValid: Boolean(modelsimPath && existsSync(modelsimPath)),
    defaultRefDir,
    langMode,
    detected: auto,
  };
}

export function saveSettings(newSettings = {}) {
  let cur = {};
  if (existsSync(SETTINGS_PATH)) {
    try { cur = JSON.parse(readFileSync(SETTINGS_PATH, 'utf-8')); } catch {}
  }
  const merged = { ...cur, ...newSettings };
  writeFileSync(SETTINGS_PATH, JSON.stringify(merged, null, 2), 'utf-8');
  return loadSettings();
}

let activeDialogProc = null;

export function openNativeFolderDialog(initialDir = '') {
  return new Promise((resolvePromise) => {
    if (activeDialogProc) {
      try { activeDialogProc.kill(); } catch {}
      activeDialogProc = null;
    }

    const exePath = join(__dirname, 'folder_picker.exe');
    const scriptPath = join(__dirname, 'folder_picker.ps1');
    const safeInit = (initialDir && existsSync(initialDir)) ? initialDir : (existsSync(DEFAULT_ROOT) ? DEFAULT_ROOT : '');

    let cmd = 'powershell.exe';
    let args = ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', scriptPath];
    if (existsSync(exePath)) {
      cmd = exePath;
      args = safeInit ? [safeInit] : [];
    } else if (safeInit) {
      args.push('-InitialDir', safeInit);
    }

    const child = execFile(cmd, args, { encoding: 'utf-8', timeout: 180000, windowsHide: false }, (err, stdout) => {
      if (activeDialogProc === child) activeDialogProc = null;
      if (err) return resolvePromise({ canceled: true, path: '' });
      const selected = (stdout || '').trim();
      resolvePromise({ canceled: !selected, path: selected });
    });
    activeDialogProc = child;
  });
}

export function listProjects(rootDir) {
  const root = (rootDir && rootDir.trim()) ? rootDir.trim() : DEFAULT_ROOT;
  if (!existsSync(root)) {
    return { root, exists: false, projects: [] };
  }
  const entries = readdirSync(root, { withFileTypes: true });
  const projects = [];

  const hasOwnProject = entries.some((e) =>
    (e.isFile() && /\.(xpr|qpf|v|sv|vhd|vhdl)$/i.test(e.name)) ||
    (e.isDirectory() && ['rtl', 'final', 'interface'].includes(e.name.toLowerCase()))
  );
  if (hasOwnProject) {
    projects.push({ name: `[当前总工程] ${basename(root)}`, path: root });
  }

  const subdirs = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !['rtl', 'sim', 'constrs', 'prj', 'doc', 'db', 'output_files', 'edited'].includes(e.name.toLowerCase()))
    .map((e) => ({ name: e.name, path: join(root, e.name) }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  projects.push(...subdirs);
  return { root, exists: true, projects };
}

/**
 * Step 1 -> Step 2 of New Project Wizard:
 * Scans a user-provided Reference / BSP / Demo / SDK folder to extract all
 * chip parts (.xpr), Vivado versions, common XDC pin mappings, IP cores (.xci),
 * and sample project names so Step 2 can auto-populate dropdowns and save Agent tokens.
 */
export function scanReferenceLibrary(refDir) {
  const dir = String(refDir || '').trim();
  if (!dir || !existsSync(dir)) {
    return {
      configured: false,
      refDir: dir,
      detectedParts: [],
      demos: [],
      commonPins: [],
      ipCores: [],
      allPartsCatalog: FPGA_PARTS,
    };
  }

  const listing = listProjects(dir);
  const partCounts = new Map();
  const verCounts = new Map();
  const pinMap = new Map();
  const ipCores = [];
  const demos = [];

  for (const proj of listing.projects.slice(0, 35)) {
    const scanned = scanProjectFiles(proj.path);
    const xprPath = scanned.xprFiles[0]?.path || null;
    const meta = xprPath ? parseXprMetadata(xprPath) : null;
    if (meta?.part) {
      partCounts.set(meta.part, (partCounts.get(meta.part) || 0) + 1);
    }
    if (meta?.createdVersion) {
      verCounts.set(meta.createdVersion, (verCounts.get(meta.createdVersion) || 0) + 1);
    }
    const pins = parseXdcConstraints(scanned.xdcFiles);
    for (const p of pins) {
      if (p.port && p.pin && !pinMap.has(p.port)) {
        pinMap.set(p.port, { port: p.port, pin: p.pin, iostandard: p.iostandard || 'LVCMOS33', fromDemo: proj.name });
      }
    }
    if (meta?.filesets?.sources_1) {
      for (const f of meta.filesets.sources_1) {
        if (f.ext === '.xci' || f.ext === '.bd') {
          ipCores.push({ name: basename(f.path), demo: proj.name, path: f.path });
        }
      }
    }
    demos.push({
      name: proj.name,
      path: proj.path,
      part: meta?.part || null,
      topModule: meta?.topModule || null,
      rtlCount: scanned.rtlFiles.length,
      pinCount: pins.length,
    });
  }

  const detectedParts = [...partCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([part, count]) => ({
      part,
      count,
      label: `${part} (从参考库 ${count} 个示例识别 · 推荐)`,
    }));

  const detectedVersions = [...verCounts.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => v);

  return {
    configured: true,
    refDir: dir,
    detectedParts,
    detectedVivadoVersion: detectedVersions[0] || null,
    demos,
    commonPins: [...pinMap.values()].slice(0, 40),
    ipCores: ipCores.slice(0, 30),
    allPartsCatalog: FPGA_PARTS,
  };
}

/**
 * Step 3 -> Step 4 of New Project Wizard:
 * Analyzes the user's requirement description and reference context to generate
 * interactive multiple-choice clarification questions (each with a custom text input option).
 */
export function generateRequirementQuestions({ description = '', part = '', refSummary = null }) {
  const text = String(description || '').toLowerCase();
  const hasDiffClkInRef = refSummary?.commonPins?.some((p) => /clk_p/i.test(p.port));
  const clkPinInfo = refSummary?.commonPins?.filter((p) => /clk/i.test(p.port)).map((p) => `${p.port}:${p.pin}`).join(', ');

  const questions = [];

  // Q1: Clock & Reset Architecture
  questions.push({
    id: 'clock_arch',
    title: '1. 系统时钟输入方式与频率 (Clock Architecture)',
    reason: '决定顶层模块端口是差分时钟 (IBUFDS) 还是单端时钟，以及分频计数器参数。',
    options: [
      hasDiffClkInRef
        ? `(推荐 · 对齐参考库) 差分时钟 sys_clk_p / sys_clk_n (${clkPinInfo || '含 IBUFDS 原语转换'}, 100MHz/200MHz)`
        : `(推荐) 单端系统时钟 sys_clk (100MHz, 低电平复位 sys_rst_n)`,
      `单端系统时钟 sys_clk (50MHz, 低电平复位 sys_rst_n)`,
      /xczu|xc7z/i.test(part) ? `Zynq PS 端提供 PL 逻辑时钟 (FCLK_CLK0 / pl_clk0)` : `外部晶振 + PLL/MMCM 倍频时钟`,
    ],
  });

  // Q2: Domain-specific functional parameters
  if (/uart|串口|通信|指令|包/.test(text)) {
    questions.push({
      id: 'func_detail',
      title: '2. 串口通信波特率与数据帧格式 (UART Protocol)',
      reason: '你的描述涉及串口功能，需要确认波特率与解析方式。',
      options: [
        `(推荐) 115200 bps，8位数据 / 1位停止 / 无校验，含帧头帧尾命令解析`,
        `115200 bps，单字节直接触发控制或回环测试`,
        `9600 bps，标准 8N1 串口收发`,
      ],
    });
  } else if (/hdmi|lcd|显示|彩条|图像|vga|摄像头|ov5645/.test(text)) {
    questions.push({
      id: 'func_detail',
      title: '2. 显示/视频输出接口与分辨率 (Display Resolution)',
      reason: '需要确认像素时钟与行场同步时序参数。',
      options: [
        `(推荐) 1280x720 @ 60Hz (720P 标准时序)`,
        `1920x1080 @ 60Hz (1080P 全高清时序)`,
        `800x480 @ 60Hz (RGB LCD 屏幕时序)`,
      ],
    });
  } else {
    questions.push({
      id: 'func_detail',
      title: '2. 核心控制逻辑与外设行为 (Core Logic & Peripherals)',
      reason: '确认状态机或外设控制的具体交互细节。',
      options: [
        `(推荐) 模块化分层设计：顶层例化控制子模块 + 状态机 + 计数器 (含呼吸灯/流水灯/按键消抖)`,
        `单模块紧凑设计：直接在顶层实现寄存器控制与输入输出响应`,
        `带 AXI-Lite / Valid-Ready 标准握手接口的 IP 子模块`,
      ],
    });
  }

  // Q3: Pin constraints & reference reuse
  questions.push({
    id: 'pin_reuse',
    title: '3. 硬件引脚约束 (.xdc) 生成策略 (Pin Constraints)',
    reason: '决定是否直接把参考资料库里的真实芯片引脚写入新工程。',
    options: [
      refSummary?.configured
        ? `(推荐) 自动从参考资料库提取匹配的物理引脚 (${refSummary.commonPins?.length || 0} 个常用引脚可复用)`
        : `(推荐) 生成标准 XDC 约束模板，预留端口注释`,
      `仅复用时钟与复位引脚，其余外设引脚留空待手动分配`,
    ],
  });

  // Q4: Simulation & Vivado deliverables
  questions.push({
    id: 'deliverables',
    title: '4. 工程交付与验证配置 (Deliverables & Testbench)',
    reason: '确认创建工程时需要同时生成的配套文件。',
    options: [
      `(推荐) 完整生成：RTL 源码 (.v) + 引脚约束 (.xdc) + 激励仿真 (tb_.v) + Vivado 工程脚本 (.tcl)`,
      `仅生成 RTL 源码 (.v) 与仿真文件 (tb_.v)，暂不生成 Vivado 工程`,
    ],
  });

  return { questions };
}

/**
 * Step 4 Final Action: Create project from Wizard specification
 */
export function createProjectFromWizard(payload) {
  const name = String(payload.name || 'my_fpga_project').trim().replace(/[^a-zA-Z0-9_]/g, '_') || 'my_fpga_project';
  const parentDir = (payload.parentDir && existsSync(payload.parentDir)) ? payload.parentDir : DEFAULT_ROOT;
  const part = payload.part || 'xczu4ev-sfvc784-2-i';
  const answers = payload.answers || {};
  const useDiffClk = String(answers.clock_arch || '').includes('差分') || String(answers.clock_arch || '').includes('IBUFDS');
  const isUart = /uart|串口/i.test(payload.userPrompt || '') || String(answers.func_detail || '').includes('bps');

  const baseRes = createFpgaProject({
    name,
    parentDir,
    part,
    template: isUart ? 'uart_ctrl' : 'led_blink',
    useDiffClk,
    commonPins: payload.commonPins || [],
  });

  // Save full requirement specification markdown so Agent can read it directly with minimal tokens
  const specMd = [
    `# ${name} — FPGA 工程规格书 (Project Specification)`,
    ``,
    `## 1. 基础硬件配置`,
    `- **工程名称**: \`${name}\``,
    `- **目标器件 (Part)**: \`${part}\``,
    `- **参考资料库**: \`${payload.refDir || '未配置'}\``,
    `- **关联参考示例**: \`${payload.refDemo || '自动提取'}\``,
    ``,
    `## 2. 前置锁定上下文`,
    `\`\`\`text`,
    payload.lockedPrefix || '(无前置上下文)',
    `\`\`\``,
    ``,
    `## 3. 用户功能需求描述`,
    payload.userPrompt || '(未填写补充描述)',
    ``,
    `## 4. 交互式需求澄清确认结果`,
    ...Object.entries(answers).map(([k, v]) => `- **${k}**: ${v}`),
    ``,
  ].join('\n');

  const specPath = join(baseRes.projDir, 'PROJECT_SPEC.md');
  writeFileSync(specPath, specMd, 'utf-8');

  return {
    ...baseRes,
    specPath,
    agentPrompt: `请读取我刚通过向导创建的 FPGA 工程规格书 ${specPath}，检查并完善 ${baseRes.rtlPath}、${baseRes.xdcPath} 和 ${baseRes.tbPath}。`,
  };
}

function getTemplateSources(name, template, useDiffClk = false, commonPins = []) {
  const clkPorts = useDiffClk
    ? `    input  wire       sys_clk_p,\n    input  wire       sys_clk_n,`
    : `    input  wire       sys_clk,`;
  const clkWire = useDiffClk
    ? `wire sys_clk;\nIBUFDS diff_clock (.I(sys_clk_p), .IB(sys_clk_n), .O(sys_clk));\n`
    : ``;

  const rtl = `module ${name} #(
    parameter CNT_MAX = 26'd50_000_000
)(
${clkPorts}
    input  wire       sys_rst_n,
    output reg  [1:0] led
);

${clkWire}
reg [25:0] cnt;

always @(posedge sys_clk or negedge sys_rst_n) begin
    if (!sys_rst_n)
        cnt <= 26'd0;
    else if (cnt < CNT_MAX - 1'b1)
        cnt <= cnt + 1'b1;
    else
        cnt <= 26'd0;
end

always @(posedge sys_clk or negedge sys_rst_n) begin
    if (!sys_rst_n)
        led <= 2'b01;
    else if (cnt == CNT_MAX - 1'b1)
        led <= ~led;
    else
        led <= led;
end

endmodule
`;

  const tb = `\`timescale 1ns/1ps
module tb_${name}();
reg sys_clk = 0;
reg sys_rst_n = 0;
wire [1:0] led;

always #5 sys_clk = ~sys_clk;

initial begin
    #20 sys_rst_n = 1;
    #500 $finish;
end

${name} #(.CNT_MAX(10)) u_dut (
    ${useDiffClk ? '.sys_clk_p(sys_clk), .sys_clk_n(~sys_clk),' : '.sys_clk(sys_clk),'}
    .sys_rst_n(sys_rst_n),
    .led(led)
);
endmodule
`;

  const xdcLines = [`# ${name} XDC Pin Constraints (Auto-generated by FPGA Vivado Studio)`];
  if (Array.isArray(commonPins) && commonPins.length > 0) {
    for (const p of commonPins) {
      if (/clk|rst|led|uart/i.test(p.port)) {
        xdcLines.push(`set_property PACKAGE_PIN ${p.pin} [get_ports {${p.port}}]`);
        if (p.iostandard) xdcLines.push(`set_property IOSTANDARD ${p.iostandard} [get_ports {${p.port}}]`);
      }
    }
  } else {
    xdcLines.push(`# set_property PACKAGE_PIN AE5 [get_ports sys_clk_p]`);
    xdcLines.push(`# set_property IOSTANDARD DIFF_SSTL12 [get_ports sys_clk_p]`);
  }

  return { rtl, tb, xdc: xdcLines.join('\n') + '\n' };
}

export function createFpgaProject({ name, parentDir, part = 'xczu4ev-sfvc784-2-i', template = 'led_blink', useDiffClk = false, commonPins = [] }) {
  const cleanName = String(name || '').trim().replace(/[^a-zA-Z0-9_]/g, '_');
  if (!cleanName) throw new Error('工程名称不能为空');
  if (!parentDir || !existsSync(parentDir)) throw new Error('存放父目录不存在');

  const projDir = join(parentDir, cleanName);
  const rtlDir = join(projDir, 'rtl');
  const simDir = join(projDir, 'sim');
  const constrsDir = join(projDir, 'constrs');
  const prjDir = join(projDir, 'prj');

  mkdirSync(rtlDir, { recursive: true });
  mkdirSync(simDir, { recursive: true });
  mkdirSync(constrsDir, { recursive: true });
  mkdirSync(prjDir, { recursive: true });

  const { rtl, tb, xdc } = getTemplateSources(cleanName, template, useDiffClk, commonPins);
  const rtlPath = join(rtlDir, `${cleanName}.v`);
  const tbPath = join(simDir, `tb_${cleanName}.v`);
  const xdcPath = join(constrsDir, `${cleanName}.xdc`);

  writeFileSync(rtlPath, rtl, 'utf-8');
  writeFileSync(tbPath, tb, 'utf-8');
  writeFileSync(xdcPath, xdc, 'utf-8');

  const toTcl = (p) => p.replace(/\\/g, '/');
  const tclPath = join(prjDir, `create_${cleanName}.tcl`);
  const tcl = [
    `create_project -force ${cleanName} {${toTcl(prjDir)}} -part ${part}`,
    `add_files -fileset sources_1 {${toTcl(rtlPath)}}`,
    `add_files -fileset constrs_1 {${toTcl(xdcPath)}}`,
    `add_files -fileset sim_1 {${toTcl(tbPath)}}`,
    `set_property top ${cleanName} [current_fileset]`,
    `update_compile_order -fileset sources_1`,
  ].join('\n');
  writeFileSync(tclPath, tcl, 'utf-8');

  return {
    ok: true,
    name: cleanName,
    projDir,
    rtlPath,
    tbPath,
    xdcPath,
    tclPath,
    part,
  };
}

export function readSourceFile(filePath) {
  const abs = resolve(filePath);
  if (!existsSync(abs)) throw new Error('File not found');
  return { path: abs, content: readFileSync(abs, 'utf-8') };
}

export function saveSourceFile(filePath, content) {
  const abs = resolve(filePath);
  writeFileSync(abs, content, 'utf-8');
  return { ok: true, path: abs };
}
