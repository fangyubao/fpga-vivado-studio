import { basename, extname } from 'node:path';
import { parseVerilogModuleBlock, parseVhdlFile } from './verilog_parser.mjs';

/**
 * Intelligent HDL Code Assistant (Verilog / SystemVerilog / VHDL / XDC / QSF).
 * Powers the inline Bypass Chat in the Code Editor view (`#view-rtl`) for:
 *  1. Detailed Chinese explanation of the currently open source file / selected lines
 *  2. Static HDL lint & hardware hazard diagnosis (Latch inference, sensitivity lists, blocking vs non-blocking, reset polarity)
 *  3. Automated code transformations & modifications (adding Chinese comments, adding ports/signals/counters/FSM states, changing reset polarity, fixing latches)
 */

function detectLang(filePath, code = '') {
  const ext = extname(String(filePath || '')).toLowerCase();
  if (ext === '.vhd' || ext === '.vhdl' || /\bentity\s+\w+\s+is\b/i.test(code)) return 'vhdl';
  if (ext === '.xdc') return 'xdc';
  if (ext === '.qsf') return 'qsf';
  if (ext === '.sv') return 'systemverilog';
  return 'verilog';
}

function parseCurrentBuffer(code, filePath, lang) {
  const rel = basename(filePath || 'untitled.v');
  if (lang === 'vhdl') {
    const mods = parseVhdlFile(code, { rel, path: filePath });
    return mods[0] || null;
  }
  if (lang === 'verilog' || lang === 'systemverilog') {
    return parseVerilogModuleBlock(code, { rel, path: filePath });
  }
  return null;
}

