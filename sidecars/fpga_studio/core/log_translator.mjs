/**
 * Comprehensive Vivado / Quartus / EDA Log Bilingual Chinese Translator.
 * Translates every log line returned by Vivado (startup banners, Tcl commands,
 * INFO/WARNING/CRITICAL WARNING/ERROR messages, synthesis/implementation steps,
 * elapsed time & memory stats, timing summary tables, resource utilization tables,
 * JTAG programming, XSim simulation, and arbitrary EDA English sentences).
 */

const SUBSYSTEM_MAP = {
  'Common 17': '系统通用',
  'Project 1': '工程管理',
  'ProjectBase 1': '工程基础',
  'ProjectBase 2': '工程路径校验',
  'IP_Flow 19': 'IP核管理',
  'Device 21': '器件模型',
  'Netlist 29': '网表分析',
  'Synth 8': '逻辑综合',
  'Opt 31': '逻辑优化',
  'Pwropt 34': '功耗优化',
  'Place 30': '布局引擎',
  'Physopt 32': '物理时序优化',
  'Route 35': '布线引擎',
  'Timing 38': '静态时序分析',
  'DRC 23': '设计规则检查',
  'Vivado 12': 'Vivado核心',
  'Vivado_Tcl 4': 'Tcl脚本引擎',
  'Coretcl 2': 'Tcl内核',
  'Labtools 27': 'JTAG硬件服务',
  'Labtoolstcl 44': 'JTAG硬件控制',
  'XSIM 43': 'XSim仿真内核',
  'USF-XSim': 'XSim仿真流程',
  'Constraints 18': 'XDC物理/时序约束',
  'Board 49': '板卡定义',
  'Memory 17': '内存管理',
  'Bitstream 40': '比特流生成',
};

const UTIL_SITE_NAMES = {
  'slice luts': '查找表逻辑 (Slice LUTs)',
  'slice luts*': '查找表逻辑 (Slice LUTs)',
  'clb luts': '可配置查找表 (CLB LUTs)',
  'clb luts*': '可配置查找表 (CLB LUTs)',
  'lut as logic': '用作组合逻辑的 LUT',
  'lut as memory': '用作分布式 RAM/移位寄存器的 LUT',
  'lut as distributed ram': '用作分布式 RAM 的 LUT',
  'lut as shift register': '用作移位寄存器的 LUT',
  'slice registers': '触发器/寄存器 (Slice Registers)',
  'clb registers': '可配置寄存器 (CLB Registers)',
  'register as flip flop': '用作 D 触发器 (Flip-Flop)',
  'register as latch': '用作锁存器 (Latch - 需留意)',
  'f7 muxes': 'F7 多路选择器',
  'f8 muxes': 'F8 多路选择器',
  'slice': '逻辑切片 (Slice 总数)',
  'clb': '可配置逻辑块 (CLB 总数)',
  'lut flip flop pairs': 'LUT-触发器配对单元',
  'block ram tile': '片上块存储 (Block RAM Tile)',
  'ramb36/fifo*': '36Kb 块存储 (RAMB36/FIFO)',
  'ramb36e2 only': '36Kb 块存储 (RAMB36E2)',
  'ramb18': '18Kb 块存储 (RAMB18)',
  'ramb18e2 only': '18Kb 块存储 (RAMB18E2)',
  'uram': '超大容量块存储 (UltraRAM)',
  'dsps': '硬件乘加器 (DSP Slices)',
  'dsp48e1 only': 'DSP48E1 运算单元',
  'dsp48e2 only': 'DSP48E2 运算单元',
  'bonded iob': '已绑定物理引脚 (Bonded IOB)',
  'bonded iobs': '已绑定物理引脚 (Bonded IOBs)',
  'bufgctrl': '全局时钟缓冲器 (BUFGCTRL)',
  'bufgce': '带使能全局时钟缓冲器 (BUFGCE)',
  'mmcm': '混合模式时钟管理器 (MMCM)',
  'mmcme2_adv': '高级时钟管理单元 (MMCME2_ADV)',
  'mmcme4_adv': '高级时钟管理单元 (MMCME4_ADV)',
  'pll': '锁相环时钟单元 (PLL)',
  'plle2_adv': '锁相环时钟单元 (PLLE2_ADV)',
};

const COMMAND_NAME_ZH = {
  create_project: '创建工程 (create_project)',
  open_project: '打开工程 (open_project)',
  close_project: '关闭工程 (close_project)',
  synth_design: '逻辑综合 (synth_design)',
  opt_design: '逻辑优化 (opt_design)',
  power_opt_design: '功耗优化 (power_opt_design)',
  place_design: '布局规划 (place_design)',
  phys_opt_design: '物理时序优化 (phys_opt_design)',
  route_design: '全局与详细布线 (route_design)',
  write_bitstream: '生成比特流 (write_bitstream)',
  report_timing_summary: '静态时序分析报告 (report_timing_summary)',
  report_utilization: '硬件资源占用报告 (report_utilization)',
  report_drc: '设计规则检查报告 (report_drc)',
  report_power: '功耗评估报告 (report_power)',
  wait_on_run: '等待后台任务完成 (wait_on_run)',
  launch_runs: '启动编译任务 (launch_runs)',
  open_run: '加载运行网表 (open_run)',
  launch_simulation: '启动仿真 (launch_simulation)',
  open_hw_manager: '打开硬件管理器 (open_hw_manager)',
  connect_hw_server: '连接 JTAG 下载服务 (connect_hw_server)',
  open_hw_target: '打开 JTAG 硬件目标 (open_hw_target)',
  program_hw_devices: '烧录 FPGA 器件 (program_hw_devices)',
};

