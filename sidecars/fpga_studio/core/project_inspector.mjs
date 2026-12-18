import { readdirSync, readFileSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';

/**
 * Decodes FPGA / Zynq / SoC chip part numbers into structured hardware specifications,
 * and scans Vivado (.xci / .bd / RTL primitives) & Quartus (.qip / RTL megafunctions)
 * to separate Hard IP Cores (硬核) and Soft IP Cores (软核).
 */

const CHIP_DATABASE = [
  {
    match: /^xczu4ev/i,
    vendor: 'AMD / Xilinx',
    family: 'Zynq UltraScale+ MPSoC (EV 视频编解码版)',
    logicResources: '192K Logic Cells / 87,840 LUTs',
    registers: '175,680 Flip-Flops',
    memory: '4.5 Mb Block RAM (128块) + 13.5 Mb UltraRAM (48块)',
    dsp: '728 个 DSP48E2',
    hardProcessor: '4× ARM Cortex-A53 + 2× Cortex-R5F + Mali-400 GPU + H.264/H.265 VCU 硬核',
    transceivers: '高速 GTH 收发器 (最高 16.3 Gbps)',
  },
  {
    match: /^xczu2cg/i,
    vendor: 'AMD / Xilinx',
    family: 'Zynq UltraScale+ MPSoC (CG 双核版)',
    logicResources: '103K Logic Cells / 47,232 LUTs',
    registers: '94,464 Flip-Flops',
    memory: '5.3 Mb Block RAM (150块)',
    dsp: '240 个 DSP48E2',
    hardProcessor: '2× ARM Cortex-A53 + 2× Cortex-R5F 硬核',
    transceivers: 'PS-GTR 6 Gbps',
  },
  {
    match: /^xczu3eg/i,
    vendor: 'AMD / Xilinx',
    family: 'Zynq UltraScale+ MPSoC (EG 四核版)',
    logicResources: '154K Logic Cells / 70,560 LUTs',
    registers: '141,120 Flip-Flops',
    memory: '7.6 Mb Block RAM (216块)',
    dsp: '360 个 DSP48E2',
    hardProcessor: '4× ARM Cortex-A53 + 2× Cortex-R5F + Mali-400 GPU 硬核',
    transceivers: 'PS-GTR 6 Gbps',
  },
  {
    match: /^xc7z020/i,
    vendor: 'AMD / Xilinx',
    family: 'Zynq-7000 All Programmable SoC',
    logicResources: '85K Logic Cells / 53,200 LUTs',
    registers: '106,400 Flip-Flops',
    memory: '4.9 Mb Block RAM (140块)',
    dsp: '220 个 DSP48E1',
    hardProcessor: '2× ARM Cortex-A9 (PS7 硬核处理器)',
    transceivers: '无高速 GT 收发器 (常规 HR/HP I/O)',
  },
  {
    match: /^xc7z010/i,
    vendor: 'AMD / Xilinx',
    family: 'Zynq-7000 All Programmable SoC',
    logicResources: '28K Logic Cells / 17,600 LUTs',
    registers: '35,200 Flip-Flops',
    memory: '2.1 Mb Block RAM (60块)',
    dsp: '80 个 DSP48E1',
    hardProcessor: '2× ARM Cortex-A9 (PS7 硬核处理器)',
    transceivers: '无高速 GT 收发器',
  },
  {
    match: /^xc7a35t/i,
    vendor: 'AMD / Xilinx',
    family: 'Artix-7 (7系列低功耗 FPGA)',
    logicResources: '33,280 Logic Cells / 20,800 LUTs',
    registers: '41,600 Flip-Flops',
    memory: '1.8 Mb Block RAM (50块)',
    dsp: '90 个 DSP48E1',
    hardProcessor: '纯 FPGA (无片上硬核 CPU，可例化 MicroBlaze 软核)',
    transceivers: 'GTP 高速收发器 (最高 6.6 Gbps)',
  },
  {
    match: /^xc7a100t/i,
    vendor: 'AMD / Xilinx',
    family: 'Artix-7 (7系列中容量 FPGA)',
    logicResources: '101,440 Logic Cells / 63,400 LUTs',
    registers: '126,800 Flip-Flops',
    memory: '4.86 Mb Block RAM (135块)',
    dsp: '240 个 DSP48E1',
    hardProcessor: '纯 FPGA (无片上硬核 CPU)',
    transceivers: 'GTP 高速收发器 (最高 6.6 Gbps)',
  },
  {
    match: /^xc7k325t/i,
    vendor: 'AMD / Xilinx',
    family: 'Kintex-7 (7系列高性能 FPGA)',
    logicResources: '326,080 Logic Cells / 203,800 LUTs',
    registers: '407,600 Flip-Flops',
    memory: '16.0 Mb Block RAM (445块)',
    dsp: '840 个 DSP48E1',
    hardProcessor: '纯 FPGA (无片上硬核 CPU)',
    transceivers: '16× GTX 高速收发器 (最高 12.5 Gbps)',
  },
  {
    match: /^ep4ce22/i,
    vendor: 'Intel / Altera',
    family: 'Cyclone IV E (经典低成本 FPGA)',
    logicResources: '22,320 逻辑单元 (LEs)',
    registers: '22,320 Registers',
    memory: '594 Kbits 嵌入式存储 (66× M9K 块)',
    dsp: '66 个 18×18 嵌入式硬件乘法器',
    hardProcessor: '纯 FPGA (无片上硬核 CPU，可例化 Nios II 软核)',
    transceivers: '4× 硬核 PLL 锁相环 (无高速 SerDes)',
  },
  {
    match: /^ep4ce10/i,
    vendor: 'Intel / Altera',
    family: 'Cyclone IV E (入门低成本 FPGA)',
    logicResources: '10,320 逻辑单元 (LEs)',
    registers: '10,320 Registers',
    memory: '414 Kbits 嵌入式存储 (46× M9K 块)',
    dsp: '23 个 18×18 嵌入式硬件乘法器',
    hardProcessor: '纯 FPGA (无片上硬核 CPU)',
    transceivers: '2× 硬核 PLL 锁相环',
  },
  {
    match: /^5cse/i,
    vendor: 'Intel / Altera',
    family: 'Cyclone V SE SoC FPGA',
    logicResources: '40K ~ 110K 逻辑单元 (LEs / ALMs)',
    registers: '约 80K+ Registers',
    memory: '约 4.4 ~ 5.5 Mb M10K 嵌入式存储',
    dsp: '87 ~ 112 个可变精度 DSP 块',
    hardProcessor: '2× ARM Cortex-A9 (HPS 硬核处理器系统)',
    transceivers: '无高速收发器 (带硬核 DDR3 控制器)',
  },
];

export function decodeChipInfo(partStr = '') {
  const raw = String(partStr || '').trim();
  if (!raw || raw.startsWith('通用') || raw === '?') {
    return {
      part: '未指定芯片型号 (纯 RTL 源码工程)',
      vendor: '通用 (Verilog / VHDL)',
      family: '尚未绑定具体 .xpr / .qpf 目标器件',
      package: '未指定',
      speedGrade: '-',
      tempGrade: '-',
      logicResources: '需在 Vivado / Quartus 工程中指定芯片后查看',
      registers: '-',
      memory: '-',
      dsp: '-',
      hardProcessor: '未绑定器件',
      transceivers: '-',
    };
  }

  const matched = CHIP_DATABASE.find((c) => c.match.test(raw));
  let pkg = '标准 BGA 封装';
  let speed = '-';
  let temp = '商业/工业级';

  if (/^xc/i.test(raw)) {
    // e.g. xczu4ev-sfvc784-2-i or xc7z020clg400-2
    const xm = /^xc[a-z0-9]+?-?([a-z]{2,4}\d{3,4})(?:-(\d[a-z]?))?(?:-([a-z]))?/i.exec(raw);
    if (xm) {
      pkg = xm[1].toUpperCase();
      speed = xm[2] ? `-${xm[2]}` : '-';
      const tCode = (xm[3] || '').toUpperCase();
      temp = tCode === 'I' ? '工业级 (-40°C ~ 100°C)' : tCode === 'E' ? '扩展级 (0°C ~ 100°C)' : tCode === 'C' ? '商业级 (0°C ~ 85°C)' : '工业/商业级';
    }
  } else if (/^ep4c/i.test(raw)) {
    // e.g. EP4CE22F17C6
    const qm = /([a-z]\d{1,2})([ci])(\d)$/i.exec(raw);
    if (qm) {
      pkg = `FBGA (${qm[1].toUpperCase()})`;
      temp = qm[2].toUpperCase() === 'I' ? '工业级 (-40°C ~ 100°C)' : '商业级 (0°C ~ 85°C)';
      speed = `速度等级 ${qm[3]}`;
    }
  }

  if (matched) {
    return {
      part: raw,
      vendor: matched.vendor,
      family: matched.family,
      package: pkg,
      speedGrade: speed,
      tempGrade: temp,
      logicResources: matched.logicResources,
      registers: matched.registers,
      memory: matched.memory,
      dsp: matched.dsp,
      hardProcessor: matched.hardProcessor,
      transceivers: matched.transceivers,
    };
  }

  const isIntel = /^(ep|5c|10m|10cx|10ax)/i.test(raw);
  return {
    part: raw,
    vendor: isIntel ? 'Intel / Altera' : /^xc/i.test(raw) ? 'AMD / Xilinx' : 'FPGA / SoC',
    family: isIntel ? 'Intel/Altera FPGA 系列' : /^xczu/i.test(raw) ? 'Zynq UltraScale+ MPSoC' : /^xc7z/i.test(raw) ? 'Zynq-7000 SoC' : 'Xilinx 7/UltraScale 系列',
    package: pkg,
    speedGrade: speed,
    tempGrade: temp,
    logicResources: '可在 Vivado/Quartus 综合后查看精确资源容量',
    registers: '-',
    memory: '-',
    dsp: '-',
    hardProcessor: /^xc(zu|7z)|^5cs/i.test(raw) ? '含片上 ARM 硬核处理器 (PS / HPS)' : '纯 FPGA 逻辑器件',
    transceivers: '-',
  };
}

// ---------------------------------------------------------------------------
// Hard IP vs Soft IP Knowledge Catalog & Scanner
// ---------------------------------------------------------------------------

const HARD_IP_PATTERNS = [
  { re: /zynq_ultra_ps_e|^ps8$/i, kind: 'PS 硬核处理器系统', desc: 'Zynq UltraScale+ ARM Cortex-A53/R5F 硬核处理器与片上外设子系统' },
  { re: /processing_system7|^ps7$/i, kind: 'PS 硬核处理器系统', desc: 'Zynq-7000 双核 ARM Cortex-A9 硬核处理器与 DDR/外设控制器' },
  { re: /cyclonev_hps|arria10_hps|\bhps\b/i, kind: 'HPS 硬核处理器', desc: 'Intel SoC ARM Cortex-A9 硬核处理器系统' },
  { re: /\bvcu\b|video_codec/i, kind: 'VCU 视频硬编解码核', desc: 'Zynq EV 系列片上物理固化 H.264 / H.265 4K 硬编解码器' },
  { re: /clk_wiz|mmcme\d|plle\d|altpll|altera_pll/i, kind: '时钟管理硬核 (MMCM/PLL)', desc: '片上物理锁相环/混合模式时钟管理器，用于倍频、分频与相移' },
  { re: /^(i|o|io)bufds|^(i|o)bufg|bufgce|bufgctrl|bufmr|bufr|iddr|oddr|idelaye\d|iserdese\d|oserdese\d/i, kind: '专用 I/O 与时钟缓冲硬核原语', desc: '芯片底层差分信号缓冲 (IBUFDS/OBUFDS)、全局时钟网络 (BUFG) 或双沿寄存器原语' },
  { re: /blk_mem_gen|ramb36|ramb18|uram288|altsyncram|altdpram/i, kind: '片上块存储硬核 (BRAM/URAM)', desc: '物理固化的片上双口/单口 Block RAM / UltraRAM 存储硬核' },
  { re: /mig_7series|ddr4|ddr3|lpddr|emif/i, kind: 'DDR 内存控制器硬核', desc: '高速外部 DDR3 / DDR4 内存物理层与硬核控制器' },
  { re: /gtwizard|gthe\d|gtxe\d|gtpe\d|gtye\d|xcvr/i, kind: '高速串行收发器硬核 (SerDes/GT)', desc: '芯片物理高速串行收发通道 (PCIe / 光纤 / HDMI / SDI)' },
  { re: /xdma|pcie\d?_7x|pcie4_uscale|qdma/i, kind: 'PCIe 硬核控制器', desc: '片上物理固化的 PCI Express 硬核与 DMA 引擎' },
  { re: /dsp48e\d|lpm_mult|altmult/i, kind: 'DSP 硬件乘加硬核', desc: '片上物理固化的高速硬件乘加器单元 (DSP Slice)' },
  { re: /xadc_wiz|system_management_wiz|sysmone/i, kind: '片上 ADC / 系统监控硬核', desc: '芯片内置温度、电压监控与模拟采样硬核 (XADC / SYSMON)' },
];

const SOFT_IP_PATTERNS = [
  { re: /axi_interconnect|smartconnect|axi_crossbar/i, kind: 'AXI 总线互联软核', desc: '由逻辑资源构建的多主多从 AXI4 / AXI-Lite 交叉互联总线' },
  { re: /axi_dma|axi_vdma|axi_cdma|axi_datamover/i, kind: 'DMA 数据搬运软核', desc: '在 PL 端逻辑与 DDR 内存间高速搬运流式/视频数据的软核引擎' },
  { re: /axi_bram_ctrl/i, kind: 'AXI BRAM 桥接软核', desc: '将 AXI 总线协议转换为片上 BRAM 读写时序的接口软核' },
  { re: /proc_sys_reset/i, kind: '系统复位管理软核', desc: '生成同步化的总线与外设复位脉冲序列' },
  { re: /axi_uart|uartlite|uart16550/i, kind: '串口通信软核 (UART)', desc: '通过 LUT 逻辑实现的 AXI 接口异步串口收发器' },
  { re: /axi_gpio|axi_iic|axi_quad_spi|axi_spi|axi_timer|axi_intc/i, kind: '通用外设接口软核', desc: '由 PL 端可编程逻辑实现的 GPIO / I2C / SPI / 定时器 / 中断控制器' },
  { re: /fifo_generator|axis_data_fifo|dcfifo|scfifo/i, kind: 'FIFO 缓冲队列软核', desc: '跨时钟域或同步数据流缓冲队列（逻辑控制 + 存储）' },
  { re: /microblaze|nios2|picorv|riscv/i, kind: '软核处理器 (Soft CPU)', desc: '完全由 FPGA 可编程逻辑综合实现的嵌入式软核微处理器' },
  { re: /v_tc|v_vid_in_axi4s|v_axi4s_vid_out|v_demosaic|v_tpg|v_mix|v_proc/i, kind: '视频图像流处理软核', desc: '用于视频时序生成、AXI-Stream 视频转换与图像算法处理的软核' },
  { re: /cordic|fir_compiler|xfft|dds_compiler|floating_point|div_gen|mult_gen|c_counter|c_addsub/i, kind: 'DSP / 数学算法软核', desc: '基于可编程逻辑实现的三角函数、FFT、FIR 滤波、浮点/除法运算软核' },
  { re: /ila|vio|jtag_axi/i, kind: '在线逻辑分析仪调试软核 (ILA/VIO)', desc: '嵌入 FPGA 逻辑内的片上抓波与虚拟按键调试软核' },
];

function classifyIpCore(ipType, instName, source, file) {
  const key = `${ipType} ${instName}`;
  for (const h of HARD_IP_PATTERNS) {
    if (h.re.test(ipType) || h.re.test(instName)) {
      return {
        name: instName || ipType,
        ipType,
        category: 'hard',
        kindLabel: h.kind,
        desc: h.desc,
        source,
        file,
      };
    }
  }
  for (const s of SOFT_IP_PATTERNS) {
    if (s.re.test(ipType) || s.re.test(instName)) {
      return {
        name: instName || ipType,
        ipType,
        category: 'soft',
        kindLabel: s.kind,
        desc: s.desc,
        source,
        file,
      };
    }
  }
  // Default unknown `.xci` / `.bd` / `.qip` IP to Soft IP
  return {
    name: instName || ipType,
    ipType,
    category: 'soft',
    kindLabel: '可编程逻辑软核 IP',
    desc: `通过 FPGA 可编程逻辑实现的 IP 核 (${ipType || instName})`,
    source,
    file,
  };
}

export function extractIpCores(projectDir, analysis) {
  const hardMap = new Map();
  const softMap = new Map();

  const addEntry = (entry) => {
    const targetMap = entry.category === 'hard' ? hardMap : softMap;
    const key = `${entry.category}:${entry.ipType.toLowerCase()}:${entry.name.toLowerCase()}`;
    if (targetMap.has(key)) {
      targetMap.get(key).count += 1;
    } else {
      targetMap.set(key, { ...entry, count: 1 });
    }
  };

  // 1. Scan directory for Vivado .xci, .bd and Quartus .qip IP descriptor files
  const SKIP = new Set(['.Xil', '.cache', '.hw', '.sim', 'node_modules', '.git', 'db', 'incremental_db', 'output_files']);
  function walkIpFiles(dir, depth = 0) {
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
        if (SKIP.has(ent.name) || ent.name.startsWith('adapted_') || ent.name.endsWith('.runs') || ent.name.endsWith('.sim')) continue;
        walkIpFiles(full, depth + 1);
      } else if (ent.isFile()) {
        const ext = extname(ent.name).toLowerCase();
        const rel = relative(projectDir, full);
        if (ext === '.xci') {
          try {
            const xml = readFileSync(full, 'utf-8');
            const vlnv = /spirit:name>([^<]+)<\/spirit:name/i.exec(xml) || /"vlnv"\s*:\s*"[^:]+:[^:]+:([^:"]+):/i.exec(xml);
            const ipType = vlnv ? vlnv[1].trim() : basename(ent.name, '.xci');
            const instName = basename(ent.name, '.xci');
            addEntry(classifyIpCore(ipType, instName, 'Vivado IP (.xci)', rel));
          } catch {
            const instName = basename(ent.name, '.xci');
            addEntry(classifyIpCore(instName, instName, 'Vivado IP (.xci)', rel));
          }
        } else if (ext === '.bd') {
          try {
            const raw = readFileSync(full, 'utf-8');
            // Vivado 2018.3+ .bd files are JSON with design.components
            if (raw.trim().startsWith('{')) {
              const bd = JSON.parse(raw);
              const comps = bd?.design?.components || {};
              for (const [compName, compObj] of Object.entries(comps)) {
                const vlnvStr = String(compObj?.vlnv || '');
                const parts = vlnvStr.split(':');
                const ipType = parts[2] || compName;
                addEntry(classifyIpCore(ipType, compName, 'Block Design (.bd)', rel));
              }
            } else {
              // Older XML .bd fallback
              for (const m of raw.matchAll(/vlnv="[^:]+:[^:]+:([^:"]+):[^"]*"[^>]*name="([^"]+)"/gi)) {
                addEntry(classifyIpCore(m[1], m[2], 'Block Design (.bd)', rel));
              }
            }
          } catch {}
        } else if (ext === '.qip') {
          try {
            const qip = readFileSync(full, 'utf-8');
            const ipMatch = /IP_TOOL_NAME\s+"([^"]+)"/i.exec(qip);
            const ipType = ipMatch ? ipMatch[1].trim() : basename(ent.name, '.qip');
            addEntry(classifyIpCore(ipType, basename(ent.name, '.qip'), 'Quartus IP (.qip)', rel));
          } catch {}
        }
      }
    }
  }
  walkIpFiles(projectDir);

  // 2. Scan RTL instantiations (Silicon Hard Primitives like IBUFDS/BUFG/MMCM/DSP48/BRAM + Custom Soft RTL Submodules)
  const knownModules = new Set(Object.keys(analysis?.modules || {}).map((m) => m.toLowerCase()));
  for (const mod of Object.values(analysis?.modules || {})) {
    for (const inst of mod.instances || []) {
      const mType = inst.module || '';
      const isHard = HARD_IP_PATTERNS.some((h) => h.re.test(mType) || h.re.test(inst.instance || ''));
      const isKnownSoftIp = SOFT_IP_PATTERNS.some((s) => s.re.test(mType) || s.re.test(inst.instance || ''));
      if (isHard) {
        addEntry(classifyIpCore(mType, inst.instance || mType, `RTL 硬核原语 (${mod.file})`, mod.file));
      } else if (isKnownSoftIp) {
        addEntry(classifyIpCore(mType, inst.instance || mType, `RTL 软核例化 (${mod.file})`, mod.file));
      } else if (!knownModules.has(mType.toLowerCase())) {
        // Unresolved external module (likely a blackbox IP core)
        addEntry(classifyIpCore(mType, inst.instance || mType, `外部 IP / 黑盒例化 (${mod.file})`, mod.file));
      } else {
        // Custom user RTL functional sub-module (soft logic block)
        const subMod = Object.values(analysis.modules).find((x) => x.name.toLowerCase() === mType.toLowerCase());
        addEntry({
          name: `${inst.instance} : ${mType}`,
          ipType: mType,
          category: 'soft',
          kindLabel: subMod?.hasFsm ? '自研 RTL 软核 (含状态机 FSM)' : '自研 RTL 功能软核模块',
          desc: `在 ${mod.name} 中例化的工程内部可综合逻辑模块（${subMod?.ports?.length || 0} 个端口）`,
          source: `自定义 RTL (${subMod?.file || mod.file})`,
          file: subMod?.file || mod.file,
        });
      }
    }
  }

  const hardIps = [...hardMap.values()];
  const softIps = [...softMap.values()];
  return {
    hardIps,
    softIps,
    hardCount: hardIps.length,
    softCount: softIps.length,
  };
}