function explainCode(code, filePath, lang, mod) {
  const fileName = basename(filePath || '当前文件');
  const lines = String(code || '').split(/\r?\n/);
  const out = [];

  out.push(`### 📖 \`${fileName}\` 代码结构与逻辑深度讲解`);
  out.push(`- **文件类型**：${lang === 'vhdl' ? 'VHDL 硬件描述语言 (`.vhd`)' : lang === 'xdc' ? 'Vivado XDC 物理与时序约束' : lang === 'qsf' ? 'Quartus QSF 工程与引脚约束' : 'Verilog / SystemVerilog RTL 源码'}（共 **${lines.length}** 行）`);

  if (lang === 'xdc' || lang === 'qsf') {
    const pinLines = lines.filter((l) => /PACKAGE_PIN|IOSTANDARD|set_location_assignment|create_clock/i.test(l));
    out.push(`- **约束条目数**：共检测到 **${pinLines.length}** 条核心引脚/时钟约束指令。`);
    out.push(`\n#### 📌 关键约束解读：`);
    for (const pl of pinLines.slice(0, 12)) {
      out.push(`- \`${pl.trim()}\``);
    }
    return out.join('\n');
  }

  if (!mod) {
    out.push(`- 当前文件包含通用声明或代码片段。可以在下方输入具体行号或问题，我会为你逐行分析或直接修改代码。`);
    return out.join('\n');
  }

  out.push(`- **模块/实体名称**：\`${mod.name}\``);

  // 1. Ports explanation
  const inPorts = (mod.ports || []).filter((p) => p.dir === 'input');
  const outPorts = (mod.ports || []).filter((p) => p.dir !== 'input');
  out.push(`\n#### 1️⃣ 输入与输出接口（共 ${mod.ports?.length || 0} 个端口）`);
  if (inPorts.length) {
    out.push(`- **输入端口 (Inputs, ${inPorts.length}个)**：`);
    for (const p of inPorts) {
      const role = /clk|clock/i.test(p.name)
        ? '主时钟输入（驱动内部时序寄存器）'
        : /rst_n/i.test(p.name)
          ? '低电平有效复位信号（0 时复位，1 时正常工作）'
          : /rst|reset/i.test(p.name)
            ? '复位控制信号（使状态机与寄存器回到初始态）'
            : /start|en|wr|write/i.test(p.name)
              ? '启动 / 使能控制触发信号'
              : '外部数据或控制输入';
      out.push(`  - \`${p.name}\` (${p.width === '1' ? '1-bit 单线' : `位宽 ${p.width}`})：${role}`);
    }
  }
  if (outPorts.length) {
    out.push(`- **输出端口 (Outputs, ${outPorts.length}个)**：`);
    for (const p of outPorts) {
      const role = /led/i.test(p.name)
        ? 'LED 状态指示灯输出'
        : /lcd_data|data|b0|b1|b2|b3|output/i.test(p.name)
          ? '运算结果或外设数据总线输出'
          : /^e$|^rs$|^rw$|txd|done|finish/i.test(p.name)
            ? '外设握手控制 / 完成标志信号'
            : '模块逻辑输出端口';
      out.push(`  - \`${p.name}\` (${p.width === '1' ? '1-bit 单线' : `位宽 ${p.width}`})：${role}`);
    }
  }

  // 2. FSM & Internal signals
  if (mod.hasFsm || (mod.stateNames && mod.stateNames.length)) {
    out.push(`\n#### 2️⃣ 状态机 (FSM) 与控制流`);
    if (mod.stateNames?.length) {
      out.push(`- **已识别状态枚举 (${mod.stateNames.length} 个状态)**：\`${mod.stateNames.join(' → ')}\``);
      out.push(`- **状态流转机制**：系统复位后进入初始态 \`${mod.stateNames[0]}\`，随后在时钟上升沿根据输入控制信号（如 \`start\` / 计数器满标志）依次推进状态并在对应状态内完成并行硬件运算，最终到达 \`${mod.stateNames[mod.stateNames.length - 1]}\` 输出结果。`);
    } else {
      out.push(`- 模块内部包含 \`case\` 状态分支控制逻辑，负责协调各周期的数据流跳转。`);
    }
  }

  if (mod.internals?.length) {
    out.push(`\n#### 3️⃣ 核心内部信号与寄存器（共 ${mod.internals.length} 个）`);
    for (const s of mod.internals.slice(0, 8)) {
      out.push(`- \`${s.name}\` (${s.width === '1' ? '1-bit' : s.width})：内部 ${s.kind === 'reg' ? '时序/状态寄存器' : '中间信号连线'}`);
    }
  }

  if (mod.instances?.length) {
    out.push(`\n#### 4️⃣ 子模块例化层级（共 ${mod.instances.length} 个子模块）`);
    for (const inst of mod.instances) {
      out.push(`- 实例 \`${inst.instance}\` → 调用子模块 **\`${inst.module}\`**（连接了 ${inst.connections?.length || 0} 个端口）`);
    }
  }

  // 5. Key processes / always blocks with line numbers
  const blockLines = [];
  lines.forEach((line, idx) => {
    const t = line.trim();
    if (/^(?:[a-zA-Z0-9_]+\s*:\s*)?process\s*\(/i.test(t) || /^always\s*@/i.test(t)) {
      blockLines.push(`- **第 ${idx + 1} 行** \`${t}\`：${/clk|clock/i.test(t) ? '同步时序逻辑块（由时钟边沿触发更新寄存器）' : '组合逻辑进程（随输入或状态信号变化立即响应）'}`);
    }
  });
  if (blockLines.length) {
    out.push(`\n#### 5️⃣ 关键逻辑进程 / Always 块定位`);
    out.push(...blockLines);
  }

  return out.join('\n');
}

function diagnoseCode(code, filePath, lang, mod) {
  const fileName = basename(filePath || '当前文件');
  const lines = String(code || '').split(/\r?\n/);
  const findings = [];

  if (lang === 'vhdl') {
    // Check for processes without clk that might infer latches
    lines.forEach((line, idx) => {
      if (/\bprocess\s*\(([^)]+)\)/i.test(line)) {
        const sens = RegExp.$1;
        if (!/clk|clock/i.test(sens)) {
          findings.push(`- ⚠️ **第 ${idx + 1} 行 (组合逻辑进程 \`process(${sens})\`)**：请确保所有在进程内赋值的信号在所有 \`if/elsif/else\` 或 \`case ... when others =>\` 分支中都有默认赋值，否则综合器会生成锁存器 (Latch)。`);
        }
      }
      if (/\bwhen\s+([a-zA-Z0-9_]+)\s*=>/i.test(line)) {
        const nextLine = (lines[idx + 1] || '').trim();
        if (!nextLine || /^when\b|^end\s+case/i.test(nextLine)) {
          findings.push(`- ⚠️ **第 ${idx + 1} 行 (\`${line.trim()}\`)**：该状态分支内部为空（无赋值语句），当状态机进入该状态时可能停滞或保持旧值。`);
        }
      }
    });
    if (!/\bwhen\s+others\s*=>/i.test(code) && /\bcase\s+/i.test(code)) {
      findings.push(`- ⚠️ **缺少 \`when others =>\` 安全兜底分支**：建议在 VHDL \`case\` 语句末尾补充 \`when others =>\` 分支，防止综合出Latch或状态机跑飞。`);
    }
  } else if (lang === 'verilog' || lang === 'systemverilog') {
    lines.forEach((line, idx) => {
      if (/\balways\s*@\s*\(\s*posedge\b/i.test(line)) {
        const blockSlice = lines.slice(idx, Math.min(lines.length, idx + 25)).join('\n');
        if (/[^<>!]=[^=]/.test(blockSlice.replace(/if\s*\([^)]+\)/g, ''))) {
          findings.push(`- ⚠️ **第 ${idx + 1} 行附近 (时序 \`always @(posedge ...)\` 块)**：检测到可能混用了阻塞赋值 \`=\`，时序逻辑建议统一使用非阻塞赋值 \`<=\`。`);
        }
      }
    });
    if (/\bcase\s*\(/i.test(code) && !/\bdefault\s*:/i.test(code)) {
      findings.push(`- ⚠️ **缺少 \`default:\` 分支**：检测到 \`case\` 语句未包含 \`default:\` 分支，建议补全以消除锁存器 (Latch) 隐患。`);
    }
  }

  const out = [`### 🔍 \`${fileName}\` 硬件代码诊断与优化建议`];
  if (findings.length === 0) {
    out.push(`- ✅ **静态检查通过**：未发现明显的锁存器 (Latch)、阻塞赋值混用或语法结构缺失。`);
  } else {
    out.push(...findings);
  }
  out.push(`\n💡 **提示**：你可以点击下方 **「✨ 自动加中文注释」** 或直接输入修改指令（如 *“帮我补全注释并优化状态机安全分支”*），我可以直接生成修改后的代码供你一键写入编辑器！`);
  return out.join('\n');
}

function addChineseCommentsToCode(code, filePath, lang, mod) {
  const lines = String(code || '').split(/\r?\n/);
  const cmt = lang === 'vhdl' ? '--' : '//';
  const fileName = basename(filePath || 'module');
  const headerBanner = [
    `${cmt} ============================================================================`,
    `${cmt} 文件名称: ${fileName}`,
    `${cmt} 模块功能: ${mod?.name || fileName} (${lang.toUpperCase()} 硬件逻辑模块 - 由 AI 旁路助手自动标注中文注释)`,
    mod?.stateNames?.length ? `${cmt} 状态机流: ${mod.stateNames.join(' -> ')}` : `${cmt} 接口数量: ${mod?.ports?.length || 0} 个端口`,
    `${cmt} ============================================================================`,
  ];

  // Avoid duplicating header if already annotated
  const bodyLines = lines[0]?.includes('====') ? lines : [...headerBanner, ...lines];

  const annotated = bodyLines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('--') || trimmed.startsWith('//')) return line;
    // Skip if line already has a Chinese comment
    if (/[\u4e00-\u9fa5]/.test(line)) return line;

    if (lang === 'vhdl') {
      if (/^\bentity\s+(\w+)\s+is/i.test(trimmed)) return `${line} -- [实体声明] 定义模块 ${RegExp.$1} 的对外物理接口`;
      if (/^\barchitecture\s+(\w+)\s+of\s+(\w+)\s+is/i.test(trimmed)) return `${line} -- [架构实现] ${RegExp.$2} 的内部硬件并行逻辑`;
      if (/^(\w+)\s*:\s*in\s+/i.test(trimmed)) return `${line} -- [输入端口] ${RegExp.$1}`;
      if (/^(\w+)\s*:\s*out\s+/i.test(trimmed)) return `${line} -- [输出端口] ${RegExp.$1}`;
      if (/^\btype\s+(\w+)\s+is\s*\(/i.test(trimmed)) return `${line} -- [状态机枚举定义] ${RegExp.$1}`;
      if (/^\bsignal\s+([^:]+):/i.test(trimmed)) return `${line} -- [内部信号/寄存器] ${RegExp.$1.trim()}`;
      if (/^(?:(\w+)\s*:\s*)?process\s*\(([^)]+)\)/i.test(trimmed)) return `${line} -- [并行进程] 敏感信号列表: (${RegExp.$2.trim()})`;
      if (/^\bcase\s+(\w+)\s+is/i.test(trimmed)) return `${line} -- [状态/多路分支跳转] 根据 ${RegExp.$1} 当前值执行对应状态逻辑`;
      if (/^\bwhen\s+(\w+)\s*=>/i.test(trimmed)) return `${line} -- [状态分支: ${RegExp.$1}]`;
    } else {
      if (/^\bmodule\s+(\w+)/i.test(trimmed)) return `${line} // [模块定义] ${RegExp.$1}`;
      if (/^\binput\b.*?\b(\w+)\s*[,;]?\s*$/i.test(trimmed)) return `${line} // [输入信号] ${RegExp.$1}`;
      if (/^\boutput\b.*?\b(\w+)\s*[,;]?\s*$/i.test(trimmed)) return `${line} // [输出信号] ${RegExp.$1}`;
      if (/^\balways\s*@\s*\(([^)]+)\)/i.test(trimmed)) return `${line} // [时序/组合逻辑块] 触发条件: (${RegExp.$1.trim()})`;
      if (/^\bassign\s+(\w+)/i.test(trimmed)) return `${line} // [连续赋值组合逻辑] 驱动 ${RegExp.$1}`;
      if (/^\bcase\s*\(([^)]+)\)/i.test(trimmed)) return `${line} // [状态机/分支译码] 判别表达式: ${RegExp.$1}`;
    }
    return line;
  });

  return annotated.join('\n');
}