const RUN_STATUS_ZH = {
  'not started': '尚未启动',
  'queued...': '排队等待中...',
  'running...': '正在后台编译运行中...',
  'running synth_design...': '正在执行逻辑综合 (synth_design)...',
  'running opt_design...': '正在执行逻辑优化 (opt_design)...',
  'running place_design...': '正在执行布局 (place_design)...',
  'running route_design...': '正在执行布线 (route_design)...',
  'running write_bitstream...': '正在生成 .bit 比特流文件...',
  'synth_design complete!': '✅ 逻辑综合已成功完成！',
  'synth_design error': '❌ 逻辑综合阶段发生错误！',
  'place_design complete!': '✅ 布局阶段已成功完成！',
  'route_design complete!': '✅ 布线阶段已成功完成！',
  'write_bitstream complete!': '✅ 布局布线与 .bit 比特流生成已全部完成！',
  'write_bitstream error': '❌ 生成比特流失败（请检查 DRC 引脚约束错误）！',
};

function translateSubsystemTag(tag) {
  const clean = String(tag || '').trim();
  if (!clean) return 'Vivado';
  for (const [prefix, zh] of Object.entries(SUBSYSTEM_MAP)) {
    if (clean.toLowerCase().startsWith(prefix.toLowerCase())) {
      return `${zh} ${clean}`;
    }
  }
  return clean;
}

/**
 * Phrase- and pattern-level English-to-Chinese translator for arbitrary Vivado/Quartus English body text.
 */