export function buildProjectOverview(analysis, xprMeta = null) {
  const validXpr = (xprMeta && (xprMeta.part || xprMeta.createdVersion)) ? xprMeta : null;
  const metaObj = validXpr || analysis?.qsfMeta || null;
  const partStr = metaObj?.part || '';
  const chipInfo = decodeChipInfo(partStr);
  const ipSummary = extractIpCores(analysis.projectDir, analysis);

  const rtlFiles = analysis?.files?.rtlFiles || [];
  const vhdlCount = rtlFiles.filter((f) => f.lang === 'vhdl').length;
  const verilogCount = rtlFiles.length - vhdlCount;
  const modList = Object.values(analysis?.modules || {});
  const fsmCount = modList.filter((m) => m.hasFsm).length;

  const projectType = validXpr
    ? `Vivado 工程 (原版本 ${validXpr.createdVersion || '未知'})`
    : analysis?.qsfMeta
      ? `Intel/Altera Quartus 工程 (${analysis.qsfMeta.createdVersion || 'Quartus'})`
      : '纯 RTL 源码工程';

  return {
    projectInfo: {
      projectName: analysis.projectName,
      projectDir: analysis.projectDir,
      projectType,
      xprPath: analysis.xprPath || null,
      topModule: metaObj?.topModule || analysis.topModules?.[0] || '-',
      moduleCount: modList.length,
      fsmCount,
      verilogCount,
      vhdlCount,
      constraintCount: (analysis?.constraints || []).length,
      simFileCount: (analysis?.files?.simFiles || []).length,
    },
    chipInfo,
    ipSummary,
  };
}