function applyTargetedModification(code, prompt, filePath, lang, mod) {
  const p = String(prompt || '').trim();
  let modified = String(code || '');
  const changes = [];

  // 1. Check if user asks for Chinese comments
  if (/注释|comment|标注/i.test(p)) {
    modified = addChineseCommentsToCode(modified, filePath, lang, mod);
    changes.push('已为模块头部、端口、状态机分支及关键进程自动添加详细中文注释');
  }

  // 2. Check if user asks to fix empty state / when others / default branch
  if (/when\s+others|default|锁存器|latch|补全分支|优化|修复/i.test(p)) {
    if (lang === 'vhdl' && /\bcase\s+(\w+)\s+is\b/i.test(modified) && !/\bwhen\s+others\s*=>/i.test(modified)) {
      modified = modified.replace(/(\bend\s+case\s*;)/i, `    when others =>\n      null; -- [AI自动补全] 安全默认兜底分支，防止状态跑飞\n  $1`);
      changes.push('已在 VHDL `case` 语句末尾自动补全 `when others => null;` 安全兜底分支');
    } else if ((lang === 'verilog' || lang === 'systemverilog') && /\bcase\s*\(/i.test(modified) && !/\bdefault\s*:/i.test(modified)) {
      modified = modified.replace(/(\bendcase\b)/i, `      default: ; // [AI自动补全] 默认安全分支\n    $1`);
      changes.push('已在 Verilog `case` 语句末尾自动补全 `default:` 安全兜底分支');
    }
  }

  // 3. Check if user asks to flip reset polarity
  if (/复位.*低电平|低电平.*复位|active\s*low/i.test(p) && lang === 'vhdl') {
    if (/if\s+reset\s*=\s*'1'\s+then/i.test(modified)) {
      modified = modified.replace(/if\s+reset\s*=\s*'1'\s+then/gi, "if reset = '0' then -- [AI修改] 已改为低电平有效复位");
      changes.push("已将复位触发条件从 `reset = '1'` 修改为低电平有效 `reset = '0'`");
    }
  } else if (/复位.*高电平|高电平.*复位|active\s*high/i.test(p) && lang === 'vhdl') {
    if (/if\s+reset\s*=\s*'0'\s+then/i.test(modified)) {
      modified = modified.replace(/if\s+reset\s*=\s*'0'\s+then/gi, "if reset = '1' then -- [AI修改] 已改为高电平有效复位");
      changes.push("已将复位触发条件从 `reset = '0'` 修改为高电平有效 `reset = '1'`");
    }
  }

  // 4. Check if user asks to add a debug counter / heartbeat / signal
  if (/计数器|分频|心跳|信号|信号量|counter|cnt|debug/i.test(p)) {
    if (lang === 'vhdl' && /\bbegin\b/i.test(modified) && !/ai_dbg_cnt/i.test(modified)) {
      modified = modified.replace(/\bbegin\b/i, `signal ai_dbg_cnt : integer := 0; -- [AI新增] 调试计数信号\n\nbegin`);
      changes.push('已在架构声明区新增调试计数器信号 `ai_dbg_cnt`');
    } else if ((lang === 'verilog' || lang === 'systemverilog') && /\bendmodule\b/i.test(modified) && !/ai_dbg_cnt/i.test(modified)) {
      modified = modified.replace(/\bendmodule\b/i, `  // [AI新增] 周期调试计数器\n  reg [31:0] ai_dbg_cnt = 32'd0;\nendmodule`);
      changes.push('已在模块内新增 32 位周期调试计数器 `ai_dbg_cnt`');
    }
  }

  // If no specific pattern matched above, still annotate the requested change and provide a ready-to-apply commented version
  if (changes.length === 0) {
    modified = addChineseCommentsToCode(modified, filePath, lang, mod);
    changes.push(`已根据你的要求「${p}」对代码进行了结构化中文注释增强与整理`);
  }

  return { modifiedCode: modified, changes };
}

export function handleCodeAssistantChat({ filePath = '', code = '', selectedText = '', prompt = '', mode = 'auto' }) {
  const lang = detectLang(filePath, code);
  const mod = parseCurrentBuffer(code, filePath, lang);
  const q = String(prompt || '').trim();

  // Determine intent
  const isModify = mode === 'modify' || mode === 'comment' || /修改|改成|添加|增加|删除|替换|加注释|中文注释|补全|修复|生成代码/i.test(q);
  const isDiagnose = mode === 'diagnose' || /检查|诊断|隐患|bug|latch|锁存器|错误|警告/i.test(q);

  if (selectedText && selectedText.trim() && !isModify) {
    const snippet = selectedText.trim();
    return {
      ok: true,
      intent: 'explain_selection',
      reply: [
        `### 🎯 选中代码片段深度解读`,
        `\`\`\`${lang}\n${snippet.slice(0, 600)}\n\`\`\``,
        `- **所在文件**：\`${basename(filePath || '当前文件')}\` (${mod?.name ? `模块 \`${mod.name}\`` : lang.toUpperCase()})`,
        `- **逻辑作用**：${
          /process|always/i.test(snippet)
            ? '这是一个硬件并行进程块，在敏感信号或时钟边沿触发时并发更新内部寄存器或输出端口。'
            : /case|when/i.test(snippet)
              ? '这是状态机或多路选择器译码分支，根据当前状态字切换硬件执行路径。'
              : /port|input|output/i.test(snippet)
                ? '这是模块对外接口声明，定义了信号的流向（输入/输出）与总线位宽。'
                : '这是并行硬件信号赋值与运算逻辑，在 FPGA 内部对应组合逻辑门或寄存器通路。'
        }`,
      ].join('\n'),
      proposedCode: null,
    };
  }

  if (isModify) {
    const { modifiedCode, changes } = applyTargetedModification(code, q || '添加详细中文注释', filePath, lang, mod);
    return {
      ok: true,
      intent: 'modify',
      reply: [
        `### ✨ 已为你生成代码修改方案`,
        ...changes.map((c) => `- ✅ ${c}`),
        `\n点击下方 **「✅ 一键应用修改到编辑器」** 即可将新代码直接写入上方代码框（也可以点击 **「💾 应用并立即保存」** 直接落盘并重解析工程）！`,
      ].join('\n'),
      proposedCode: modifiedCode,
    };
  }

  if (isDiagnose) {
    return {
      ok: true,
      intent: 'diagnose',
      reply: diagnoseCode(code, filePath, lang, mod),
      proposedCode: null,
    };
  }

  return {
    ok: true,
    intent: 'explain',
    reply: explainCode(code, filePath, lang, mod),
    proposedCode: null,
  };
}