export function translateEdaEnglishBody(text) {
  let s = String(text || '').trim();
  if (!s) return '';

  // Specific English sentence patterns inside INFO / WARNING / ERROR / general stdout
  const sentenceRules = [
    [/^Refreshing IP repositories\.?$/i, () => '正在刷新并扫描 IP 核仓库列表'],
    [/^No user IP repositories specified\.?$/i, () => '未指定额外的自定义用户 IP 仓库（使用内置标准库）'],
    [/^Loaded Vivado IP repository\s+'([^']+)'\.?$/i, (m) => `已加载 Vivado 官方内置 IP 核仓库: '${m[1]}'`],
    [/^Loading part\s+([^\s]+)\.?$/i, (m) => `正在加载目标芯片硬件与时序模型: ${m[1]}`],
    [/^Preparing netlist for logic optimization\.?$/i, () => '正在准备网表结构以执行逻辑优化'],
    [/^The host OS only allows 260 characters in a normal path\..*Current project path is\s+'([^']+)'\.?$/i, (m) => `Windows 默认路径长度上限为 260 字符，当前工程路径超过 80 字符（当前路径: '${m[1]}'；插件已通过短路径联接自动兼容，可安全忽略）`],
    [/^The host OS only allows 260 characters in a normal path\./i, () => 'Windows 路径长度超过 80 字符提示（插件已自动做短路径映射兼容，可安全忽略）'],
    [/^Project file moved from\s+'([^']+)'\s+since last save\.?$/i, (m) => `工程文件位置自上次保存后已从 '${m[1]}' 移动，已自动更新内部相对路径`],
    [/^synthesizing module\s+'([^']+)'(?:\s+\[([^\]]+)\])?/i, (m) => `正在综合模块 '${m[1]}'${m[2] ? ` (源码位置: ${m[2]})` : ''}`],
    [/^done synthesizing module\s+'([^']+)'(?:\s+\([^)]+\))?(?:\s+\[([^\]]+)\])?/i, (m) => `模块 '${m[1]}' 综合完成${m[2] ? ` (${m[2]})` : ''}`],
    [/^default block is never used(?:\s+\[([^\]]+)\])?/i, (m) => `case 语句已覆盖全部分支，default 默认分支无需使用${m[1] ? ` (${m[1]})` : ''}`],
    [/^merging instance\s+'([^']+)'(?:\s+\(([^)]+)\))?\s+to\s+'([^']+)'/i, (m) => `寄存器等效合并优化：将实例 '${m[1]}'${m[2] ? ` (${m[2]})` : ''} 合并至 '${m[3]}'`],
    [/^propagating constant\s+([01xXzZ])\s+across sequential element\s+\(([^)]+)\)/i, (m) => `常量传播优化：向时序寄存器 ${m[2]} 传播恒定常量值 ${m[1]}`],
    [/^design\s+([^\s]+)\s+has unconnected port\s+([^\s]+)/i, (m) => `模块 '${m[1]}' 的端口 '${m[2]}' 未连接任何逻辑，综合器已自动优化`],
    [/^design\s+([^\s]+)\s+has port\s+([^\s]+)\s+driven by constant\s+([^\s]+)/i, (m) => `模块 '${m[1]}' 的端口 '${m[2]}' 被恒定常量值 ${m[3]} 驱动`],
    [/^Unused sequential element\s+([^\s]+)\s+was removed\.?(?:\s+\[([^\]]+)\])?/i, (m) => `已自动移除未使用的内部时序寄存器 '${m[1]}'${m[2] ? ` (${m[2]})` : ''}`],
    [/^inferring latch for variable\s+'([^']+)'(?:\s+\[([^\]]+)\])?/i, (m) => `组合逻辑 if/case 分支不完整，导致变量 '${m[1]}' 推断出了锁存器 (Latch)${m[2] ? ` (${m[2]})` : ''}，建议补全所有分支赋值`],
    [/^module\s+'([^']+)'\s+not found(?:\s+\[([^\]]+)\])?/i, (m) => `找不到模块或 IP 核 '${m[1]}' 的定义${m[2] ? ` (${m[2]})` : ''}，请检查模块名拼写或是否漏加源码文件`],
    [/^named port connection\s+'([^']+)'\s+does not exist for instance\s+'([^']+)'\s+of module\s+'([^']+)'/i, (m) => `在例化模块 '${m[3]}' 的实例 '${m[2]}' 时，连接了不存在的端口 '${m[1]}'`],
    [/^port\s+'([^']+)'\s+of module\s+'([^']+)'\s+is unconnected/i, (m) => `模块 '${m[2]}' 的端口 '${m[1]}' 悬空未连接`],
    [/^syntax error near\s+'([^']+)'(?:\s+\[([^\]]+)\])?/i, (m) => `在 '${m[1]}' 附近存在 HDL 语法错误${m[2] ? ` (位置: ${m[2]})` : ''}，请检查分号、括号或 begin/end`],
    [/^No projects are currently open\.?$/i, () => '当前 Vivado 会话尚未打开任何工程，请先点击“① 打开 / 自动适配工程”'],
    [/^Project name is illegal/i, () => '工程名或路径包含特殊字符（插件已自动启用短路径联接映射）'],
    [/^No ports matched\s+'([^']+)'\.?$/i, (m) => `XDC 约束未匹配到顶层端口 '${m[1]}'，请检查顶层模块的端口名称或位宽写法`],
    [/^No nets matched\s+'([^']+)'\.?$/i, (m) => `未匹配到内部信号网线 '${m[1]}'`],
    [/^No cells matched\s+'([^']+)'\.?$/i, (m) => `未匹配到逻辑单元实例 '${m[1]}'`],
    [/^No clocks matched\s+'([^']+)'\.?$/i, (m) => `未找到名为 '${m[1]}' 的时钟定义`],
    [/^'set_property'\s+expects at least one object\.?$/i, () => `'set_property' 命令未接收到有效目标对象（通常因 get_ports / get_nets 未匹配到对应端口）`],
    [/^No constraints selected for write\.?$/i, () => '当前无新增内存约束需要写出至文件（正常提示，可忽略）'],
    [/^Pushed\s+(\d+)\s+inverter\(s\)\s+to\s+(\d+)\s+load pin\(s\)\.?$/i, (m) => `逻辑反相器推入优化：已将 ${m[1]} 个反相器推入 ${m[2]} 个负载引脚`],
    [/^Retargeted\s+(\d+)\s+cell\(s\)/i, (m) => `已重新映射优化 ${m[1]} 个底层逻辑单元`],
    [/^Constant propagation:\s+removed\s+(\d+)\s+cell\(s\)/i, (m) => `常量传播优化：已裁剪移除 ${m[1]} 个冗余单元`],
    [/^Sweep:\s+removed\s+(\d+)\s+cell\(s\)/i, (m) => `无用逻辑清理 (Sweep)：已移除 ${m[1]} 个悬空单元`],
    [/^BUFG insertion:\s+inserted\s+(\d+)\s+BUFG\(s\)/i, (m) => `全局时钟缓冲器插入：已自动插入 ${m[1]} 个 BUFG`],
    [/^Unisim Transformation Summary:?$/i, () => 'Xilinx Unisim 底层硬件原语转换汇总：'],
    [/^No Unisim elements were transformed\.?$/i, () => '没有需要额外转换的 Unisim 底层原语单元'],
    [/^Got license for feature\s+'([^']+)'(?:\s+and\/or device\s+'([^']+)')?/i, (m) => `已成功获取功能许可证 '${m[1]}'${m[2] ? ` (目标器件: ${m[2]})` : ''}`],
    [/^Attempting to get a license for feature\s+'([^']+)'(?:\s+and\/or device\s+'([^']+)')?/i, (m) => `正在检出功能许可证 '${m[1]}'${m[2] ? ` (目标器件: ${m[2]})` : ''}...`],
    [/^Releasing license:\s*(.+)$/i, (m) => `已释放许可证: ${m[1]}`],
    [/^Exiting Vivado at\s+(.+)$/i, (m) => `正在退出 Vivado 会话 (时间: ${m[1]})`],
    [/^Connecting to hw_server url\s+(.+)$/i, (m) => `正在连接本地 JTAG 硬件调试服务器: ${m[1]}`],
    [/^Launching hw_server/i, () => '正在后台启动 JTAG 硬件服务器 (hw_server)...'],
    [/^Opening hw_target\s+(.+)$/i, (m) => `正在打开 JTAG 硬件下载目标: ${m[1]}`],
    [/^There is no current hw_target/i, () => '未检测到已连接的 JTAG 硬件板卡目标，请检查开发板电源与 USB-JTAG 下载线是否插好'],
    [/^'compile'\s+step finished in\s+'([^']+)'/i, (m) => `仿真编译阶段 (compile) 已完成，耗时: ${m[1]}`],
    [/^'elaborate'\s+step finished in\s+'([^']+)'/i, (m) => `仿真设计展开阶段 (elaborate) 已完成，耗时: ${m[1]}`],
    [/^'simulate'\s+step finished in\s+'([^']+)'/i, (m) => `仿真启动阶段 (simulate) 已完成，耗时: ${m[1]}`],
    [/^Starting\s+([a-zA-Z0-9_]+)\s+Task/i, (m) => `正在启动 ${m[1]} 子任务...`],
    [/^Ending\s+([a-zA-Z0-9_]+)\s+Task/i, (m) => `${m[1]} 子任务执行结束`],
    [/^Finished\s+([a-zA-Z0-9_\s]+)\.?$/i, (m) => `已完成: ${m[1]}`],
    [/^Starting\s+([a-zA-Z0-9_\s]+)\.?$/i, (m) => `正在开始: ${m[1]}`],
    [/^invalid command name\s+"([^"]+)"/i, (m) => `无效的 Tcl 命令名称 "${m[1]}"，请检查命令拼写`],
    [/^can't read\s+"([^"]+)":\s+no such variable/i, (m) => `无法读取 Tcl 变量 "$${m[1]}"：该变量尚未定义`],
    [/^wrong # args:\s+should be\s+"([^"]+)"/i, (m) => `命令参数数量不正确，正确用法应为: "${m[1]}"`],
  ];

  for (const [re, fn] of sentenceRules) {
    const m = re.exec(s);
    if (m) return fn(m);
  }

  // Phrase dictionary replacement fallback so any unseen English message is still translated clearly
  const phrasePairs = [
    [/\bExecuting\b/gi, '正在执行'],
    [/\bCompleted successfully\b/gi, '已成功完成'],
    [/\bcompleted successfully\b/gi, '已成功完成'],
    [/\bfailed\b/gi, '失败'],
    [/\bStarting\b/gi, '开始执行'],
    [/\bFinished\b/gi, '已完成'],
    [/\bLoading\b/gi, '正在加载'],
    [/\bReading\b/gi, '正在读取'],
    [/\bWriting\b/gi, '正在写入'],
    [/\bParsing\b/gi, '正在解析'],
    [/\bScanning\b/gi, '正在扫描'],
    [/\bCompiling\b/gi, '正在编译'],
    [/\bElaborating\b/gi, '正在展开设计'],
    [/\bSynthesizing\b/gi, '正在综合'],
    [/\bOptimizing\b/gi, '正在优化'],
    [/\bPlacing\b/gi, '正在布局'],
    [/\bRouting\b/gi, '正在布线'],
    [/\bGenerating\b/gi, '正在生成'],
    [/\bRefreshing\b/gi, '正在刷新'],
    [/\bConnecting to\b/gi, '正在连接'],
    [/\bOpening\b/gi, '正在打开'],
    [/\bClosing\b/gi, '正在关闭'],
    [/\bCreating\b/gi, '正在创建'],
    [/\bUpdating\b/gi, '正在更新'],
    [/\bChecking\b/gi, '正在检查'],
    [/\bRunning\b/gi, '正在运行'],
    [/\bWaiting for\b/gi, '正在等待'],
    [/\bnot found\b/gi, '未找到'],
    [/\bdoes not exist\b/gi, '不存在'],
    [/\bis unconnected\b/gi, '未连接'],
    [/\bunconnected port\b/gi, '未连接端口'],
    [/\bdriven by constant\b/gi, '被恒定常量驱动'],
    [/\bwas removed\b/gi, '已被优化移除'],
    [/\bwere removed\b/gi, '已被优化移除'],
    [/\btiming constraints\b/gi, '时序约束'],
    [/\bconstraints\b/gi, '约束'],
    [/\bnetlist\b/gi, '网表'],
    [/\bbitstream\b/gi, '比特流'],
    [/\bcompile order\b/gi, '编译顺序'],
    [/\bfileset\b/gi, '文件集'],
    [/\bproject\b/gi, '工程'],
    [/\bmodule\b/gi, '模块'],
    [/\binstance\b/gi, '实例'],
    [/\bport\b/gi, '端口'],
    [/\bports\b/gi, '端口'],
    [/\bclock\b/gi, '时钟'],
    [/\bclocks\b/gi, '时钟'],
    [/\bregister\b/gi, '寄存器'],
    [/\bregisters\b/gi, '寄存器'],
    [/\bsignal\b/gi, '信号'],
    [/\bwarning\b/gi, '警告'],
    [/\berror\b/gi, '错误'],
  ];

  let out = s;
  let changed = false;
  for (const [re, rep] of phrasePairs) {
    if (re.test(out)) {
      out = out.replace(re, rep);
      changed = true;
    }
  }
  return changed ? out : `英文日志解读: ${s}`;
}

function describeTclCommand(cmdStr) {
  const c = String(cmdStr || '').trim();
  if (!c) return null;
  if (/open_project/i.test(c) && /create_project/i.test(c)) {
    return '打开或自动重建兼容当前 Vivado 版本的工程并添加源码与 XDC 约束';
  }
  if (/^open_project\s+(.+)/i.test(c)) {
    return `打开 Vivado 工程文件: ${RegExp.$1}`;
  }
  if (/^create_project\s+(.+)/i.test(c)) {
    return `创建新 Vivado 工程: ${RegExp.$1}`;
  }
  if (/launch_runs\s+synth_1/i.test(c)) {
    return '重置并启动逻辑综合任务 (synth_1)，等待综合完成';
  }
  if (/launch_runs\s+impl_1.*write_bitstream/i.test(c)) {
    return '启动布局布线 (impl_1) 并直接生成 .bit 比特流文件';
  }
  if (/report_timing_summary/i.test(c)) {
    return '打开综合/实现设计并生成静态时序分析报告 (report_timing_summary)';
  }
  if (/report_utilization/i.test(c)) {
    return '打开综合/实现设计并生成芯片硬件资源占用报告 (report_utilization)';
  }
  if (/open_hw_manager|program_hw_devices/i.test(c)) {
    return '连接 JTAG 硬件管理器 (hw_server) 并将 .bit 比特流烧录至 FPGA';
  }
  if (/launch_simulation/i.test(c)) {
    return '启动 Vivado XSim 行为级仿真';
  }
  if (/^get_clocks/i.test(c)) return '查询当前设计中的所有时钟域对象 (get_clocks)';
  if (/^get_ports/i.test(c)) return '查询当前顶层模块的所有物理引脚端口 (get_ports)';
  if (/^get_runs/i.test(c)) return '查询当前工程的综合与实现任务列表 (get_runs)';
  if (/^get_nets/i.test(c)) return '查询当前网表中的内部信号连线 (get_nets)';
  if (/^get_cells/i.test(c)) return '查询当前网表中的硬件逻辑单元实例 (get_cells)';
  if (/^report_drc/i.test(c)) return '执行设计规则检查 (report_drc)';
  if (/^report_power/i.test(c)) return '执行芯片功耗评估报告 (report_power)';
  return `执行 Tcl 命令: ${c}`;
}

/**
 * Translates a single Vivado / Quartus / Tcl log line into a Chinese explanation string.
 * Returns `null` only for blank lines or pure ASCII border lines (`+----+----+`, `------`).
 */
export function translateEdaLogLine(line) {
  const raw = String(line || '');
  const s = raw.trim();
  if (!s) return null;

  // Skip pure ASCII table divider lines like +------+------+ or -------- or ========
  if (/^[+\-=*_|.\s]{4,}$/.test(s)) return null;
  // Skip already-translated Chinese lines
  if (/^[💡⚠️❌✅🚀⏳📊⏱️📌🔨📄▶]/.test(s)) return null;

  // 1. Tcl input prompt echo: `vivado% ...`
  if (s.startsWith('vivado%')) {
    const cmd = s.slice(7).trim();
    return `▶ [执行 Tcl 指令] ${describeTclCommand(cmd)}`;
  }

  // 2. Bridge & Studio lifecycle lines
  if (/Launching persistent session:\s*(.*)/i.test(s)) {
    return `💡 [启动引擎] 正在后台拉起常驻 Vivado Tcl 交互进程: ${RegExp.$1}`;
  }
  if (/Session exited with code\s*(\S+)/i.test(s)) {
    return `💡 [会话结束] Vivado 后台进程已退出 (退出码: ${RegExp.$1})`;
  }
  if (/Persistent session stopped/i.test(s)) {
    return `💡 [已停止] 常驻 Vivado Tcl 会话已手动关闭`;
  }
  if (/Persistent Tcl Bridge Ready/i.test(s)) {
    return `✅ [通道已就绪] 常驻 Vivado Tcl 交互通道已打通，可随时毫秒级执行任意命令`;
  }
  if (/Auto-adapting project\s+([^\s]+)\s+\(created in Vivado\s+([^)]+)\)\s+for installed Vivado\s*([^\s.]*)/i.test(s)) {
    return `💡 [跨版本自适配] 检测到工程 ${RegExp.$1} 由 Vivado ${RegExp.$2} 创建，正在自动重建为本机 Vivado ${RegExp.$3 || ''} 兼容工程...`;
  }
  if (/Direct open_project failed\s*\((.*)\)\.\s*Falling back to auto-adaptation/i.test(s)) {
    return `💡 [版本自动降级] 直接打开高版本 .xpr 失败 (${RegExp.$1})，已自动切换为源码与约束无损重建模式...`;
  }

  // 3. Vivado startup banner & metadata
  if (/^\*{3,}\s*Vivado\s+v([0-9.]+)\s*(.*)/i.test(s)) {
    return `💡 [Vivado 核心启动] Xilinx Vivado v${RegExp.$1} ${RegExp.$2} 引擎已加载`;
  }
  if (/^\*{2,}\s*SW Build\s+(\d+)\s+on\s+(.*)/i.test(s)) {
    return `💡 [软件构建版本] 软件构建号 SW Build ${RegExp.$1} (编译日期: ${RegExp.$2})`;
  }
  if (/^\*{2,}\s*IP Build\s+(\d+)\s+on\s+(.*)/i.test(s)) {
    return `💡 [IP核库版本] 官方 IP 核库构建号 IP Build ${RegExp.$1} (编译日期: ${RegExp.$2})`;
  }
  if (/^\*{1,}\s*Copyright.*Xilinx/i.test(s)) {
    return `💡 [版权信息] Xilinx / AMD Inc. 官方 EDA 工具链`;
  }
  if (/^Start of session at:\s*(.*)/i.test(s)) {
    return `💡 [会话启动时间] ${RegExp.$1}`;
  }
  if (/^Process ID:\s*(\d+)/i.test(s)) {
    return `💡 [后台进程号] PID = ${RegExp.$1}`;
  }
  if (/^Current directory:\s*(.*)/i.test(s)) {
    return `💡 [当前工作目录] ${RegExp.$1}`;
  }
  if (/^source\s+(.+?)(?:\s+-notrace)?$/i.test(s)) {
    return `💡 [加载脚本] 正在执行临时 Tcl 指令脚本: ${RegExp.$1}`;
  }

  // 4. High-level status markers returned by our Tcl wrappers
  if (/^SYNTH_STATUS=(.*)/i.test(s)) {
    const val = RegExp.$1.trim();
    const zh = RUN_STATUS_ZH[val.toLowerCase()] || val;
    return `📊 [综合任务状态] synth_1 当前状态: ${zh}`;
  }
  if (/^SYNTH_PROGRESS=(.*)/i.test(s)) {
    return `📊 [综合任务进度] synth_1 完成度: ${RegExp.$1.trim()}`;
  }
  if (/^IMPL_STATUS=(.*)/i.test(s)) {
    const val = RegExp.$1.trim();
    const zh = RUN_STATUS_ZH[val.toLowerCase()] || val;
    return `📊 [布局布线与比特流状态] impl_1 当前状态: ${zh}`;
  }
  if (/^PROGRAMMED_OK=(.*)/i.test(s)) {
    return `✅ [板卡烧录成功] 已成功将比特流下载至 FPGA 硬件: ${RegExp.$1.trim()}`;
  }
  if (/^XSIM_ACTIVE=(.*)/i.test(s)) {
    return `✅ [XSim 仿真就绪] 当前激活的 Vivado 仿真会话标识: ${RegExp.$1.trim()}`;
  }
  if (/^\[Return\]\s*(.*)/i.test(s)) {
    return `📌 [Tcl 返回结果] ${RegExp.$1.trim()}`;
  }

  // 5. Elapsed time & memory summary lines:
  // e.g. `create_project: Time (s): cpu = 00:00:04 ; elapsed = 00:00:05 . Memory (MB): peak = 735.12 ; gain = 120.45`
  const timeMatch = /^(?:([a-zA-Z0-9_]+):\s*)?Time\s*\(s\):\s*cpu\s*=\s*([0-9:.]+)\s*;\s*elapsed\s*=\s*([0-9:.]+)(?:\s*\.\s*Memory\s*\(MB\):\s*peak\s*=\s*([0-9.]+)\s*;\s*gain\s*=\s*([0-9.\-+]+))?/i.exec(s);
  if (timeMatch) {
    const cmdKey = (timeMatch[1] || '').toLowerCase();
    const cmdZh = COMMAND_NAME_ZH[cmdKey] || timeMatch[1] || '当前步骤';
    const cpu = timeMatch[2];
    const elapsed = timeMatch[3];
    const peak = timeMatch[4];
    const gain = timeMatch[5];
    return `⏱️ [耗时与内存统计] ${cmdZh} 执行完毕 —— CPU耗时: ${cpu} | 实际耗时: ${elapsed}${peak ? ` | 峰值内存: ${peak} MB (本次增量: ${gain} MB)` : ''}`;
  }

  // 6. Source scanning, XDC parsing, run launching & waiting
  if (/^Scanning sources\.\.\./i.test(s)) {
    return `⏳ [扫描设计源码] 正在扫描并分析工程中的 RTL 源码文件结构...`;
  }
  if (/^Finished scanning sources/i.test(s)) {
    return `✅ [源码扫描完成] 工程 RTL 源码文件扫描与依赖分析完毕`;
  }
  if (/^Parsing XDC File\s*\[([^\]]+)\]/i.test(s)) {
    return `📄 [读取约束] 正在解析 XDC 物理引脚与时序约束文件: ${RegExp.$1}`;
  }
  if (/^Finished Parsing XDC File\s*\[([^\]]+)\]/i.test(s)) {
    return `✅ [约束解析完成] XDC 约束文件已生效: ${RegExp.$1}`;
  }
  if (/^\[([^\]]+)\]\s*Launched\s+([a-zA-Z0-9_]+)\.\.\./i.test(s)) {
    return `🚀 [编译任务已启动] 已在后台启动 ${RegExp.$2} 任务 (时间: ${RegExp.$1})`;
  }
  if (/^Run output will be captured here:\s*(.*)/i.test(s)) {
    return `📄 [详细编译日志路径] 后台编译完整日志文件位于: ${RegExp.$1}`;
  }
  if (/^\[([^\]]+)\]\s*Waiting for\s+([a-zA-Z0-9_]+)\s+to finish\.\.\./i.test(s)) {
    return `⏳ [等待编译完成] 正在等待 ${RegExp.$2} 执行完毕 (开始等待于: ${RegExp.$1})...`;
  }
  if (/^\[([^\]]+)\]\s*([a-zA-Z0-9_]+)\s+finished/i.test(s)) {
    return `✅ [阶段执行完成] 任务 ${RegExp.$2} 已执行结束 (完成时间: ${RegExp.$1})`;
  }
  if (/^Design is defaulting to impl run constrset:\s*(.*)/i.test(s)) {
    return `💡 [默认约束集] 设计默认绑定实现约束集: ${RegExp.$1}`;
  }
  if (/^Design is defaulting to synth run part:\s*(.*)/i.test(s)) {
    return `💡 [默认目标器件] 设计默认使用综合芯片型号: ${RegExp.$1}`;
  }
  if (/^Netlist sorting complete\./i.test(s)) {
    return `💡 [网表拓扑整理] 设计内部网表连接排序已完成`;
  }
  if (/^Command:\s*([a-zA-Z0-9_]+)\s*(.*)/i.test(s)) {
    const cmd = RegExp.$1;
    const args = RegExp.$2;
    const cmdZh = COMMAND_NAME_ZH[cmd.toLowerCase()] || cmd;
    return `▶ [正在执行核心阶段] ${cmdZh} ${args ? `(参数: ${args})` : ''}`;
  }
  if (/^Starting\s+([a-zA-Z0-9_]+)$/i.test(s)) {
    const cmd = RegExp.$1;
    return `🚀 [阶段开始] 正在启动 ${COMMAND_NAME_ZH[cmd.toLowerCase()] || cmd}...`;
  }
  if (/^([a-zA-Z0-9_]+)\s+completed successfully$/i.test(s)) {
    const cmd = RegExp.$1;
    return `✅ [阶段成功] ${COMMAND_NAME_ZH[cmd.toLowerCase()] || cmd} 已成功完成！`;
  }
  if (/^(\d+)\s+Infos?,\s*(\d+)\s+Warnings?,\s*(\d+)\s+Critical Warnings?\s+and\s+(\d+)\s+Errors?\s+encountered\.?/i.test(s)) {
    const [, inf, warn, cwarn, err] = /^(\d+)\s+Infos?,\s*(\d+)\s+Warnings?,\s*(\d+)\s+Critical Warnings?\s+and\s+(\d+)\s+Errors?\s+encountered\.?/i.exec(s);
    const icon = Number(err) > 0 ? '❌' : (Number(cwarn) > 0 ? '⚠️' : '✅');
    return `${icon} [消息统计汇总] 共计 ${inf} 条提示信息 (Info)，${warn} 条普通警告 (Warning)，${cwarn} 条严重警告 (Critical Warning)，${err} 条错误 (Error)`;
  }

  // 7. Utilization & Timing Report Metadata / Headers / Table Rows
  if (/^\|\s*Tool Version\s*:\s*(.+?)\s*\|?$/i.test(s)) {
    return `💡 [报告元数据] EDA 工具版本: ${RegExp.$1}`;
  }
  if (/^\|\s*Date\s*:\s*(.+?)\s*\|?$/i.test(s)) {
    return `💡 [报告生成时间] ${RegExp.$1}`;
  }
  if (/^\|\s*Device\s*:\s*(.+?)\s*\|?$/i.test(s)) {
    return `💡 [目标芯片器件] ${RegExp.$1}`;
  }
  if (/^\|\s*Design\s*:\s*(.+?)\s*\|?$/i.test(s)) {
    return `💡 [顶层设计名称] ${RegExp.$1}`;
  }
  if (/^\|\s*Design State\s*:\s*(.+?)\s*\|?$/i.test(s)) {
    return `💡 [当前网表阶段] ${RegExp.$1}`;
  }
  if (/^\|\s*Speed File\s*:\s*(.+?)\s*\|?$/i.test(s)) {
    return `💡 [芯片速度等级模型] ${RegExp.$1}`;
  }
  if (/^1\.\s*(?:Slice|CLB)\s+Logic$/i.test(s)) {
    return `📊 [章节 1] 可编程逻辑单元 (LUT 查找表与触发器) 占用统计`;
  }
  if (/^2\.\s*(?:Slice|CLB)\s+Logic Distribution$/i.test(s)) {
    return `📊 [章节 2] 逻辑单元物理分布与配对率统计`;
  }
  if (/^3\.\s*(?:Memory|BLOCKRAM)$/i.test(s)) {
    return `📊 [章节 3] 片上块存储资源 (Block RAM / FIFO) 占用统计`;
  }
  if (/^4\.\s*(?:DSP|ARITHMETIC)$/i.test(s)) {
    return `📊 [章节 4] 硬件乘加运算单元 (DSP48) 占用统计`;
  }
  if (/^5\.\s*(?:IO and GT Specific|I\/O)$/i.test(s)) {
    return `📊 [章节 5] 物理输入/输出引脚 (IOB) 与高速收发器占用统计`;
  }
  if (/^6\.\s*(?:Clocking|CLOCK)$/i.test(s)) {
    return `📊 [章节 6] 全局时钟缓冲 (BUFG) 与锁相环 (MMCM/PLL) 占用统计`;
  }

  // Utilization table row: `| Site Type | Used | Fixed | Available | Util% |`
  const utilRow = /^\|\s*([^|]+?)\s*\|\s*([0-9.]+)\s*\|\s*([0-9.]+)\s*\|\s*([0-9.]+)\s*\|\s*([0-9.<]+)\s*\|$/.exec(s);
  if (utilRow) {
    const siteRaw = utilRow[1].trim();
    const used = utilRow[2];
    const fixed = utilRow[3];
    const avail = utilRow[4];
    const pct = utilRow[5];
    const zhSite = UTIL_SITE_NAMES[siteRaw.toLowerCase()] || siteRaw;
    if (Number(used) > 0 || UTIL_SITE_NAMES[siteRaw.toLowerCase()]) {
      return `📌 [资源解读] ${zhSite}: 已使用 ${used} 个 / 总容量 ${avail} 个 (占用率: ${pct}%${Number(fixed) > 0 ? `，固定位置: ${fixed}` : ''})`;
    }
    return null;
  }

  // Timing report headers & summary values
  if (/^\|\s*Design Timing Summary/i.test(s)) {
    return `⏱️ [设计时序裕量总表] 检查建立时间 (WNS) 与保持时间 (WHS) 是否满足时钟频率`;
  }
  if (/^WNS\(ns\)\s+TNS\(ns\)\s+TNS Failing Endpoints\s+TNS Total Endpoints\s+WHS\(ns\)\s+THS\(ns\)/i.test(s)) {
    return `📌 [表头解读] WNS=最差建立时间裕量(ns，≥0达标，NA表示未设时钟约束) | TNS=总负裕量 | Failing=违例路径数 | Total=总时序路径数 | WHS=最差保持时间裕量(ns)`;
  }
  // Timing numeric summary line: e.g. `1.842  0.000  0  412  0.032  0.000  0  412  0.450  0.000  0  128` or `NA  NA  0  0  NA  NA  0  0 ...`
  const timingSummaryRow = /^(-?\d+\.\d+|NA)\s+(-?\d+\.\d+|NA)\s+(\d+)\s+(\d+)\s+(-?\d+\.\d+|NA)\s+(-?\d+\.\d+|NA)\s+(\d+)\s+(\d+)\s+(-?\d+\.\d+|NA)\s+(-?\d+\.\d+|NA)\s+(\d+)\s+(\d+)$/i.exec(s);
  if (timingSummaryRow) {
    const [, wns, tns, sFail, sTot, whs, , hFail, , wpws, , pFail] = timingSummaryRow;
    if (wns.toUpperCase() === 'NA') {
      return `💡 [时序评估结论] 当前设计尚未指定时钟周期约束 (WNS = NA)，共检测到 ${sTot} 条受控路径；如需评估极限主频请在 XDC 中添加 create_clock 约束`;
    }
    const ok = Number(wns) >= 0 && Number(whs || 0) >= 0 && Number(sFail) === 0 && Number(hFail) === 0;
    return ok
      ? `✅ [时序评估结论：全部达标] 最差建立裕量 WNS = ${wns} ns (≥0)，最差保持裕量 WHS = ${whs} ns，最差脉宽裕量 WPWS = ${wpws} ns，违例路径: 0 / 总路径 ${sTot}`
      : `❌ [时序评估结论：存在时序违例!] WNS = ${wns} ns (累计负裕量 TNS = ${tns} ns，建立违例 ${sFail} 条)，WHS = ${whs} ns (保持违例 ${hFail} 条)，脉宽违例 ${pFail} 条`;
  }
  if (/^All user specified timing constraints are met\./i.test(s)) {
    return `✅ [时序检查通过] 所有用户设置的时钟与时序约束均已100%满足！`;
  }
  if (/^No user specified timing constraints are needed\./i.test(s)) {
    return `💡 [无时序约束] 当前设计不包含需要约束的同步时序路径或尚未设置时钟周期约束`;
  }
  if (/^Timing constraints are not met\./i.test(s)) {
    return `❌ [时序未达标] 部分路径未能满足时钟频率约束 (WNS < 0)，请优化关键组合逻辑路径或降低时钟频率`;
  }
  if (/^unconstrained_internal_endpoints\s+(\d+)/i.test(s)) {
    return `💡 [未约束内部端点] 共有 ${RegExp.$1} 个内部寄存器端点未设置时钟周期约束`;
  }
  if (/^no_clock\s+(\d+)/i.test(s)) {
    return `💡 [缺少主时钟定义] 共有 ${RegExp.$1} 个时钟引脚尚未通过 create_clock 定义频率`;
  }
  if (/^no_input_delay\s+(\d+)/i.test(s)) {
    return `💡 [未设输入延迟] 共有 ${RegExp.$1} 个输入引脚未设置 set_input_delay 外部板级延迟约束（内部逻辑正常可忽略）`;
  }
  if (/^no_output_delay\s+(\d+)/i.test(s)) {
    return `💡 [未设输出延迟] 共有 ${RegExp.$1} 个输出引脚未设置 set_output_delay 外部板级延迟约束（内部逻辑正常可忽略）`;
  }

  // 8. Standard Vivado tagged messages:
  //    INFO: [Tag] Body
  //    WARNING: [Tag] Body
  //    CRITICAL WARNING: [Tag] Body
  //    ERROR: [Tag] Body
  const taggedMatch = /^(INFO|WARNING|CRITICAL WARNING|ERROR):\s*(?:\[([^\]]+)\]\s*)?(.*)$/i.exec(s);
  if (taggedMatch) {
    const level = taggedMatch[1].toUpperCase();
    const tag = taggedMatch[2] || '';
    const body = taggedMatch[3] || '';
    const subZh = translateSubsystemTag(tag);
    const bodyZh = translateEdaEnglishBody(body);

    if (level === 'ERROR') {
      return `❌ [错误 · ${subZh}] ${bodyZh}`;
    }
    if (level === 'CRITICAL WARNING') {
      return `⚠️ [严重警告 · ${subZh}] ${bodyZh}`;
    }
    if (level === 'WARNING') {
      return `⚠️ [警告 · ${subZh}] ${bodyZh}`;
    }
    return `💡 [信息 · ${subZh}] ${bodyZh}`;
  }

  // 9. [TCL ERROR] or [ERROR] lines
  if (/^\[(?:TCL )?ERROR\]\s*(.*)$/i.test(s)) {
    return `❌ [Tcl 执行报错] ${translateEdaEnglishBody(RegExp.$1)}`;
  }

  // 10. General English sentence fallback (if line contains mostly English words)
  if (/[a-zA-Z]{3,}/.test(s) && !/^\s*\|/.test(s)) {
    const translated = translateEdaEnglishBody(s);
    if (translated && !translated.startsWith('英文日志解读:')) {
      return `💡 [解读] ${translated}`;
    }
  }

  return null;
}

/**
 * Formats an array of raw log lines or a multi-line string according to mode:
 * - 'bi': Bilingual (Original line + indented Chinese translation below)
 * - 'zh': Chinese-focused (Replaces English lines with Chinese translation where available)
 * - 'raw': Original untranslated lines
 */
export function formatTranslatedLogs(linesOrText, mode = 'bi') {
  const lines = Array.isArray(linesOrText)
    ? linesOrText
    : String(linesOrText || '').split(/\r?\n/);

  if (mode === 'raw') {
    return lines.join('\n');
  }

  const out = [];
  for (const line of lines) {
    const zh = translateEdaLogLine(line);
    if (mode === 'zh') {
      out.push(zh || line);
    } else {
      out.push(line);
      if (zh) {
        out.push(`   ${zh}`);
      }
    }
  }
  return out.join('\n');
}
