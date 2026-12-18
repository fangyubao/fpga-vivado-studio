function safeStorageGet(key, fallback) {
  try {
    return window.localStorage ? (window.localStorage.getItem(key) || fallback) : fallback;
  } catch {
    return fallback;
  }
}

function safeStorageSet(key, val) {
  try {
    if (window.localStorage) window.localStorage.setItem(key, val);
  } catch {}
}

const state = {
  langMode: safeStorageGet('fpga_studio_lang_mode', 'bi_zh'),
  currentView: 'home',
  branchParent: 'home',
  root: '',
  projects: [],
  currentProject: null,
  analysis: null,
  selectedModule: null,
  lastTiming: null,
  timingInputConfigs: {},
  editingFile: null,
  vivadoTimer: null,
  // Interactive Sim
  simRunning: false,
  simAutoTimer: null,
  simCatalog: [],
  watchedSignals: [],
  simWaveform: null,
  simStepW: 16,
  simCursorIdx: null,
  // 4-Step New Project Wizard
  wizStep: 1,
  wizRefSummary: null,
  wizLockedPrefix: '',
  wizQuestions: [],
  wizAnswers: {},
};

const I18N_DICT = {
  home_sec1: { zh: '第一步：选择基本操作', en: 'Step 1: Choose Basic Action' },
  home_open: { zh: '打开已有工程', en: 'Open Existing Project' },
  home_new: { zh: '新建全新工程 (4 步向导)', en: 'New Project Wizard' },
  home_settings: { zh: '软件路径 & 全局设置', en: 'Toolchains & Settings' },
  home_sec2: { zh: '当前已就绪的工程', en: 'Active Loaded Project' },
  btn_enter_ws: { zh: '🚀 进入该工程功能菜单 →', en: 'Enter Project Workspace →' },
  open_sec1: { zh: '1. 选择工程所在文件夹', en: '1. Select Project Root Folder' },
  open_sec2: { zh: '2. 选择要打开的工程 (点击即可进入)', en: '2. Click Project to Open' },
  btn_browse: { zh: '📂 打开系统文件夹', en: 'Open Folder' },
  btn_scan: { zh: '🔄 刷新扫描目录', en: 'Rescan' },
  btn_open_go: { zh: '🚀 打开选中工程并进入工作台 →', en: 'Open & Enter Workspace' },
  set_sec1: { zh: '1. 本机 FPGA / Zynq 软件路径核对与配置', en: '1. Verify Detected EDA Tool Paths' },
  nav_overview_title: { zh: '工程信息、芯片规格与 IP 核清单', en: 'Project Info, Chip & IP Cores' },
  nav_timing_title: { zh: '分层时序图工作台', en: 'Hierarchical Timing Studio' },
  nav_sim_title: { zh: '交互式仿真 (免编译 · 无限续跑)', en: 'Interactive RTL Simulation' },
  nav_vivado_title: { zh: 'Vivado 综合、实现与烧录', en: 'Vivado Build, Program & Tcl' },
  nav_rtl_title: { zh: '代码编辑 & 物理引脚约束表', en: 'Code Editor & XDC Pins' },
  hdr_pick_layer: { zh: '1. 选择模块层 & 配置时序参数', en: '1. Select Module Layer & Parameters' },
  lbl_clk_freq: { zh: '输入时钟频率 (支持 Hz / kHz / MHz)', en: 'Input Clock Frequency' },
  lbl_show_cycles: { zh: '显示的时钟周期数量 (8 ~ 500)', en: 'Display Clock Cycles (8 ~ 500)' },
  lbl_layer_scope: { zh: '时序图层级展开范围', en: 'Hierarchy Layer Scope' },
  btn_gen_timing: { zh: '📊 生成 / 刷新分层时序图', en: 'Generate / Refresh Timing Diagram' },
  btn_copy_wd: { zh: '📋 复制波形 JSON', en: 'Copy WaveDrom JSON' },
  btn_dl_svg: { zh: '🖼️ 导出 SVG 矢量图', en: 'Export SVG Image' },
  hdr_sim_ctrl: { zh: '1. 仿真运行控制 & 实时信号激励', en: '1. Simulation Control & Live Stimulus' },
  btn_sim_start: { zh: '启动 / 重置', en: 'Start / Reset' },
  btn_step_1: { zh: '单步 +1拍', en: 'Step +1' },
  btn_step_50: { zh: '快进 +50拍', en: 'Run +50' },
  btn_step_200: { zh: '快进 +200拍', en: 'Run +200' },
  btn_sim_cont: { zh: '▶ 自定义续跑', en: 'Continue Run' },
  btn_sim_vcd: { zh: '💾 导出 VCD', en: 'Export .VCD' },
  hdr_sim_wave: { zh: '2. 实时仿真波形 (点击波形任意位置测时间与数值)', en: '2. Interactive Waveform (Click to Measure)' },
  btn_viv_open: { zh: '打开 / 自动适配工程', en: 'Open / Auto-Adapt Project' },
  btn_viv_synth: { zh: '运行逻辑综合', en: 'Run Logic Synthesis' },
  btn_viv_impl: { zh: '布局布线 & 生成比特流', en: 'Implementation & Bitstream' },
  btn_viv_prog: { zh: '下载烧录到开发板', en: 'Program FPGA Device' },
  btn_viv_timing: { zh: '📈 查看时序裕量报告 (WNS / TNS)', en: 'View Timing Summary Report' },
  btn_viv_util: { zh: '📊 查看逻辑资源占用报告 (LUT / FF / BRAM)', en: 'View Resource Utilization Report' },
  btn_viv_xsim: { zh: '🔬 启动 Vivado 原生 XSim 仿真', en: 'Launch Native Vivado XSim' },
  btn_viv_stop: { zh: '⏹ 停止 / 重启常驻 Vivado 会话', en: 'Stop / Restart Persistent Session' },
  hdr_tcl_repl: { zh: '2. 常驻 Vivado 实时输出 & 交互式 Tcl 命令行', en: '2. Persistent Vivado Output & Tcl Console' },
  btn_exec_tcl: { zh: '发送命令', en: 'Run Tcl' },
  btn_save_file: { zh: '💾 保存修改', en: 'Save File' },
  hdr_xdc_table: { zh: '模块输入输出端口 & XDC 物理引脚约束', en: 'Module Ports & XDC Pin Constraints' },
  th_sig_name: { zh: '信号名称', en: 'Signal Name' },
  th_sig_dir: { zh: '方向 (输入/输出)', en: 'Direction' },
  th_sig_width: { zh: '位宽', en: 'Width' },
  th_xdc_port: { zh: '代码端口名', en: 'Port Name' },
  th_xdc_pin: { zh: '物理引脚 (PIN)', en: 'Package Pin' },
  th_xdc_std: { zh: '电平标准', en: 'I/O Standard' },
};

const $ = (sel) => document.querySelector(sel);

function on(sel, evt, fn) {
  const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
  if (el) el.addEventListener(evt, fn);
}

function getSidecarFetch() {
  if (window.sidecar && typeof window.sidecar.fetch === 'function') {
    return window.sidecar.fetch.bind(window.sidecar);
  }
  const urlToken = new URLSearchParams(window.location.search).get('token');
  return (url, opts = {}) => {
    const headers = new Headers(opts.headers || {});
    if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    if (urlToken) headers.set('X-Sidecar-Token', urlToken);
    return window.fetch(url, { ...opts, headers });
  };
}

async function apiGet(path) {
  const f = getSidecarFetch();
  const res = await f(path, { method: 'GET' });
  return res.json();
}

async function apiPost(path, body) {
  const f = getSidecarFetch();
  const res = await f(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  return res.json();
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatBilingualHtml(zh, en, mode = state.langMode) {
  if (mode === 'zh') return esc(zh);
  if (mode === 'en') return esc(en);
  if (mode === 'side_zh') {
    return `<span class="bi-side"><span class="bi-main">${esc(zh)}</span><span class="bi-sub">${esc(en)}</span></span>`;
  }
  if (mode === 'bi_en') {
    return `<span class="bi-stack"><span class="bi-main">${esc(en)}</span><span class="bi-sub">${esc(zh)}</span></span>`;
  }
  return `<span class="bi-stack"><span class="bi-main">${esc(zh)}</span><span class="bi-sub">${esc(en)}</span></span>`;
}

function biText(zh, en, mode = state.langMode) {
  if (mode === 'zh') return zh;
  if (mode === 'en') return en;
  if (mode === 'bi_en') return `${en} (${zh})`;
  return `${zh} (${en})`;
}

function applyLanguageMode(mode) {
  state.langMode = mode || 'bi_zh';
  safeStorageSet('fpga_studio_lang_mode', state.langMode);
  const sel = $('#lang-mode-select');
  if (sel && sel.value !== state.langMode) sel.value = state.langMode;

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const entry = I18N_DICT[el.dataset.i18n];
    if (entry) el.innerHTML = formatBilingualHtml(entry.zh, entry.en, state.langMode);
  });

  updateBackControls();
  if (state.analysis) {
    renderHierarchy();
    renderRtlAndXdc();
  }
}

// ---------------------------------------------------------------------------
// 3-Level Hierarchical View Navigation
// ---------------------------------------------------------------------------

const VIEW_TITLES = {
  home: { zh: '首页 · 选择基本功能', en: 'Home' },
  open: { zh: '打开已有工程', en: 'Open Project' },
  wizard: { zh: '新建工程向导', en: 'New Project Wizard' },
  settings: { zh: '软件路径与全局设置', en: 'Toolchains & Settings' },
  workspace: { zh: '工程功能菜单', en: 'Project Menu' },
  overview: { zh: '工程信息、芯片与 IP 核', en: 'Project, Chip & IP Cores' },
  timing: { zh: '分层时序图工作台', en: 'Timing Studio' },
  sim: { zh: '交互式仿真', en: 'Interactive Sim' },
  vivado: { zh: 'Vivado 综合与烧录', en: 'Vivado Build & Program' },
  rtl: { zh: '代码与引脚约束', en: 'Code & XDC Pins' },
};

function getParentLabel() {
  const v = state.currentView;
  if (v === 'wizard') {
    if (state.wizStep === 4) return biText('← 返回上一层 (步骤3: 功能描述)', '← Back (Step 3)');
    if (state.wizStep === 3) return biText('← 返回上一层 (步骤2: 芯片配置)', '← Back (Step 2)');
    if (state.wizStep === 2) return biText('← 返回上一层 (步骤1: 参考库)', '← Back (Step 1)');
    return biText('← 返回上一层 (首页)', '← Back (Home)');
  }
  if (['overview', 'timing', 'sim', 'vivado', 'rtl'].includes(v)) {
    return biText('← 返回上一层 (工程功能菜单)', '← Back (Project Menu)');
  }
  if ((v === 'open' || v === 'settings') && state.branchParent === 'workspace') {
    return biText('← 返回上一层 (工程功能菜单)', '← Back (Project Menu)');
  }
  return biText('← 返回上一层 (首页)', '← Back (Home)');
}

function getBreadcrumbText() {
  const v = state.currentView;
  const t = VIEW_TITLES[v] || VIEW_TITLES.home;
  const curName = biText(t.zh, t.en);
  if (v === 'wizard') {
    return `首页 > 新建工程向导 > 第 ${state.wizStep}/4 步`;
  }
  if (['overview', 'timing', 'sim', 'vivado', 'rtl'].includes(v)) {
    return `首页 > 工程菜单 (${state.analysis?.projectName || '-'}) > ${curName}`;
  }
  if ((v === 'open' || v === 'settings') && state.branchParent === 'workspace') {
    return `首页 > 工程菜单 > ${curName}`;
  }
  return `首页 > ${curName}`;
}

function updateBackControls() {
  const v = state.currentView;
  const backBtn = $('#btn-back');
  const titleEl = $('#header-title');
  const t = VIEW_TITLES[v] || VIEW_TITLES.home;
  if (titleEl) titleEl.textContent = biText(t.zh, t.en);

  if (backBtn) {
    if (v === 'home') {
      backBtn.classList.add('hidden');
    } else {
      backBtn.classList.remove('hidden');
      backBtn.textContent = getParentLabel();
    }
  }

  document.querySelectorAll('.view').forEach((sec) => {
    if (sec.id === 'view-home') return;
    let bar = sec.querySelector('.subview-back-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'subview-back-bar';
      sec.insertBefore(bar, sec.firstChild);
    }
    const showHomeShortcut = ['overview', 'timing', 'sim', 'vivado', 'rtl'].includes(v) || (v === 'wizard' && state.wizStep > 1) || state.branchParent === 'workspace';
    bar.innerHTML = `
      <button type="button" class="btn btn-sm btn-back-nav in-view-back">${esc(getParentLabel())}</button>
      <span class="subview-crumb">${esc(getBreadcrumbText())}</span>
      ${showHomeShortcut ? `<button type="button" class="btn btn-sm in-view-home">🏠 首页</button>` : ''}
    `;
  });
}

function navigateTo(viewName) {
  if (['open', 'settings', 'wizard'].includes(viewName) && ['home', 'workspace'].includes(state.currentView)) {
    state.branchParent = state.currentView;
  }
  state.currentView = viewName;
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  const target = $(`#view-${viewName}`);
  if (target) target.classList.add('active');
  updateBackControls();
  window.scrollTo(0, 0);
}

function handleBackButton() {
  if (state.currentView === 'wizard' && state.wizStep > 1) {
    setWizardStep(state.wizStep - 1);
    return;
  }
  if (['overview', 'timing', 'sim', 'vivado', 'rtl'].includes(state.currentView)) {
    navigateTo('workspace');
    return;
  }
  if ((state.currentView === 'open' || state.currentView === 'settings') && state.branchParent === 'workspace') {
    navigateTo('workspace');
    return;
  }
  navigateTo('home');
}

async function browseFolder(targetInputId, autoScan = false, triggerBtn = null) {
  const inputEl = $(targetInputId);
  const cur = inputEl?.value || state.root;
  const oldHtml = triggerBtn ? triggerBtn.innerHTML : '';
  if (triggerBtn) {
    triggerBtn.classList.add('is-busy');
    triggerBtn.textContent = '⏳ 文件夹窗口已打开，请选择...';
  }
  try {
    const res = await apiGet(`/api/dialog/folder?initial=${encodeURIComponent(cur)}&_t=${Date.now()}`);
    if (!res.canceled && res.path && inputEl) {
      inputEl.value = res.path;
      if (triggerBtn) {
        triggerBtn.classList.remove('is-busy');
        triggerBtn.classList.add('is-running-active');
        triggerBtn.textContent = '✅ 已选定文件夹 (点击重选)';
      }
      if (autoScan) await scanProjects(res.path);
      return;
    }
  } finally {
    if (triggerBtn && triggerBtn.classList.contains('is-busy')) {
      triggerBtn.classList.remove('is-busy');
      triggerBtn.innerHTML = oldHtml;
    }
  }
}

// ---------------------------------------------------------------------------
// Open Project & Analyze
// ---------------------------------------------------------------------------

async function scanProjects(customRoot) {
  const q = customRoot ? `?root=${encodeURIComponent(customRoot)}` : '';
  const data = await apiGet(`/api/projects${q}`);
  state.root = data.root;
  state.projects = data.projects || [];
  if ($('#root-input')) $('#root-input').value = data.root || '';
  if ($('#wiz-ref-dir') && !$('#wiz-ref-dir').value) $('#wiz-ref-dir').value = data.root || '';
  if ($('#wiz-parent-dir') && !$('#wiz-parent-dir').value) $('#wiz-parent-dir').value = data.root || '';

  const sel = $('#project-select');
  const listBox = $('#open-proj-list');
  if (!sel || !listBox) return;
  sel.innerHTML = '';
  listBox.innerHTML = '';
  if ($('#open-proj-count')) $('#open-proj-count').textContent = `${state.projects.length} 个工程`;

  if (!data.exists || state.projects.length === 0) {
    sel.innerHTML = '<option value="">未找到子工程</option>';
    listBox.innerHTML = '<div class="empty">当前目录未找到 FPGA 工程</div>';
    return;
  }

  for (const p of state.projects) {
    const opt = document.createElement('option');
    opt.value = p.path;
    opt.textContent = p.name;
    sel.appendChild(opt);

    const row = document.createElement('div');
    row.className = 'tree-node';
    row.innerHTML = `<span>📁 ${esc(p.name)}</span><span class="tree-meta">点击打开 →</span>`;
    row.addEventListener('click', async () => {
      sel.value = p.path;
      await analyzeCurrentProject(false);
      navigateTo('workspace');
    });
    listBox.appendChild(row);
  }

  const preferred = state.projects.find((p) => p.name.includes('uart')) || state.projects[0];
  if (preferred && !state.currentProject) {
    sel.value = preferred.path;
    state.currentProject = preferred.path;
    await analyzeCurrentProject(false);
  }
}

async function analyzeCurrentProject(refresh = false) {
  const projPath = $('#project-select')?.value;
  if (!projPath) return;
  state.currentProject = projPath;
  const data = await apiGet(`/api/project/analyze?path=${encodeURIComponent(projPath)}&refresh=${refresh}`);
  state.analysis = data;
  state.selectedModule = data.topModules?.[0] || Object.keys(data.modules || {})[0] || null;
  state.timingInputConfigs = {};

  const metaObj = data.xprMeta || data.qsfMeta || null;
  const partStr = metaObj?.part || '通用 RTL (Verilog/VHDL)';
  const verStr = metaObj?.createdVersion ? (String(metaObj.createdVersion).startsWith('Quartus') ? metaObj.createdVersion : `Vivado ${metaObj.createdVersion}`) : '纯源码工程';

  if ($('#home-proj-part')) $('#home-proj-part').textContent = partStr;
  if ($('#home-proj-summary')) {
    $('#home-proj-summary').innerHTML = `<strong>${esc(data.projectName)}</strong> · 顶层模块: <code>${esc(state.selectedModule || '-')}</code> · 包含 ${data.files?.rtlFiles?.length || 0} 个代码文件与 ${data.constraints?.length || 0} 条引脚约束`;
  }
  if ($('#ws-proj-title')) $('#ws-proj-title').textContent = `当前工程: ${data.projectName}`;
  if ($('#ws-proj-meta')) {
    $('#ws-proj-meta').innerHTML = `顶层模块: <code>${esc(state.selectedModule || '-')}</code> | 芯片型号: <code>${esc(partStr)}</code> | 工程类型: ${esc(verStr)} (支持 Verilog / VHDL 与跨版本自动适配)`;
  }

  if ($('#top-badge')) $('#top-badge').textContent = state.selectedModule ? `顶层 Top: ${state.selectedModule}` : '无顶层';
  if ($('#xpr-input')) $('#xpr-input').value = data.xprPath || '未检测到 .xpr/.qpf';
  if ($('#xpr-adapt-info')) {
    if (metaObj) {
      $('#xpr-adapt-info').textContent = `工程原版本: ${verStr} | 芯片: ${metaObj.part || '?'} | 顶层: ${metaObj.topModule || state.selectedModule || '?'} (已启用跨版本与中文路径自动映射适配)`;
    } else {
      $('#xpr-adapt-info').textContent = '未检测到 .xpr/.qpf 工程文件（可直接分析 Verilog/VHDL RTL 或在新建向导中生成工程）';
    }
  }

  // Populate #sim-top-select with topModules + all modules
  const simTopSel = $('#sim-top-select');
  if (simTopSel) {
    simTopSel.innerHTML = '';
    const tops = new Set(data.topModules || []);
    const allMods = [...(data.topModules || []), ...Object.keys(data.modules || {}).filter((m) => !tops.has(m))];
    for (const mName of allMods) {
      const mObj = data.modules?.[mName];
      const opt = document.createElement('option');
      opt.value = mName;
      opt.textContent = `${mName}${tops.has(mName) ? ' (顶层 Top)' : ''}${mObj?.hasFsm ? ' · 含状态机 FSM' : ''} [${mObj?.ports?.length || 0}引脚]`;
      simTopSel.appendChild(opt);
    }
    if (state.selectedModule) simTopSel.value = state.selectedModule;
  }

  renderProjectOverview(data.overview);
  renderProjectFiles();
  renderHierarchy();
  renderTimingInputConfigs();
  renderRtlAndXdc();
  await refreshTiming();
  // Automatically initialize interactive simulation so the waveform tab is immediately populated and never blank
  await startInteractiveSim();
}

function renderProjectOverview(ov) {
  const projGrid = $('#ov-project-grid');
  const chipGrid = $('#ov-chip-grid');
  const hardList = $('#ov-hard-ip-list');
  const softList = $('#ov-soft-ip-list');
  if (!projGrid || !chipGrid || !hardList || !softList) return;

  if (!ov) {
    projGrid.innerHTML = '<div class="empty">请先打开一个 FPGA 工程</div>';
    chipGrid.innerHTML = '';
    hardList.innerHTML = '';
    softList.innerHTML = '';
    return;
  }

  const p = ov.projectInfo || {};
  const c = ov.chipInfo || {};
  const ips = ov.ipSummary || { hardIps: [], softIps: [], hardCount: 0, softCount: 0 };

  if ($('#ov-chip-vendor')) $('#ov-chip-vendor').textContent = `${c.vendor || 'FPGA'} · ${c.part || '-'}`;
  if ($('#ov-ip-total')) $('#ov-ip-total').textContent = `硬核 ${ips.hardCount} 个 · 软核 ${ips.softCount} 个`;
  if ($('#ov-hard-count')) $('#ov-hard-count').textContent = `${ips.hardCount} 个硬核`;
  if ($('#ov-soft-count')) $('#ov-soft-count').textContent = `${ips.softCount} 个软核`;

  const kv = (label, val, full = false) => `
    <div class="kv-item${full ? ' full' : ''}">
      <div class="kv-label">${esc(label)}</div>
      <div class="kv-val">${esc(val || '-')}</div>
    </div>
  `;

  const langDesc = [
    p.verilogCount ? `Verilog (${p.verilogCount})` : '',
    p.vhdlCount ? `VHDL (${p.vhdlCount})` : '',
    p.constraintCount ? `引脚约束 (${p.constraintCount}条)` : '',
    p.simFileCount ? `仿真文件 (${p.simFileCount})` : '',
  ].filter(Boolean).join(' · ') || '无源码';

  projGrid.innerHTML = [
    kv('工程名称 (Project Name)', p.projectName),
    kv('工具链 / 工程类型 (Toolchain)', p.projectType),
    kv('顶层模块 (Top Module)', `${p.topModule} (共 ${p.moduleCount || 0} 个模块 · ${p.fsmCount || 0} 个状态机)`),
    kv('代码与约束构成 (Sources)', langDesc),
    kv('工程路径 (Directory)', p.projectDir, true),
  ].join('');

  chipGrid.innerHTML = [
    kv('目标芯片型号 (Device Part)', c.part),
    kv('芯片系列架构 (Family)', c.family),
    kv('封装 / 速度 / 温度等级', `${c.package || '-'} · ${c.speedGrade || '-'} · ${c.tempGrade || '-'}`),
    kv('片上硬核处理器 (PS / HPS)', c.hardProcessor),
    kv('逻辑资源容量 (LUT / LE)', c.logicResources),
    kv('片上存储 (BRAM / URAM)', c.memory),
    kv('硬件乘加单元 (DSP Slices)', c.dsp),
    kv('高速收发器 / 时钟资源', c.transceivers),
  ].join('');

  const renderIpCards = (arr, emptyMsg, badgeCls) => {
    if (!arr || arr.length === 0) {
      return `<div class="empty" style="padding:12px 0; font-size:12px;">${esc(emptyMsg)}</div>`;
    }
    return arr.map((ip) => `
      <div class="ip-card">
        <div class="ip-card-top">
          <span class="ip-card-name">${esc(ip.name)}${ip.count > 1 ? ` ×${ip.count}` : ''}</span>
          <span class="file-badge ${badgeCls}">${esc(ip.kindLabel)}</span>
        </div>
        <div class="ip-card-desc">${esc(ip.desc)}</div>
        <div class="ip-card-meta">来源: ${esc(ip.source)} | 类型标识: ${esc(ip.ipType)}</div>
      </div>
    `).join('');
  };

  hardList.innerHTML = renderIpCards(
    ips.hardIps,
    '当前工程未显式例化芯片硬核 IP（.xci / .bd / .qip 或 IBUFDS / MMCM / DSP48 / BRAM 等物理硬核原语）',
    'constr'
  );

  softList.innerHTML = renderIpCards(
    ips.softIps,
    '当前工程未检测到额外的软核 IP 或子模块例化',
    'verilog'
  );
}

// ---------------------------------------------------------------------------
// 4-Step New Project Wizard
// ---------------------------------------------------------------------------

function setWizardStep(step) {
  state.wizStep = step;
  document.querySelectorAll('.wiz-dot').forEach((d) => {
    d.classList.toggle('active', Number(d.dataset.wstep) === step);
  });
  document.querySelectorAll('.wiz-pane').forEach((p, idx) => {
    p.classList.toggle('active', idx + 1 === step);
  });
  if (step === 2) populateWizardStep2();
  if (step === 3) populateWizardStep3();
  updateBackControls();
}

async function scanWizardRefLibrary() {
  const dir = $('#wiz-ref-dir')?.value.trim() || '';
  const infoBox = $('#wiz-ref-result');
  if (!dir) {
    state.wizRefSummary = null;
    if (infoBox) infoBox.textContent = '未填写参考库路径，将在下一步列出 Vivado 全部标准芯片型号。';
    return;
  }
  if (infoBox) infoBox.textContent = '正在扫描参考资料库中的芯片型号、物理引脚与 IP 核...';
  const res = await apiGet(`/api/wizard/scan_ref?dir=${encodeURIComponent(dir)}`);
  state.wizRefSummary = res;
  if (!res.configured) {
    if (infoBox) infoBox.textContent = '路径不存在或未找到示例工程，将使用默认芯片列表。';
    return;
  }
  const partsDesc = res.detectedParts.map((p) => `${p.part} (${p.count}个工程)`).join(', ') || '未检测到 .xpr 器件';
  if (infoBox) infoBox.textContent = `✅ 已识别 ${res.demos.length} 个参考工程 | 芯片: ${partsDesc} | 提取常用物理引脚: ${res.commonPins.length} 个`;
}

function populateWizardStep2() {
  const partSel = $('#wiz-part-select');
  const demoSel = $('#wiz-demo-select');
  if (!partSel || !demoSel) return;
  partSel.innerHTML = '';
  demoSel.innerHTML = '<option value="">自动综合参考库引脚与代码风格 (Auto)</option>';

  const ref = state.wizRefSummary;
  if (ref && ref.configured && ref.detectedParts.length > 0) {
    if ($('#wiz2-source-badge')) $('#wiz2-source-badge').textContent = `已从参考库识别 ${ref.detectedParts.length} 款芯片`;
    for (const dp of ref.detectedParts) {
      const opt = document.createElement('option');
      opt.value = dp.part;
      opt.textContent = dp.label;
      partSel.appendChild(opt);
    }
    for (const dm of ref.demos) {
      const opt = document.createElement('option');
      opt.value = dm.name;
      opt.textContent = `${dm.name} (${dm.part || 'RTL'}, ${dm.rtlCount}个源码, ${dm.pinCount}个引脚)`;
      demoSel.appendChild(opt);
    }
  } else if ($('#wiz2-source-badge')) {
    $('#wiz2-source-badge').textContent = 'Vivado / Quartus 标准芯片库';
  }

  const catalog = ref?.allPartsCatalog || [
    { label: 'Zynq UltraScale+ XCZU4EV-SFVC784-2-I', part: 'xczu4ev-sfvc784-2-i' },
    { label: 'Zynq UltraScale+ XCZU4EV-SFVC784-1-I', part: 'xczu4ev-sfvc784-1-i' },
    { label: 'Zynq-7020 XC7Z020CLG400-2', part: 'xc7z020clg400-2' },
    { label: 'Artix-7 XC7A35TFGG484-2', part: 'xc7a35tfgg484-2' },
  ];
  for (const fp of catalog) {
    if ([...partSel.options].some((o) => o.value === fp.part)) continue;
    const opt = document.createElement('option');
    opt.value = fp.part;
    opt.textContent = `${fp.label} [${fp.part}]`;
    partSel.appendChild(opt);
  }
}

function populateWizardStep3() {
  const ref = state.wizRefSummary;
  const part = $('#wiz-part-select')?.value || '';
  const demo = $('#wiz-demo-select')?.value || '';
  const projName = $('#wiz-proj-name')?.value.trim() || '';
  const parentDir = $('#wiz-parent-dir')?.value.trim() || '';

  const lines = [];
  if (projName) lines.push(`目标工程名: ${projName} (存放于: ${parentDir || '默认目录'})`);
  if (part) lines.push(`目标 FPGA/Zynq 芯片型号: ${part}`);
  if (ref && ref.configured) {
    lines.push(`参考资料库/BSP 路径: ${ref.refDir} (共 ${ref.demos.length} 个参考工程)`);
    if (demo) lines.push(`指定参考示例工程: ${demo}`);
    if (ref.commonPins?.length) {
      const samplePins = ref.commonPins.slice(0, 6).map((p) => `${p.port}->${p.pin}`).join(', ');
      lines.push(`已提取可复用的开发板物理引脚 (${ref.commonPins.length}个): ${samplePins} ...`);
    }
  }

  const lockedBox = $('#wiz-locked-box');
  if (lines.length > 0) {
    state.wizLockedPrefix = lines.join('\n');
    if ($('#wiz-locked-text')) $('#wiz-locked-text').textContent = state.wizLockedPrefix;
    lockedBox?.classList.remove('hidden');
  } else {
    state.wizLockedPrefix = '';
    lockedBox?.classList.add('hidden');
  }
}

async function generateWizardQuestions() {
  const description = $('#wiz-user-prompt')?.value.trim() || '';
  const part = $('#wiz-part-select')?.value || '';
  const res = await apiPost('/api/wizard/questions', {
    description,
    part,
    refSummary: state.wizRefSummary,
  });
  state.wizQuestions = res.questions || [];
  state.wizAnswers = {};
  renderWizardQuestions();
  setWizardStep(4);
}

function renderWizardQuestions() {
  const box = $('#wiz-questions-box');
  if (!box) return;
  box.innerHTML = '';

  for (const q of state.wizQuestions) {
    const card = document.createElement('div');
    card.className = 'q-card';
    card.innerHTML = `<div class="q-title">${esc(q.title)}</div><div class="q-reason">${esc(q.reason)}</div>`;

    const optsWrap = document.createElement('div');
    optsWrap.className = 'q-options';

    const customInput = document.createElement('input');
    customInput.type = 'text';
    customInput.className = 'q-custom-input hidden';
    customInput.placeholder = '在此输入你的自定义要求...';

    const allOptions = [...q.options, '✏️ 其他 / 自定义填写 (点击展开输入框)...'];
    state.wizAnswers[q.id] = q.options[0];

    allOptions.forEach((optText, idx) => {
      const isCustom = idx === allOptions.length - 1;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `q-opt-btn${idx === 0 ? ' selected' : ''}`;
      btn.textContent = optText;

      btn.addEventListener('click', () => {
        optsWrap.querySelectorAll('.q-opt-btn').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        if (isCustom) {
          customInput.classList.remove('hidden');
          customInput.focus();
          state.wizAnswers[q.id] = customInput.value.trim() || '自定义配置';
        } else {
          customInput.classList.add('hidden');
          state.wizAnswers[q.id] = optText;
        }
      });
      optsWrap.appendChild(btn);
    });

    customInput.addEventListener('input', () => {
      state.wizAnswers[q.id] = customInput.value.trim();
    });

    card.appendChild(optsWrap);
    card.appendChild(customInput);
    box.appendChild(card);
  }
}

function buildFinalWizardPrompt() {
  const parts = [];
  if (state.wizLockedPrefix) {
    parts.push(`【前置锁定硬件与参考库上下文】\n${state.wizLockedPrefix}`);
  }
  const userDesc = $('#wiz-user-prompt')?.value.trim() || '';
  if (userDesc) {
    parts.push(`【功能需求描述】\n${userDesc}`);
  }
  const ansLines = Object.entries(state.wizAnswers).map(([k, v]) => `- ${k}: ${v}`);
  if (ansLines.length) {
    parts.push(`【交互式需求确认细节】\n${ansLines.join('\n')}`);
  }
  return parts.join('\n\n');
}

async function finishWizardAndCreate() {
  const payload = {
    name: $('#wiz-proj-name')?.value.trim() || 'my_fpga_app',
    parentDir: $('#wiz-parent-dir')?.value.trim() || state.root,
    part: $('#wiz-part-select')?.value || 'xczu4ev-sfvc784-2-i',
    refDir: state.wizRefSummary?.refDir || '',
    refDemo: $('#wiz-demo-select')?.value || '',
    lockedPrefix: state.wizLockedPrefix,
    userPrompt: $('#wiz-user-prompt')?.value.trim() || '',
    answers: state.wizAnswers,
    commonPins: state.wizRefSummary?.commonPins || [],
  };
  const msgEl = $('#wiz-finish-msg');
  if (msgEl) {
    msgEl.classList.remove('hidden');
    msgEl.textContent = '正在创建工程目录、源码、真实引脚约束与规格书...';
  }

  const res = await apiPost('/api/wizard/create', payload);
  if (res.error) {
    if (msgEl) msgEl.textContent = `创建失败: ${res.error}`;
    return;
  }
  if (msgEl) msgEl.textContent = `✅ 已创建工程 ${res.name} (含 PROJECT_SPEC.md)，正在进入工程工作台...`;
  await scanProjects(payload.parentDir);
  if ($('#project-select')) $('#project-select').value = res.projDir;
  await analyzeCurrentProject(true);
  navigateTo('workspace');
}

// ---------------------------------------------------------------------------
// Settings & Toolchain Verification
// ---------------------------------------------------------------------------

async function loadSettingsAndToolchains() {
  const st = await apiGet('/api/settings');
  if ($('#set-vivado-path')) $('#set-vivado-path').value = st.vivadoPath || '';
  if ($('#set-vitis-path')) $('#set-vitis-path').value = st.vitisPath || '';
  if ($('#set-quartus-path')) $('#set-quartus-path').value = st.quartusPath || '';
  if ($('#set-modelsim-path')) $('#set-modelsim-path').value = st.modelsimPath || '';

  const setBadge = (id, valid, label) => {
    const el = $(id);
    if (!el) return;
    el.textContent = valid ? `✅ 路径正确 (${label})` : '❌ 未检测到或路径无效';
    el.className = `pill ${valid ? 'ok' : 'err'}`;
  };

  setBadge('#st-vivado-badge', st.vivadoValid, 'Vivado');
  setBadge('#st-vitis-badge', st.vitisValid, 'XSCT / Vitis');
  setBadge('#st-quartus-badge', st.quartusValid, 'Quartus');
  setBadge('#st-sim-badge', st.modelsimValid, 'ModelSim');

  const sel = $('#vivado-select');
  if (sel) {
    sel.innerHTML = '';
    for (const v of st.detected?.vivado || []) {
      const opt = document.createElement('option');
      opt.value = v.path;
      opt.textContent = `Vivado ${v.version} (${v.path})`;
      sel.appendChild(opt);
    }
    if (st.vivadoPath && [...sel.options].some((o) => o.value === st.vivadoPath)) {
      sel.value = st.vivadoPath;
    }
  }

  const tc = st.detected || {};
  const allTools = [
    ...(tc.vivado || []).map((t) => `Vivado ${t.version}`),
    ...(tc.vitis || []).map((t) => `${t.tool} ${t.version}`),
    ...(tc.quartus || []).map((t) => `Quartus ${t.version}`),
    ...(tc.simulators || []).map((t) => t.tool),
  ];
  if ($('#toolchain-count')) $('#toolchain-count').textContent = `${allTools.length} 套工具已识别`;
  const box = $('#toolchain-badges');
  if (box) {
    box.innerHTML = '';
    for (const label of allTools) {
      const span = document.createElement('span');
      span.className = 'pill';
      span.textContent = label;
      box.appendChild(span);
    }
  }
}

async function saveToolchainSettings() {
  const res = await apiPost('/api/settings', {
    vivadoPath: $('#set-vivado-path')?.value.trim() || '',
    vitisPath: $('#set-vitis-path')?.value.trim() || '',
    quartusPath: $('#set-quartus-path')?.value.trim() || '',
    modelsimPath: $('#set-modelsim-path')?.value.trim() || '',
    langMode: state.langMode,
  });
  const msg = $('#set-save-msg');
  if (msg) {
    msg.classList.remove('hidden');
    msg.textContent = `✅ 设置已保存！Vivado: ${res.vivadoValid ? '有效' : '无效'} | Vitis: ${res.vitisValid ? '有效' : '无效'} | Quartus: ${res.quartusValid ? '有效' : '无效'}`;
  }
  await loadSettingsAndToolchains();
}

// ---------------------------------------------------------------------------
// Project Files, Timing, Interactive Sim, Vivado & RTL Views
// ---------------------------------------------------------------------------

function classifyProjectFile(f, category) {
  const rel = String(f.rel || f.name || '').replace(/\\/g, '/');
  const ext = (rel.includes('.') ? rel.slice(rel.lastIndexOf('.')) : '').toLowerCase();
  if (category === 'sim') return { tag: '仿真激励', cls: 'sim', icon: '🧪' };
  if (ext === '.vhd' || ext === '.vhdl') return { tag: 'VHDL 源码', cls: 'vhdl', icon: '📄' };
  if (ext === '.sv') return { tag: 'SystemVerilog', cls: 'verilog', icon: '📄' };
  if (ext === '.xdc') return { tag: 'XDC 引脚约束', cls: 'constr', icon: '📌' };
  if (ext === '.qsf') return { tag: 'QSF 引脚约束', cls: 'constr', icon: '📌' };
  if (ext === '.csv') return { tag: '引脚映射表', cls: 'constr', icon: '📌' };
  return { tag: 'Verilog 源码', cls: 'verilog', icon: '📄' };
}

function highlightHdlCode(rawCode, filePath = '') {
  const text = String(rawCode || '');
  const ext = String(filePath || '').toLowerCase();
  const isVhdl = ext.endsWith('.vhd') || ext.endsWith('.vhdl');
  const isConstr = ext.endsWith('.xdc') || ext.endsWith('.qsf') || ext.endsWith('.tcl');

  // Tokenize safely in a single pass so HTML tags never get double-escaped
  const tokenRe = isVhdl
    ? /(--[^\n]*)|("(?:[^"\\]|\\.)*")|('[01xXzZuUwWlLhH\-]')|\b(entity|architecture|is|begin|end|port|generic|map|component|process|if|then|elsif|else|case|when|others|for|loop|generate|library|use|of|signal|variable|constant|type|subtype|array|function|procedure|return|downto|to|and|or|not|xor|nand|nor|null)\b|\b(std_logic_vector|std_logic|unsigned|signed|sfixed|ufixed|integer|natural|positive|character|string|boolean|in|out|inout|buffer)\b|\b(\d+(?:\.\d+)?)\b/gi
    : isConstr
      ? /(#[^\n]*)|("(?:[^"\\]|\\.)*")|\b(set_property|get_ports|get_nets|get_pins|get_cells|create_clock|set_input_delay|set_output_delay|set_false_path|set_location_assignment|set_instance_assignment|set_global_assignment|PACKAGE_PIN|IOSTANDARD)\b|\b(\d+(?:\.\d+)?)\b/gi
      : /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\]|\\.)*")|\b(\d+'[bBoOdDhH][0-9a-fA-FxXzZ_]+|\d+)\b|\b(module|endmodule|always|always_ff|always_comb|assign|initial|begin|end|if|else|case|casex|casez|endcase|default|for|while|generate|endgenerate|localparam|parameter|posedge|negedge|function|endfunction|task|endtask)\b|\b(input|output|inout|wire|reg|logic|integer|signed|unsigned)\b/g;

  let out = '';
  let lastIdx = 0;
  let m;
  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > lastIdx) {
      out += esc(text.slice(lastIdx, m.index));
    }
    const tok = m[0];
    if (m[1]) {
      out += `<span class="hl-cmt">${esc(tok)}</span>`;
    } else if (m[2]) {
      out += `<span class="hl-str">${esc(tok)}</span>`;
    } else if (isVhdl) {
      if (m[3] || m[6]) out += `<span class="hl-num">${esc(tok)}</span>`;
      else if (m[4]) out += `<span class="hl-kw">${esc(tok)}</span>`;
      else if (m[5]) out += `<span class="hl-type">${esc(tok)}</span>`;
      else out += esc(tok);
    } else if (isConstr) {
      if (m[3]) out += `<span class="hl-xdc">${esc(tok)}</span>`;
      else if (m[4]) out += `<span class="hl-num">${esc(tok)}</span>`;
      else out += esc(tok);
    } else {
      if (m[3]) out += `<span class="hl-num">${esc(tok)}</span>`;
      else if (m[4]) out += `<span class="hl-kw">${esc(tok)}</span>`;
      else if (m[5]) out += `<span class="hl-type">${esc(tok)}</span>`;
      else out += esc(tok);
    }
    lastIdx = tokenRe.lastIndex;
  }
  if (lastIdx < text.length) {
    out += esc(text.slice(lastIdx));
  }
  // Trailing newline ensures last empty line aligns with textarea
  return out + '\n';
}

function syncCodeEditorHighlight() {
  const editor = $('#file-editor');
  const hl = $('#code-highlight-layer');
  const gutter = $('#code-line-numbers');
  if (!editor || !hl || !gutter) return;
  const val = editor.value || '';
  hl.innerHTML = highlightHdlCode(val, state.editingFile || '');
  const lineCount = Math.max(1, val.split('\n').length);
  const nums = [];
  for (let i = 1; i <= lineCount; i++) nums.push(String(i));
  gutter.textContent = nums.join('\n');
  hl.scrollTop = editor.scrollTop;
  hl.scrollLeft = editor.scrollLeft;
  gutter.scrollTop = editor.scrollTop;
}

async function openFileInEditor(fileObj) {
  if (!fileObj?.path) return;
  const res = await apiGet(`/api/file?path=${encodeURIComponent(fileObj.path)}`);
  if (res.error) return;
  state.editingFile = res.path;
  if ($('#editor-path')) $('#editor-path').textContent = `📄 正在编辑: ${fileObj.rel || fileObj.name || res.path}`;
  if ($('#file-editor')) {
    $('#file-editor').value = res.content || '';
    $('#file-editor').scrollTop = 0;
    $('#file-editor').scrollLeft = 0;
  }
  syncCodeEditorHighlight();
  renderProjectFiles();
}

function renderProjectFiles() {
  const box = $('#proj-files-list');
  if (!box) return;
  box.innerHTML = '';

  const allFiles = [
    ...(state.analysis?.files?.rtlFiles || []).map((f) => ({ ...f, category: 'rtl' })),
    ...(state.analysis?.files?.xdcFiles || []).map((f) => ({ ...f, category: 'constr' })),
    ...(state.analysis?.files?.simFiles || []).map((f) => ({ ...f, category: 'sim' })),
  ];
  if ($('#proj-files-count')) $('#proj-files-count').textContent = `${allFiles.length} 个文件`;

  if (!allFiles.length) {
    box.innerHTML = '<div class="empty">暂无源码文件</div>';
    return;
  }

  // Group files by parent folder
  const folderMap = new Map();
  for (const f of allFiles) {
    const relNorm = String(f.rel || f.name || '').replace(/\\/g, '/');
    const lastSlash = relNorm.lastIndexOf('/');
    const folder = lastSlash >= 0 ? relNorm.slice(0, lastSlash) : '工程根目录 (Root)';
    const fileName = lastSlash >= 0 ? relNorm.slice(lastSlash + 1) : relNorm;
    if (!folderMap.has(folder)) folderMap.set(folder, []);
    folderMap.get(folder).push({ ...f, relNorm, fileName });
  }

  // Sort folders so Root comes first, then alphabetically
  const sortedFolders = [...folderMap.entries()].sort((a, b) => {
    if (a[0].startsWith('工程根目录')) return -1;
    if (b[0].startsWith('工程根目录')) return 1;
    return a[0].localeCompare(b[0]);
  });

  for (const [folderName, list] of sortedFolders) {
    const details = document.createElement('details');
    details.className = 'folder-group';
    details.open = true;
    const summary = document.createElement('summary');
    summary.className = 'folder-summary';
    summary.innerHTML = `<span>📂 ${esc(folderName)}</span><span class="pill" style="font-size:10px;">${list.length} 文件</span>`;
    details.appendChild(summary);

    const filesWrap = document.createElement('div');
    filesWrap.className = 'folder-files';
    for (const f of list) {
      const meta = classifyProjectFile(f, f.category);
      const isSelected = state.editingFile && state.editingFile.toLowerCase() === String(f.path || '').toLowerCase();
      const row = document.createElement('div');
      row.className = `tree-node${isSelected ? ' selected' : ''}`;
      row.innerHTML = `<span>${meta.icon} ${esc(f.fileName)}</span><span class="file-badge ${meta.cls}">${meta.tag}</span>`;
      row.addEventListener('click', () => openFileInEditor(f));
      filesWrap.appendChild(row);
    }
    details.appendChild(filesWrap);
    box.appendChild(details);
  }
}

function appendAiChatMessage(role, text, proposedCode = null) {
  const box = $('#code-ai-msgs');
  if (!box) return;
  const div = document.createElement('div');
  div.className = `ai-msg ${role === 'user' ? 'ai-msg-user' : 'ai-msg-bot'}`;
  // Lightweight safe markdown rendering (bold, inline code, headings)
  let html = esc(text)
    .replace(/^###\s+(.+)$/gm, '<strong style="color:#7dd3fc; font-size:12.5px;">$1</strong>')
    .replace(/^####\s+(.+)$/gm, '<strong style="color:#a5b4fc;">$1</strong>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong style="color:#ffffff;">$1</strong>')
    .replace(/`([^`]+)`/g, '<code style="background:rgba(56,189,248,0.16); color:#7dd3fc; padding:1px 4px; border-radius:4px;">$1</code>');
  div.innerHTML = html;

  if (proposedCode) {
    const bar = document.createElement('div');
    bar.className = 'ai-apply-bar';

    const btnApply = document.createElement('button');
    btnApply.type = 'button';
    btnApply.className = 'btn btn-sm btn-primary';
    btnApply.textContent = '✅ 一键应用到编辑器';
    btnApply.addEventListener('click', () => {
      if ($('#file-editor')) {
        $('#file-editor').value = proposedCode;
        syncCodeEditorHighlight();
      }
      btnApply.textContent = '✅ 已写入编辑器（记得点击保存）';
      btnApply.classList.add('is-running-active');
    });

    const btnSave = document.createElement('button');
    btnSave.type = 'button';
    btnSave.className = 'btn btn-sm btn-accent';
    btnSave.textContent = '💾 应用并立即保存重解析';
    btnSave.addEventListener('click', async () => {
      if ($('#file-editor')) {
        $('#file-editor').value = proposedCode;
        syncCodeEditorHighlight();
      }
      if (state.editingFile) {
        btnSave.textContent = '⏳ 保存中...';
        await apiPost('/api/file', { path: state.editingFile, content: proposedCode });
        await analyzeCurrentProject(true);
        btnSave.textContent = '✅ 已保存并同步工程';
      }
    });

    bar.appendChild(btnApply);
    bar.appendChild(btnSave);
    div.appendChild(bar);
  }

  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

async function sendCodeAiChat(customPrompt = '', mode = 'auto') {
  const inputEl = $('#code-ai-input');
  const prompt = (customPrompt || inputEl?.value || '').trim();
  const editor = $('#file-editor');
  const code = editor?.value || '';
  if (!code.trim()) {
    appendAiChatMessage('bot', '⚠️ 请先在上方文件夹树中点选一个 `.v` / `.vhd` / `.xdc` 源码文件，我才能为你讲解或修改代码！');
    return;
  }

  const label = prompt || (mode === 'explain' ? '请讲解当前打开的源码文件' : mode === 'diagnose' ? '请检查当前代码的潜在 Bug 和锁存器隐患' : '请为当前代码自动添加详细中文注释');
  appendAiChatMessage('user', label);
  if (!customPrompt && inputEl) inputEl.value = '';

  const selStart = editor?.selectionStart ?? 0;
  const selEnd = editor?.selectionEnd ?? 0;
  const selectedText = selEnd > selStart ? code.slice(selStart, selEnd) : '';

  const res = await apiPost('/api/ai/code_chat', {
    filePath: state.editingFile || '',
    code,
    selectedText,
    prompt: label,
    mode,
  });

  if (res.error) {
    appendAiChatMessage('bot', `❌ AI 旁路助手执行失败: ${res.error}`);
    return;
  }
  appendAiChatMessage('bot', res.reply || '已完成分析。', res.proposedCode || null);
}

function renderTimingInputConfigs() {
  const box = $('#timing-inputs-cfg');
  if (!box) return;
  box.innerHTML = '';
  const mod = state.analysis?.modules?.[state.selectedModule];
  if (!mod) return;

  const inputs = mod.ports.filter((p) => p.dir === 'input' && !/clk|clock/i.test(p.name));
  if (!inputs.length) {
    box.innerHTML = '<div class="empty" style="padding:8px 0;">当前模块无非时钟输入端口</div>';
    return;
  }

  for (const p of inputs) {
    const cur = state.timingInputConfigs[p.name] || {
      mode: /rst/i.test(p.name) ? 'pulse' : (p.width === '1' ? 'const' : 'bus_seq'),
      value: /rst_n/i.test(p.name) ? '0' : (p.width === '1' ? '1' : '0x55, 0xAA'),
      pulseAt: /rst/i.test(p.name) ? 0 : 4,
      pulseWidth: 2,
    };
    state.timingInputConfigs[p.name] = cur;

    const row = document.createElement('div');
    row.className = 'input-cfg-row';
    row.innerHTML = `
      <span class="input-cfg-name" title="${esc(p.name)}">${esc(p.name)}</span>
      <select class="cfg-mode">
        <option value="const" ${cur.mode === 'const' ? 'selected' : ''}>常值</option>
        <option value="pulse" ${cur.mode === 'pulse' ? 'selected' : ''}>脉冲</option>
        <option value="bus_seq" ${cur.mode === 'bus_seq' ? 'selected' : ''}>数据序列</option>
      </select>
      <input class="cfg-val" type="text" value="${esc(cur.value)}" placeholder="如 1 或 0x55" />
      <input class="cfg-at" type="number" value="${cur.pulseAt}" min="0" title="起始周期" />
    `;
    row.querySelector('.cfg-mode').addEventListener('change', (e) => {
      cur.mode = e.target.value;
      refreshTiming();
    });
    row.querySelector('.cfg-val').addEventListener('change', (e) => {
      cur.value = e.target.value;
      refreshTiming();
    });
    row.querySelector('.cfg-val').addEventListener('input', (e) => {
      cur.value = e.target.value;
    });
    row.querySelector('.cfg-at').addEventListener('change', (e) => {
      cur.pulseAt = Number(e.target.value) || 0;
      refreshTiming();
    });
    row.querySelector('.cfg-at').addEventListener('input', (e) => {
      cur.pulseAt = Number(e.target.value) || 0;
    });
    box.appendChild(row);
  }
}

async function refreshTiming() {
  const container = $('#wave-container');
  if (!state.currentProject || !state.selectedModule) {
    if (container) container.innerHTML = '<div class="empty">当前目录未解析到可生成时序图的 Verilog / VHDL 模块</div>';
    return;
  }
  const btn = $('#btn-gen-timing');
  if (btn) {
    btn.classList.remove('is-running-active');
    btn.classList.add('is-busy');
    btn.textContent = '⏳ 正在根据最新配置重算时序波形...';
  }
  const layer = $('#layer-mode')?.value || 'children';
  const cycles = Math.max(8, Math.min(500, Number($('#cycles-input')?.value) || 32));
  const freqVal = Number($('#timing-freq-val')?.value) || 100;
  const freqUnit = $('#timing-freq-unit')?.value || 'MHz';

  const res = await apiPost('/api/timing', {
    path: state.currentProject,
    module: state.selectedModule,
    layer,
    cycles,
    clockCfg: { freqVal, freqUnit },
    inputConfigs: state.timingInputConfigs,
  });
  state.lastTiming = res;
  state.timingGenCount = (state.timingGenCount || 0) + 1;
  if (res.periodNs && $('#timing-period-badge')) {
    const pStr = res.periodNs >= 1e6 ? `${(res.periodNs / 1e6).toFixed(2)} ms` : res.periodNs >= 1e3 ? `${(res.periodNs / 1e3).toFixed(2)} us` : `${Number(res.periodNs.toFixed(2))} ns`;
    $('#timing-period-badge').textContent = `${freqVal} ${freqUnit} (${pStr}/拍)`;
  }

  if (btn) {
    btn.classList.remove('is-busy');
    btn.classList.add('is-running-active');
    btn.textContent = `🟢 已更新 (#${state.timingGenCount} · ${state.selectedModule} · ${freqVal}${freqUnit} · ${res.cycles || cycles}拍 · 触发#${res.triggerCycle ?? 3})`;
  }

  if (!container) return;
  if (res.error || !res.wavedrom) {
    container.innerHTML = `<div class="empty">${res.error || '无法生成时序图'}</div>`;
    return;
  }
  container.innerHTML = renderWaveDromSvg(res.wavedrom, res.cycles || cycles, res.periodNs || 10);
  container.classList.add('is-busy');
  setTimeout(() => container.classList.remove('is-busy'), 450);
}

function stopAutoRunSim() {
  if (state.simAutoTimer) {
    clearInterval(state.simAutoTimer);
    state.simAutoTimer = null;
  }
  const autoBtn = $('#btn-sim-autorun');
  if (autoBtn) {
    autoBtn.classList.remove('is-autorun-active');
    autoBtn.textContent = '🔄 连续自动运行';
  }
}

async function toggleAutoRunSim() {
  if (state.simAutoTimer) {
    stopAutoRunSim();
    return;
  }
  if (!state.simRunning) {
    await startInteractiveSim();
  }
  const autoBtn = $('#btn-sim-autorun');
  if (autoBtn) {
    autoBtn.classList.add('is-autorun-active');
    autoBtn.textContent = '⏸ 正在连续运行中... (点击暂停)';
  }
  state.simAutoTimer = setInterval(async () => {
    if (!state.simRunning) {
      stopAutoRunSim();
      return;
    }
    await stepSim(20, '', null, true);
  }, 260);
}

async function startInteractiveSim() {
  if (!state.currentProject) return;
  stopAutoRunSim();
  const startBtn = $('#btn-sim-start');
  if (startBtn) {
    startBtn.classList.remove('is-running-active');
    startBtn.classList.add('is-busy');
    startBtn.textContent = '⏳ 正在启动仿真...';
  }
  const infoBar = $('#sim-cursor-info');
  if (infoBar) {
    infoBar.classList.remove('active-green');
    infoBar.textContent = '⏳ 正在编译 RTL 并运行初始分层仿真激励...';
  }

  const fast = $('#sim-param-fast')?.checked ?? true;
  const paramOverrides = fast ? {
    uart_rx: { CLK_FREQ: 1000, UART_BPS: 100 },
    uart_tx: { CLK_FREQ: 1000, UART_BPS: 100 },
    twinkle_led: { CNT_MAX: 20 },
    breath_led: { CNT_US_MAX: 2, CNT_MS_MAX: 4, CNT_2S_MAX: 10 },
  } : {};

  const topModule = $('#sim-top-select')?.value || state.selectedModule || state.analysis?.topModules?.[0];
  const layerMode = $('#sim-layer-mode')?.value || 'children';

  const res = await apiPost('/api/sim/start', {
    path: state.currentProject,
    module: topModule,
    layerMode,
    paramOverrides,
  });
  if (res.error) {
    if (startBtn) {
      startBtn.classList.remove('is-busy');
      startBtn.textContent = '❌ 启动失败 (点击重试)';
    }
    if (infoBar) infoBar.textContent = `启动失败: ${res.error}`;
    return;
  }
  state.simRunning = true;
  state.simCatalog = res.catalog || [];
  state.watchedSignals = (res.waveform?.series || []).map((s) => s.path);
  state.simCursorIdx = null;
  renderSimCatalog();
  updateSimWaveform(res.waveform);

  const layerCount = new Set((res.waveform?.series || []).map((s) => s.layerGroup)).size;
  if (infoBar) {
    infoBar.classList.add('active-green');
    infoBar.textContent = `🟢 分层仿真已就绪：共展开 ${layerCount} 个逻辑层 / ${(res.waveform?.series || []).length} 条信号 · 当前第 ${res.waveform?.cycle || 0} 拍 (${(res.waveform?.cycle || 0) * 10} ns)`;
  }
}

async function switchSimLayerMode() {
  if (!state.simRunning) {
    await startInteractiveSim();
    return;
  }
  const layerMode = $('#sim-layer-mode')?.value || 'children';
  const res = await apiPost('/api/sim/layer', {
    layerMode,
    window: 160,
  });
  if (res.error) return;
  state.watchedSignals = res.watchedSignals || (res.waveform?.series || []).map((s) => s.path);
  renderSimCatalog();
  updateSimWaveform(res.waveform);
  const layerCount = new Set((res.waveform?.series || []).map((s) => s.layerGroup)).size;
  if ($('#sim-cursor-info')) {
    $('#sim-cursor-info').classList.add('active-green');
    $('#sim-cursor-info').textContent = `🟢 已切换分层显示范围：当前共显示 ${layerCount} 个层级分组 / ${(res.waveform?.series || []).length} 条信号 (第 ${res.waveform?.cycle || 0} 拍)`;
  }
}

async function stepSim(cycles, stopExpr = '', triggerBtn = null, isAuto = false) {
  if (!state.simRunning) await startInteractiveSim();
  if (triggerBtn) {
    triggerBtn.classList.add('is-busy');
    triggerBtn.textContent = `⏳ +${cycles}拍...`;
  }
  const res = await apiPost('/api/sim/step', {
    cycles,
    stopExpr,
    signals: state.watchedSignals,
    layerMode: $('#sim-layer-mode')?.value || 'children',
    window: 160,
  });
  if (triggerBtn) {
    triggerBtn.classList.remove('is-busy');
    triggerBtn.classList.add('is-running-active');
    triggerBtn.textContent = `✅ +${cycles}拍 (第${res.waveform?.cycle || 0}拍)`;
    setTimeout(() => {
      triggerBtn.classList.remove('is-running-active');
      triggerBtn.textContent = `+${cycles} 拍`;
    }, 900);
  }
  if (res.error) {
    if ($('#sim-cursor-info')) $('#sim-cursor-info').textContent = `仿真错误: ${res.error}`;
    return;
  }
  updateSimWaveform(res.waveform);
  const infoBar = $('#sim-cursor-info');
  if (infoBar) {
    infoBar.classList.add('active-green');
    if (res.stoppedByCondition) {
      stopAutoRunSim();
      infoBar.textContent = `🎯 命中条件断点! 已精准停在第 ${res.cycle} 拍 (${res.cycle * 10} ns)`;
    } else {
      infoBar.textContent = `🟢 ${isAuto ? '正在连续自动仿真' : `已推进 +${cycles} 拍`} → 当前第 ${res.waveform?.cycle || 0} 拍 (${(res.waveform?.cycle || 0) * 10} ns)`;
    }
  }
}

async function refreshSimWindow(fromIndex) {
  if (!state.simRunning) return;
  const q = `signals=${encodeURIComponent(state.watchedSignals.join(','))}&from=${fromIndex}&limit=160`;
  const wf = await apiGet(`/api/sim/waveform?${q}`);
  updateSimWaveform(wf);
}

function updateSimWaveform(wf) {
  if (!wf) return;
  state.simWaveform = wf;
  if ($('#sim-cycle-badge')) {
    const layerCount = new Set((wf.series || []).map((s) => s.layerGroup)).size || 1;
    $('#sim-cycle-badge').textContent = `🟢 ${layerCount}层 · 第 ${wf.cycle} 拍 (${wf.cycle * 10} ns)`;
    $('#sim-cycle-badge').className = 'pill ok';
  }
  const startBtn = $('#btn-sim-start');
  if (startBtn) {
    startBtn.classList.remove('is-busy');
    startBtn.classList.add('is-running-active');
    startBtn.textContent = `🟢 仿真运行中 · 第 ${wf.cycle} 拍 (点击重置)`;
  }
  const slider = $('#sim-scroll');
  if (slider) {
    slider.max = String(Math.max(0, (wf.totalSamples || 0) - 160));
    slider.value = String(wf.fromIndex || 0);
  }
  renderSimInputs(wf.inputs || {});
  renderSimSvg(wf);
}

function renderSimInputs(inputs) {
  const box = $('#sim-inputs');
  if (!box) return;
  box.innerHTML = '';
  for (const [name, val] of Object.entries(inputs)) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `sig-chip${val !== '0' ? ' high' : ''}`;
    chip.textContent = `${name} = ${val}`;
    chip.title = '点击翻转高低电平 (0/1)';
    chip.addEventListener('click', async () => {
      const next = val === '0' ? '1' : '0';
      const res = await apiPost('/api/sim/input', { signal: name, value: next, signals: state.watchedSignals });
      if (res.waveform) updateSimWaveform(res.waveform);
    });
    box.appendChild(chip);
  }
}

function renderSimCatalog() {
  const box = $('#sim-catalog');
  if (!box) return;
  box.innerHTML = '';
  for (const mod of state.simCatalog) {
    const grp = document.createElement('div');
    grp.className = 'cat-group';
    const layerTag = mod.depth === 0 ? '【L0 顶层模块】' : mod.isPeerModule ? '【L2 工程关联模块】' : `【L${mod.depth || 1} 子模块层】`;
    grp.innerHTML = `<div class="cat-title">${esc(layerTag)} ${esc(mod.relPath || mod.hierPath)} (${esc(mod.module)})</div>`;
    for (const sig of mod.signals) {
      const lbl = document.createElement('label');
      lbl.className = 'cat-sig';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.style.width = 'auto';
      cb.checked = state.watchedSignals.includes(sig.path);
      cb.addEventListener('change', async () => {
        if (cb.checked && !state.watchedSignals.includes(sig.path)) state.watchedSignals.push(sig.path);
        else if (!cb.checked) state.watchedSignals = state.watchedSignals.filter((p) => p !== sig.path);
        await refreshSimWindow(Number($('#sim-scroll')?.value) || 0);
      });
      lbl.appendChild(cb);
      lbl.appendChild(document.createTextNode(`${sig.name}${sig.width > 1 ? `[${sig.width - 1}:0]` : ''}`));
      grp.appendChild(lbl);
    }
    box.appendChild(grp);
  }
}

function formatVal(valStr, width, radix, enumLabels = null) {
  const v = BigInt(valStr || '0');
  if (Array.isArray(enumLabels) && enumLabels.length > 0) {
    const idx = Number(v);
    if (idx >= 0 && idx < enumLabels.length) return enumLabels[idx];
  }
  if (width === 1) return v.toString();
  if (radix === 'dec') return v.toString(10);
  if (radix === 'bin') return '0b' + v.toString(2).padStart(Math.min(width, 8), '0');
  return '0x' + v.toString(16).toUpperCase();
}

function renderSimSvg(wf) {
  const box = $('#sim-wave-box');
  if (!box) return;
  const series = wf.series || [];
  const cycles = wf.cycles || [];
  if (!cycles.length || !series.length) {
    box.innerHTML = '<div class="empty">暂无波形数据</div>';
    return;
  }

  // Group series into hierarchical layers (matching Layered Timing Diagram Studio)
  const groupBuckets = new Map();
  for (const s of series) {
    const gTitle = s.layerGroup || `【L0 顶层模块】 ${s.moduleName || ''}`;
    if (!groupBuckets.has(gTitle)) {
      groupBuckets.set(gTitle, {
        title: gTitle,
        depth: s.depth ?? 0,
        order: s.layerOrder ?? 1,
        items: [],
      });
    }
    groupBuckets.get(gTitle).items.push(s);
  }

  const sortedGroups = [...groupBuckets.values()].sort((a, b) => a.order - b.order);
  const rows = [];
  for (const grp of sortedGroups) {
    rows.push({ type: 'group', title: grp.title, depth: grp.depth, count: grp.items.length });
    for (const sig of grp.items) {
      rows.push({ type: 'sig', ...sig });
    }
  }

  const labelW = 186;
  const stepW = state.simStepW;
  const rowH = 25;
  const headerH = 26;
  const width = labelW + cycles.length * stepW + 18;
  const height = headerH + rows.length * rowH + 12;
  const radix = $('#sim-radix')?.value || 'hex';
  const busColors = ['#0ea5e9', '#8b5cf6', '#10b981', '#f59e0b'];

  let svg = `<svg id="sim-svg" xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" style="font-family: ui-monospace, Consolas, monospace; background:#070c16; border-radius:8px; cursor:crosshair;">`;
  for (let i = 0; i < cycles.length; i += Math.max(1, Math.floor(40 / stepW))) {
    const x = labelW + i * stepW;
    svg += `<line x1="${x}" y1="${headerH}" x2="${x}" y2="${height}" stroke="#172033" />`;
    svg += `<text x="${x + 2}" y="16" fill="#94a3b8" font-size="9">#${cycles[i]}</text>`;
  }

  rows.forEach((r, rIdx) => {
    const yTop = headerH + rIdx * rowH;
    const yHi = yTop + 4;
    const yMid = yTop + 12.5;
    const yLo = yTop + 21;

    if (r.type === 'group') {
      const bg = r.depth === 0 ? '#162033' : r.depth === 1 ? '#1e1b4b' : '#0f292e';
      const border = r.depth === 0 ? '#1e3a5f' : r.depth === 1 ? '#3730a3' : '#115e59';
      const fg = r.depth === 0 ? '#38bdf8' : r.depth === 1 ? '#a78bfa' : '#34d399';
      svg += `<rect x="4" y="${yTop + 2}" width="${width - 8}" height="${rowH - 4}" rx="4" fill="${bg}" stroke="${border}" stroke-width="0.8"/>`;
      svg += `<text x="12" y="${yMid + 4}" fill="${fg}" font-size="10.5" font-weight="600">▾ ${esc(r.title)} (${r.count} 通道)</text>`;
      return;
    }

    const s = r;
    const dirTag = s.dir === 'input' ? 'IN ' : s.dir === 'output' ? 'OUT' : s.dir === 'inout' ? 'IO ' : (s.enumLabels ? 'FSM' : 'REG');
    const dirCol = s.dir === 'input' ? '#38bdf8' : s.dir === 'output' ? '#34d399' : s.enumLabels ? '#f59e0b' : '#94a3b8';
    const shortName = s.shortName || s.label.split('.').pop();
    const dispLabel = `${shortName}${s.width > 1 && !s.enumLabels ? `[${s.width - 1}:0]` : ''}`;

    svg += `<text x="8" y="${yMid + 3.5}" fill="${dirCol}" font-size="8.5" font-weight="700">[${dirTag}]</text>`;
    svg += `<text x="${labelW - 6}" y="${yMid + 3.5}" fill="#e2e8f0" font-size="10" text-anchor="end">${esc(dispLabel)}</text>`;

    const isClkSig = /(^|_|\.)(sys_clk|clk)/i.test(s.label);
    if (isClkSig && s.width === 1) {
      let clkPath = '';
      const isNeg = /clk_n/i.test(s.label);
      for (let i = 0; i < s.samples.length; i++) {
        const x = labelW + i * stepW;
        const xm = x + stepW / 2;
        const y1 = isNeg ? yHi : yLo;
        const y2 = isNeg ? yLo : yHi;
        clkPath += `M${x},${y1} L${x},${y2} L${xm},${y2} L${xm},${y1} L${x + stepW},${y1} `;
      }
      svg += `<path d="${clkPath}" fill="none" stroke="#22d3ee" stroke-width="1.3" />`;
    } else if (s.width === 1) {
      let path = '';
      for (let i = 0; i < s.samples.length; i++) {
        const x = labelW + i * stepW;
        const y = s.samples[i] === '1' ? yHi : yLo;
        if (i === 0) path += `M${x},${y} `;
        else if ((s.samples[i - 1] === '1' ? yHi : yLo) !== y) path += `L${x},${y} `;
        path += `L${x + stepW},${y} `;
      }
      const lineStroke = s.dir === 'input' ? '#38bdf8' : '#34d399';
      svg += `<path d="${path}" fill="none" stroke="${lineStroke}" stroke-width="1.4" />`;
    } else {
      let i = 0;
      let segIdx = 0;
      while (i < s.samples.length) {
        let j = i + 1;
        while (j < s.samples.length && s.samples[j] === s.samples[i]) j++;
        const x = labelW + i * stepW;
        const w = (j - i) * stepW;
        const skew = Math.min(3, w / 4);
        const pts = `${x},${yMid} ${x + skew},${yHi} ${x + w - skew},${yHi} ${x + w},${yMid} ${x + w - skew},${yLo} ${x + skew},${yLo}`;
        const polyCol = s.enumLabels ? busColors[segIdx % busColors.length] : (s.depth > 0 ? '#8b5cf6' : '#0ea5e9');
        segIdx++;
        svg += `<polygon points="${pts}" fill="${polyCol}" fill-opacity="0.20" stroke="${polyCol}" stroke-width="1.25" />`;
        if (w >= 26) {
          svg += `<text x="${x + w / 2}" y="${yMid + 3}" fill="#f8fafc" font-size="9" text-anchor="middle">${esc(formatVal(s.samples[i], s.width, radix, s.enumLabels))}</text>`;
        }
        i = j;
      }
    }
  });

  if (state.simCursorIdx !== null && state.simCursorIdx < cycles.length) {
    const cx = labelW + state.simCursorIdx * stepW + stepW / 2;
    svg += `<line x1="${cx}" y1="0" x2="${cx}" y2="${height}" stroke="#f59e0b" stroke-width="1.5" />`;
  }
  svg += `</svg>`;
  box.innerHTML = svg;

  const svgEl = $('#sim-svg');
  svgEl?.addEventListener('click', (ev) => {
    const rect = svgEl.getBoundingClientRect();
    const x = ev.clientX - rect.left - labelW;
    if (x < 0) return;
    const idx = Math.max(0, Math.min(cycles.length - 1, Math.floor(x / stepW)));
    state.simCursorIdx = idx;
    const vals = series.slice(0, 6).map((s) => `${s.label.split('.').pop()}=${formatVal(s.samples[idx], s.width, radix, s.enumLabels)}`).join(' | ');
    if ($('#sim-cursor-info')) $('#sim-cursor-info').textContent = `光标测量: 第 ${cycles[idx]} 拍 (${wf.timesNs[idx]} ns) — ${vals}`;
    renderSimSvg(wf);
  });
}

function renderHierarchy() {
  const box = $('#hierarchy-tree');
  if (!box) return;
  box.innerHTML = '';
  const roots = state.analysis?.hierarchy || [];
  if (!roots.length) {
    box.innerHTML = '<div class="empty">未解析到 Verilog 模块</div>';
    return;
  }

  function renderNode(node, indent) {
    const row = document.createElement('div');
    row.className = `tree-node${node.module === state.selectedModule ? ' selected' : ''}`;
    row.style.paddingLeft = `${8 + indent * 14}px`;
    const label = node.instance === node.module ? node.module : `${node.instance} : ${node.module}`;
    const metaText = node.resolved
      ? biText(`${node.portCount}引脚${node.hasFsm ? '·状态机' : ''}`, `${node.portCount}p${node.hasFsm ? '·FSM' : ''}`)
      : biText('原语/外部', 'Primitive');
    row.innerHTML = `<span>${node.children.length ? '▾' : '•'} ${label}</span><span class="tree-meta">${esc(metaText)}</span>`;
    row.addEventListener('click', async () => {
      state.selectedModule = node.module;
      state.timingInputConfigs = {};
      renderHierarchy();
      renderTimingInputConfigs();
      renderRtlAndXdc();
      await refreshTiming();
    });
    box.appendChild(row);
    for (const ch of node.children || []) renderNode(ch, indent + 1);
  }

  for (const r of roots) renderNode(r, 0);
}

function renderRtlAndXdc() {
  const mod = state.analysis?.modules?.[state.selectedModule];
  if ($('#rtl-mod-title')) {
    $('#rtl-mod-title').textContent = mod ? `当前模块: ${mod.name} (${mod.file})` : biText('未选中模块', 'No Module Selected');
  }

  const fsmBox = $('#fsm-badges');
  if (fsmBox) {
    fsmBox.innerHTML = '';
    if (mod?.stateNames?.length) {
      for (const s of mod.stateNames) {
        const span = document.createElement('span');
        span.className = 'pill';
        span.textContent = `状态: ${s}`;
        fsmBox.appendChild(span);
      }
    }
  }

  const dirLabels = {
    input: { zh: '输入', en: 'input' },
    output: { zh: '输出', en: 'output' },
    inout: { zh: '双向', en: 'inout' },
  };

  const ptBody = $('#ports-table tbody');
  if (ptBody) {
    ptBody.innerHTML = '';
    for (const p of mod?.ports || []) {
      const d = dirLabels[p.dir] || { zh: p.dir, en: p.dir };
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${esc(p.name)}</td><td>${formatBilingualHtml(d.zh, d.en)}</td><td>${esc(p.width === '1' ? biText('1位 (单线)', '1-bit') : p.width)}</td>`;
      ptBody.appendChild(tr);
    }
  }

  const xdc = state.analysis?.constraints || [];
  if ($('#xdc-count')) $('#xdc-count').textContent = `${xdc.length} 条引脚`;
  const xBody = $('#xdc-table tbody');
  if (xBody) {
    xBody.innerHTML = '';
    for (const c of xdc) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${esc(c.port)}</td><td>${esc(c.pin)}</td><td>${esc(c.iostandard)}</td>`;
      xBody.appendChild(tr);
    }
  }
}

function formatTickTime(ns) {
  if (ns >= 1e6) return `${Number((ns / 1e6).toFixed(1))}ms`;
  if (ns >= 1e3) return `${Number((ns / 1e3).toFixed(1))}us`;
  return `${Number(ns.toFixed(1))}ns`;
}

function renderWaveDromSvg(wd, cycles, periodNs = 10) {
  const labelW = 166;
  const stepW = 26;
  const rowH = 26;
  const headerH = 36;
  const footerH = 22;

  const rows = [];
  function flatten(items, groupName = null) {
    if (groupName) rows.push({ type: 'group', name: groupName });
    for (const it of items) {
      if (Array.isArray(it)) flatten(it.slice(1), it[0]);
      else if (it && typeof it === 'object') rows.push({ type: 'sig', ...it });
    }
  }
  flatten(wd.signal || []);

  const width = labelW + cycles * stepW + 20;
  const height = headerH + rows.length * rowH + footerH;
  const busColors = ['#0ea5e9', '#8b5cf6', '#10b981', '#f59e0b'];

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="font-family: ui-monospace, Consolas, monospace; background:#070c16; border-radius:8px;">`;
  svg += `<text x="12" y="15" fill="#e2e8f0" font-size="11" font-weight="600">${esc(wd.head?.text || '')}</text>`;

  for (let c = 0; c <= cycles; c++) {
    const x = labelW + c * stepW;
    svg += `<line x1="${x}" y1="${headerH}" x2="${x}" y2="${height - footerH}" stroke="#1e293b" stroke-dasharray="2,2"/>`;
    if (c < cycles && c % 2 === 0) {
      svg += `<text x="${x + stepW / 2}" y="${headerH - 12}" fill="#94a3b8" font-size="8.5" text-anchor="middle">#${c}</text>`;
      svg += `<text x="${x + stepW / 2}" y="${headerH - 3}" fill="#38bdf8" font-size="8" text-anchor="middle">${formatTickTime(c * periodNs)}</text>`;
    }
  }

  rows.forEach((r, idx) => {
    const yTop = headerH + idx * rowH;
    const yHi = yTop + 5;
    const yMid = yTop + 13;
    const yLo = yTop + 21;

    if (r.type === 'group') {
      svg += `<rect x="4" y="${yTop + 2}" width="${width - 8}" height="${rowH - 4}" rx="4" fill="#162033"/>`;
      svg += `<text x="12" y="${yMid + 4}" fill="#38bdf8" font-size="11" font-weight="600">${esc(r.name)}</text>`;
      return;
    }

    svg += `<text x="${labelW - 8}" y="${yMid + 4}" fill="#cbd5e1" font-size="10.5" text-anchor="end">${esc(r.name || '')}</text>`;
    const wave = r.wave || '';
    const data = r.data || [];
    let dataIdx = 0;
    let prev = '0';
    let path = '';
    const x0 = labelW;

    for (let c = 0; c < cycles; c++) {
      const ch = wave[c] || '.';
      const cur = ch === '.' ? prev : ch;
      const x = x0 + c * stepW;

      if (cur === 'p' || cur === 'P') {
        const xm = x + stepW / 2;
        path += `M${x},${yLo} L${x},${yHi} L${xm},${yHi} L${xm},${yLo} L${x + stepW},${yLo} `;
        prev = 'p';
      } else if (cur === '1' || cur === 'h') {
        if (c === 0) path += `M${x},${yHi} `;
        else if (prev === '0' || prev === 'l') path += `L${x},${yHi} `;
        path += `L${x + stepW},${yHi} `;
        prev = '1';
      } else if (cur === '0' || cur === 'l') {
        if (c === 0) path += `M${x},${yLo} `;
        else if (prev === '1' || prev === 'h') path += `L${x},${yLo} `;
        path += `L${x + stepW},${yLo} `;
        prev = '0';
      } else if (cur === 'x') {
        svg += `<rect x="${x}" y="${yHi}" width="${stepW}" height="${yLo - yHi}" fill="#334155" opacity="0.55"/>`;
        prev = 'x';
      } else if (cur === '=' || /[2-9]/.test(cur)) {
        let span = 1;
        while (c + span < cycles && (wave[c + span] === '.' || !wave[c + span])) span++;
        const w = span * stepW;
        const col = busColors[dataIdx % busColors.length];
        const label = data[dataIdx++] ?? '';
        const skew = 4;
        const pts = `${x},${yMid} ${x + skew},${yHi} ${x + w - skew},${yHi} ${x + w},${yMid} ${x + w - skew},${yLo} ${x + skew},${yLo}`;
        svg += `<polygon points="${pts}" fill="${col}" fill-opacity="0.22" stroke="${col}" stroke-width="1.4"/>`;
        svg += `<text x="${x + w / 2}" y="${yMid + 4}" fill="#f8fafc" font-size="9.5" text-anchor="middle">${esc(String(label).slice(0, 10))}</text>`;
        c += span - 1;
        prev = '=';
      }
    }

    if (path) {
      const stroke = (r.wave || '').startsWith('p') ? '#22d3ee' : '#34d399';
      svg += `<path d="${path}" fill="none" stroke="${stroke}" stroke-width="1.5"/>`;
    }
  });

  svg += `<text x="12" y="${height - 6}" fill="#64748b" font-size="10">${esc(wd.foot?.text || '')}</text>`;
  svg += `</svg>`;
  return svg;
}

let activeVivadoCard = null;
let lastRawVivadoLogs = [];
let lastTranslatedLogPairs = [];

const VIVADO_SUBSYSTEM_MAP = {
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

const VIVADO_UTIL_SITE_NAMES = {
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

const VIVADO_CMD_ZH = {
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

const VIVADO_RUN_STATUS_ZH = {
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

function translateVivadoSubsystemTag(tag) {
  const clean = String(tag || '').trim();
  if (!clean) return 'Vivado';
  for (const [prefix, zh] of Object.entries(VIVADO_SUBSYSTEM_MAP)) {
    if (clean.toLowerCase().startsWith(prefix.toLowerCase())) {
      return `${zh} ${clean}`;
    }
  }
  return clean;
}

function translateEdaEnglishBody(text) {
  const s = String(text || '').trim();
  if (!s) return '';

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
  return changed ? out : `中文说明: ${s}`;
}

function describeTclCommandZh(cmdStr) {
  const c = String(cmdStr || '').trim();
  if (!c) return null;
  if (/open_project/i.test(c) && /create_project/i.test(c)) {
    return '打开或自动重建兼容当前 Vivado 版本的工程并添加源码与 XDC 约束';
  }
  if (/^open_project\s+(.+)/i.test(c)) return `打开 Vivado 工程文件: ${RegExp.$1}`;
  if (/^create_project\s+(.+)/i.test(c)) return `创建新 Vivado 工程: ${RegExp.$1}`;
  if (/launch_runs\s+synth_1/i.test(c)) return '重置并启动逻辑综合任务 (synth_1)，等待综合完成';
  if (/launch_runs\s+impl_1.*write_bitstream/i.test(c)) return '启动布局布线 (impl_1) 并生成 .bit 比特流文件';
  if (/report_timing_summary/i.test(c)) return '打开设计网表并生成静态时序分析报告 (report_timing_summary)';
  if (/report_utilization/i.test(c)) return '打开设计网表并生成芯片硬件资源占用报告 (report_utilization)';
  if (/open_hw_manager|program_hw_devices/i.test(c)) return '连接 JTAG 硬件管理器 (hw_server) 并将 .bit 比特流烧录至 FPGA';
  if (/launch_simulation/i.test(c)) return '启动 Vivado XSim 行为级仿真';
  if (/^get_clocks/i.test(c)) return '查询当前设计中的所有时钟域对象 (get_clocks)';
  if (/^get_ports/i.test(c)) return '查询当前顶层模块的所有物理引脚端口 (get_ports)';
  if (/^get_runs/i.test(c)) return '查询当前工程的综合与实现任务列表 (get_runs)';
  if (/^get_nets/i.test(c)) return '查询当前网表中的内部信号连线 (get_nets)';
  if (/^get_cells/i.test(c)) return '查询当前网表中的硬件逻辑单元实例 (get_cells)';
  if (/^report_drc/i.test(c)) return '执行设计规则检查 (report_drc)';
  if (/^report_power/i.test(c)) return '执行芯片功耗评估报告 (report_power)';
  return `执行 Tcl 命令: ${c}`;
}

function translateEdaLogLine(line) {
  const s = String(line || '').trim();
  if (!s) return null;
  if (/^[+\-=*_|.\s]{4,}$/.test(s)) return null;
  if (/^[💡⚠️❌✅🚀⏳📊⏱️📌🔨📄▶]/.test(s)) return null;

  if (s.startsWith('vivado%')) {
    return `▶ [执行 Tcl 指令] ${describeTclCommandZh(s.slice(7).trim())}`;
  }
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

  if (/^SYNTH_STATUS=(.*)/i.test(s)) {
    const val = RegExp.$1.trim();
    return `📊 [综合任务状态] synth_1 当前状态: ${VIVADO_RUN_STATUS_ZH[val.toLowerCase()] || val}`;
  }
  if (/^SYNTH_PROGRESS=(.*)/i.test(s)) {
    return `📊 [综合任务进度] synth_1 完成度: ${RegExp.$1.trim()}`;
  }
  if (/^IMPL_STATUS=(.*)/i.test(s)) {
    const val = RegExp.$1.trim();
    return `📊 [布局布线与比特流状态] impl_1 当前状态: ${VIVADO_RUN_STATUS_ZH[val.toLowerCase()] || val}`;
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

  const timeMatch = /^(?:([a-zA-Z0-9_]+):\s*)?Time\s*\(s\):\s*cpu\s*=\s*([0-9:.]+)\s*;\s*elapsed\s*=\s*([0-9:.]+)(?:\s*\.\s*Memory\s*\(MB\):\s*peak\s*=\s*([0-9.]+)\s*;\s*gain\s*=\s*([0-9.\-+]+))?/i.exec(s);
  if (timeMatch) {
    const cmdKey = (timeMatch[1] || '').toLowerCase();
    const cmdZh = VIVADO_CMD_ZH[cmdKey] || timeMatch[1] || '当前步骤';
    return `⏱️ [耗时与内存统计] ${cmdZh} 执行完毕 —— CPU耗时: ${timeMatch[2]} | 实际耗时: ${timeMatch[3]}${timeMatch[4] ? ` | 峰值内存: ${timeMatch[4]} MB (增量: ${timeMatch[5]} MB)` : ''}`;
  }

  if (/^Scanning sources\.\.\./i.test(s)) return `⏳ [扫描设计源码] 正在扫描并分析工程中的 RTL 源码文件结构...`;
  if (/^Finished scanning sources/i.test(s)) return `✅ [源码扫描完成] 工程 RTL 源码文件扫描与依赖分析完毕`;
  if (/^Parsing XDC File\s*\[([^\]]+)\]/i.test(s)) return `📄 [读取约束] 正在解析 XDC 物理引脚与时序约束文件: ${RegExp.$1}`;
  if (/^Finished Parsing XDC File\s*\[([^\]]+)\]/i.test(s)) return `✅ [约束解析完成] XDC 约束文件已生效: ${RegExp.$1}`;
  if (/^\[([^\]]+)\]\s*Launched\s+([a-zA-Z0-9_]+)\.\.\./i.test(s)) return `🚀 [编译任务已启动] 已在后台启动 ${RegExp.$2} 任务 (时间: ${RegExp.$1})`;
  if (/^Run output will be captured here:\s*(.*)/i.test(s)) return `📄 [详细编译日志路径] 后台编译完整日志文件位于: ${RegExp.$1}`;
  if (/^\[([^\]]+)\]\s*Waiting for\s+([a-zA-Z0-9_]+)\s+to finish\.\.\./i.test(s)) return `⏳ [等待编译完成] 正在等待 ${RegExp.$2} 执行完毕 (开始等待于: ${RegExp.$1})...`;
  if (/^\[([^\]]+)\]\s*([a-zA-Z0-9_]+)\s+finished/i.test(s)) return `✅ [阶段执行完成] 任务 ${RegExp.$2} 已执行结束 (完成时间: ${RegExp.$1})`;
  if (/^Design is defaulting to impl run constrset:\s*(.*)/i.test(s)) return `💡 [默认约束集] 设计默认绑定实现约束集: ${RegExp.$1}`;
  if (/^Design is defaulting to synth run part:\s*(.*)/i.test(s)) return `💡 [默认目标器件] 设计默认使用综合芯片型号: ${RegExp.$1}`;
  if (/^Netlist sorting complete\./i.test(s)) return `💡 [网表拓扑整理] 设计内部网表连接排序已完成`;
  if (/^Command:\s*([a-zA-Z0-9_]+)\s*(.*)/i.test(s)) {
    const cmd = RegExp.$1;
    const args = RegExp.$2;
    return `▶ [正在执行核心阶段] ${VIVADO_CMD_ZH[cmd.toLowerCase()] || cmd} ${args ? `(参数: ${args})` : ''}`;
  }
  if (/^Starting\s+([a-zA-Z0-9_]+)$/i.test(s)) {
    const cmd = RegExp.$1;
    return `🚀 [阶段开始] 正在启动 ${VIVADO_CMD_ZH[cmd.toLowerCase()] || cmd}...`;
  }
  if (/^([a-zA-Z0-9_]+)\s+completed successfully$/i.test(s)) {
    const cmd = RegExp.$1;
    return `✅ [阶段成功] ${VIVADO_CMD_ZH[cmd.toLowerCase()] || cmd} 已成功完成！`;
  }
  if (/^(\d+)\s+Infos?,\s*(\d+)\s+Warnings?,\s*(\d+)\s+Critical Warnings?\s+and\s+(\d+)\s+Errors?\s+encountered\.?/i.test(s)) {
    const [, inf, warn, cwarn, err] = /^(\d+)\s+Infos?,\s*(\d+)\s+Warnings?,\s*(\d+)\s+Critical Warnings?\s+and\s+(\d+)\s+Errors?\s+encountered\.?/i.exec(s);
    const icon = Number(err) > 0 ? '❌' : (Number(cwarn) > 0 ? '⚠️' : '✅');
    return `${icon} [消息统计汇总] 共计 ${inf} 条提示信息 (Info)，${warn} 条普通警告 (Warning)，${cwarn} 条严重警告 (Critical Warning)，${err} 条错误 (Error)`;
  }

  if (/^\|\s*Tool Version\s*:\s*(.+?)\s*\|?$/i.test(s)) return `💡 [报告元数据] EDA 工具版本: ${RegExp.$1}`;
  if (/^\|\s*Date\s*:\s*(.+?)\s*\|?$/i.test(s)) return `💡 [报告生成时间] ${RegExp.$1}`;
  if (/^\|\s*Device\s*:\s*(.+?)\s*\|?$/i.test(s)) return `💡 [目标芯片器件] ${RegExp.$1}`;
  if (/^\|\s*Design\s*:\s*(.+?)\s*\|?$/i.test(s)) return `💡 [顶层设计名称] ${RegExp.$1}`;
  if (/^\|\s*Design State\s*:\s*(.+?)\s*\|?$/i.test(s)) return `💡 [当前网表阶段] ${RegExp.$1}`;
  if (/^1\.\s*(?:Slice|CLB)\s+Logic$/i.test(s)) return `📊 [章节 1] 可编程逻辑单元 (LUT 查找表与触发器) 占用统计`;
  if (/^2\.\s*(?:Slice|CLB)\s+Logic Distribution$/i.test(s)) return `📊 [章节 2] 逻辑单元物理分布与配对率统计`;
  if (/^3\.\s*(?:Memory|BLOCKRAM)$/i.test(s)) return `📊 [章节 3] 片上块存储资源 (Block RAM / FIFO) 占用统计`;
  if (/^4\.\s*(?:DSP|ARITHMETIC)$/i.test(s)) return `📊 [章节 4] 硬件乘加运算单元 (DSP48) 占用统计`;
  if (/^5\.\s*(?:IO and GT Specific|I\/O)$/i.test(s)) return `📊 [章节 5] 物理输入/输出引脚 (IOB) 与高速收发器占用统计`;
  if (/^6\.\s*(?:Clocking|CLOCK)$/i.test(s)) return `📊 [章节 6] 全局时钟缓冲 (BUFG) 与锁相环 (MMCM/PLL) 占用统计`;

  const utilRow = /^\|\s*([^|]+?)\s*\|\s*([0-9.]+)\s*\|\s*([0-9.]+)\s*\|\s*([0-9.]+)\s*\|\s*([0-9.<]+)\s*\|$/.exec(s);
  if (utilRow) {
    const siteRaw = utilRow[1].trim();
    const used = utilRow[2];
    const fixed = utilRow[3];
    const avail = utilRow[4];
    const pct = utilRow[5];
    const zhSite = VIVADO_UTIL_SITE_NAMES[siteRaw.toLowerCase()] || siteRaw;
    if (Number(used) > 0 || VIVADO_UTIL_SITE_NAMES[siteRaw.toLowerCase()]) {
      return `📌 [资源解读] ${zhSite}: 已使用 ${used} 个 / 总容量 ${avail} 个 (占用率: ${pct}%${Number(fixed) > 0 ? `，固定位置: ${fixed}` : ''})`;
    }
    return null;
  }

  if (/^\|\s*Design Timing Summary/i.test(s)) return `⏱️ [设计时序裕量总表] 检查建立时间 (WNS) 与保持时间 (WHS) 是否满足时钟频率`;
  if (/^WNS\(ns\)\s+TNS\(ns\)\s+TNS Failing Endpoints\s+TNS Total Endpoints\s+WHS\(ns\)\s+THS\(ns\)/i.test(s)) {
    return `📌 [表头解读] WNS=最差建立时间裕量(ns，≥0达标，NA表示未设时钟约束) | TNS=总负裕量 | Failing=违例路径数 | Total=总时序路径数 | WHS=最差保持时间裕量(ns)`;
  }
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
  if (/^All user specified timing constraints are met\./i.test(s)) return `✅ [时序检查通过] 所有用户设置的时钟与时序约束均已100%满足！`;
  if (/^No user specified timing constraints are needed\./i.test(s)) return `💡 [无时序约束] 当前设计不包含需要约束的同步时序路径或尚未设置时钟周期约束`;
  if (/^Timing constraints are not met\./i.test(s)) return `❌ [时序未达标] 部分路径未能满足时钟频率约束 (WNS < 0)，请优化关键组合逻辑路径或降低时钟频率`;
  if (/^unconstrained_internal_endpoints\s+(\d+)/i.test(s)) return `💡 [未约束内部端点] 共有 ${RegExp.$1} 个内部寄存器端点未设置时钟周期约束`;
  if (/^no_clock\s+(\d+)/i.test(s)) return `💡 [缺少主时钟定义] 共有 ${RegExp.$1} 个时钟引脚尚未通过 create_clock 定义频率`;
  if (/^no_input_delay\s+(\d+)/i.test(s)) return `💡 [未设输入延迟] 共有 ${RegExp.$1} 个输入引脚未设置 set_input_delay 外部板级延迟约束（内部逻辑正常可忽略）`;
  if (/^no_output_delay\s+(\d+)/i.test(s)) return `💡 [未设输出延迟] 共有 ${RegExp.$1} 个输出引脚未设置 set_output_delay 外部板级延迟约束（内部逻辑正常可忽略）`;

  const taggedMatch = /^(INFO|WARNING|CRITICAL WARNING|ERROR):\s*(?:\[([^\]]+)\]\s*)?(.*)$/i.exec(s);
  if (taggedMatch) {
    const level = taggedMatch[1].toUpperCase();
    const tag = taggedMatch[2] || '';
    const body = taggedMatch[3] || '';
    const subZh = translateVivadoSubsystemTag(tag);
    const bodyZh = translateEdaEnglishBody(body);

    if (level === 'ERROR') return `❌ [错误 · ${subZh}] ${bodyZh}`;
    if (level === 'CRITICAL WARNING') return `⚠️ [严重警告 · ${subZh}] ${bodyZh}`;
    if (level === 'WARNING') return `⚠️ [警告 · ${subZh}] ${bodyZh}`;
    return `💡 [信息 · ${subZh}] ${bodyZh}`;
  }

  if (/^\[(?:TCL )?ERROR\]\s*(.*)$/i.test(s)) {
    return `❌ [Tcl 执行报错] ${translateEdaEnglishBody(RegExp.$1)}`;
  }

  if (/[a-zA-Z]{3,}/.test(s) && !/^\s*\|/.test(s)) {
    const translated = translateEdaEnglishBody(s);
    if (translated && !translated.startsWith('中文说明:')) {
      return `💡 [解读] ${translated}`;
    }
  }

  return null;
}

function getZhLogColor(zhLine) {
  if (!zhLine) return '#38bdf8';
  if (zhLine.startsWith('❌')) return '#f87171';
  if (zhLine.startsWith('⚠️')) return '#fbbf24';
  if (zhLine.startsWith('✅')) return '#34d399';
  if (zhLine.startsWith('📊') || zhLine.startsWith('⏱️') || zhLine.startsWith('📌')) return '#a78bfa';
  if (zhLine.startsWith('▶') || zhLine.startsWith('🚀')) return '#22d3ee';
  return '#38bdf8';
}

function renderTranslatedVivadoLogs(rawLogs, backendTranslatedPairs = null) {
  lastRawVivadoLogs = rawLogs || [];
  if (Array.isArray(backendTranslatedPairs) && backendTranslatedPairs.length) {
    lastTranslatedLogPairs = backendTranslatedPairs;
  } else {
    lastTranslatedLogPairs = lastRawVivadoLogs.map((raw) => ({ raw, zh: translateEdaLogLine(raw) }));
  }

  const logsEl = $('#vivado-logs');
  if (!logsEl) return;
  const mode = $('#vivado-log-mode')?.value || 'bi';

  if (!lastTranslatedLogPairs.length) {
    logsEl.textContent = '等待 Vivado 任务启动...（所有 Vivado 返回的英文日志均将自动附带中文翻译解读）';
    return;
  }

  if (mode === 'raw') {
    logsEl.textContent = lastRawVivadoLogs.join('\n');
    logsEl.scrollTop = logsEl.scrollHeight;
    return;
  }

  const htmlLines = [];
  for (const item of lastTranslatedLogPairs) {
    const raw = item.raw ?? '';
    const zh = item.zh || translateEdaLogLine(raw);
    if (mode === 'zh') {
      if (zh) {
        const col = getZhLogColor(zh);
        htmlLines.push(`<div style="color:${col}; padding:1px 0;">${esc(zh)}</div>`);
      } else {
        htmlLines.push(`<div style="color:#94a3b8;">${esc(raw)}</div>`);
      }
    } else {
      htmlLines.push(`<div style="color:#cbd5e1;">${esc(raw)}</div>`);
      if (zh) {
        const col = getZhLogColor(zh);
        htmlLines.push(`<div style="color:${col}; padding:1px 0 3px 14px; font-weight:500;">${esc(zh)}</div>`);
      }
    }
  }
  logsEl.innerHTML = htmlLines.join('');
  logsEl.scrollTop = logsEl.scrollHeight;
}

async function pollVivado() {
  const st = await apiGet('/api/vivado/status');
  const stateMap = {
    stopped: biText('未启动', 'stopped'),
    starting: biText('⏳ 启动中...', 'starting'),
    ready: biText('🟢 常驻就绪', 'ready'),
    busy: biText('⏳ 执行中...', 'busy'),
    error: biText('❌ 异常', 'error'),
  };
  if ($('#vivado-state')) {
    $('#vivado-state').textContent = stateMap[st.rawState] || st.state;
    $('#vivado-state').className = `pill ${st.rawState === 'ready' ? 'ok' : st.rawState === 'error' ? 'err' : ''}`;
  }
  renderTranslatedVivadoLogs(st.logs || [], st.translatedLogs || null);
  if (st.rawState !== 'busy' && st.rawState !== 'starting') {
    if (activeVivadoCard) {
      activeVivadoCard.classList.remove('is-busy');
      activeVivadoCard.classList.add('is-step-done');
      const arrow = activeVivadoCard.querySelector('.row-card-arrow');
      if (arrow) arrow.textContent = '✅ 已就绪';
      activeVivadoCard = null;
    }
    if (state.vivadoTimer) {
      clearInterval(state.vivadoTimer);
      state.vivadoTimer = null;
    }
  }
}

async function triggerVivado(action, btnEl = null) {
  const vivadoPath = $('#vivado-select')?.value || '';
  const xprPath = state.analysis?.xprPath;
  if (btnEl) {
    if (activeVivadoCard) activeVivadoCard.classList.remove('is-busy');
    activeVivadoCard = btnEl;
    btnEl.classList.remove('is-step-done');
    btnEl.classList.add('is-busy');
    const arrow = btnEl.querySelector('.row-card-arrow');
    if (arrow) arrow.textContent = '⏳ 执行中...';
  }
  const res = await apiPost('/api/vivado/run', { vivadoPath, action, xprPath });
  if (res.error) {
    if (btnEl) {
      btnEl.classList.remove('is-busy');
      const arrow = btnEl.querySelector('.row-card-arrow');
      if (arrow) arrow.textContent = '❌ 失败';
    }
    if ($('#vivado-logs')) $('#vivado-logs').textContent = `Error: ${res.error}`;
    return;
  }
  if (!state.vivadoTimer) state.vivadoTimer = setInterval(pollVivado, 900);
  await pollVivado();
}

async function execInteractiveTcl(tclCmd) {
  const tcl = (tclCmd ?? $('#vivado-tcl-input')?.value ?? '').trim();
  if (!tcl) return;
  const vivadoPath = $('#vivado-select')?.value || '';
  if (!state.vivadoTimer) state.vivadoTimer = setInterval(pollVivado, 1000);
  await apiPost('/api/vivado/tcl', { vivadoPath, tcl });
  await pollVivado();
}

// ---------------------------------------------------------------------------
// Bulletproof Event Initialization & Delegation
// ---------------------------------------------------------------------------

let initialized = false;
async function initApp() {
  if (initialized) return;
  initialized = true;

  applyLanguageMode(state.langMode);
  on('#lang-mode-select', 'change', (e) => applyLanguageMode(e.target.value));

  // Global delegated click handler for back buttons, home buttons, menu cards, wizard steps, and Vivado actions
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!t || typeof t.closest !== 'function') return;

    if (t.closest('#btn-back') || t.closest('.in-view-back') || t.closest('#btn-wiz1-back')) {
      e.preventDefault();
      handleBackButton();
      return;
    }
    if (t.closest('.in-view-home')) {
      e.preventDefault();
      navigateTo('home');
      return;
    }
    const navCard = t.closest('[data-nav]');
    if (navCard) {
      e.preventDefault();
      navigateTo(navCard.dataset.nav);
      return;
    }
    const vivBtn = t.closest('[data-vivado]');
    if (vivBtn) {
      e.preventDefault();
      triggerVivado(vivBtn.dataset.vivado, vivBtn);
      return;
    }
    const simStepBtn = t.closest('.sim-step');
    if (simStepBtn) {
      e.preventDefault();
      stepSim(Number(simStepBtn.dataset.steps), '', simStepBtn);
      return;
    }
    const wizDot = t.closest('.wiz-dot');
    if (wizDot && wizDot.dataset.wstep) {
      setWizardStep(Number(wizDot.dataset.wstep));
    }
  });

  // Home & Topbar direct controls
  on('#btn-top-settings', 'click', () => navigateTo('settings'));
  on('#home-btn-open', 'click', () => navigateTo('open'));
  on('#home-btn-new', 'click', () => {
    setWizardStep(1);
    navigateTo('wizard');
  });
  on('#home-btn-settings', 'click', () => navigateTo('settings'));
  on('#btn-enter-workspace', 'click', () => navigateTo('workspace'));
  on('#btn-ws-switch', 'click', () => navigateTo('open'));

  // Open Project View
  on('#btn-browse', 'click', (e) => browseFolder('#root-input', true, e.currentTarget));
  on('#btn-scan', 'click', async (e) => {
    const btn = e.currentTarget;
    if (btn) { btn.classList.add('is-busy'); btn.textContent = '⏳ 正在扫描...'; }
    await scanProjects($('#root-input')?.value);
    if (btn) { btn.classList.remove('is-busy'); btn.classList.add('is-running-active'); btn.textContent = '✅ 已刷新目录'; }
  });
  on('#btn-analyze', 'click', async (e) => {
    const btn = e.currentTarget;
    if (btn) { btn.classList.add('is-busy'); btn.textContent = '⏳ 正在打开工程...'; }
    await analyzeCurrentProject(true);
    if (btn) { btn.classList.remove('is-busy'); }
    navigateTo('workspace');
  });

  // 4-Step New Project Wizard
  on('#btn-wiz-ref-browse', 'click', async (e) => {
    await browseFolder('#wiz-ref-dir', false, e.currentTarget);
    await scanWizardRefLibrary();
  });
  on('#btn-wiz-ref-scan', 'click', scanWizardRefLibrary);
  on('#btn-wiz1-skip', 'click', () => {
    state.wizRefSummary = null;
    setWizardStep(2);
  });
  on('#btn-wiz1-next', 'click', async () => {
    if ($('#wiz-ref-dir')?.value.trim() && !state.wizRefSummary) {
      await scanWizardRefLibrary();
    }
    setWizardStep(2);
  });
  on('#btn-wiz-parent-browse', 'click', () => browseFolder('#wiz-parent-dir', false));
  on('#btn-wiz2-prev', 'click', () => setWizardStep(1));
  on('#btn-wiz2-next', 'click', () => setWizardStep(3));
  on('#btn-wiz3-prev', 'click', () => setWizardStep(2));
  on('#btn-wiz3-next', 'click', generateWizardQuestions);
  on('#btn-wiz4-prev', 'click', () => setWizardStep(3));
  on('#btn-wiz-copy-prompt', 'click', async () => {
    const promptText = buildFinalWizardPrompt();
    try { await navigator.clipboard.writeText(promptText); } catch {}
    const msgEl = $('#wiz-finish-msg');
    if (msgEl) {
      msgEl.classList.remove('hidden');
      msgEl.textContent = '📋 已复制完整需求与硬件规格指令！可直接粘贴到聊天框让 Agent 编写全部代码。';
    }
  });
  on('#btn-wiz-finish', 'click', finishWizardAndCreate);

  // Settings View
  on('#btn-rescan-tools', 'click', loadSettingsAndToolchains);
  on('#btn-save-settings', 'click', saveToolchainSettings);
  on('#vivado-select', 'change', () => {
    if ($('#set-vivado-path') && $('#vivado-select')) {
      $('#set-vivado-path').value = $('#vivado-select').value;
    }
  });

  // RTL View Sub-tabs, Syntax-Highlighted Editor & Inline Bypass AI Chat
  on('#btn-sub-pins', 'click', () => {
    $('#rtl-pane-pins')?.classList.remove('hidden');
    $('#rtl-pane-code')?.classList.add('hidden');
    $('#btn-sub-pins')?.classList.add('btn-primary');
    $('#btn-sub-code')?.classList.remove('btn-primary');
  });
  on('#btn-sub-code', 'click', async () => {
    $('#rtl-pane-pins')?.classList.add('hidden');
    $('#rtl-pane-code')?.classList.remove('hidden');
    $('#btn-sub-code')?.classList.add('btn-primary');
    $('#btn-sub-pins')?.classList.remove('btn-primary');
    if (!state.editingFile && state.analysis?.files?.rtlFiles?.length) {
      const topMod = state.analysis.modules?.[state.selectedModule];
      const preferred = topMod?.fullPath
        ? state.analysis.files.rtlFiles.find((f) => f.path.toLowerCase() === topMod.fullPath.toLowerCase())
        : null;
      await openFileInEditor(preferred || state.analysis.files.rtlFiles[0]);
    }
  });
  on('#btn-editor-expand', 'click', (e) => {
    const wrap = $('#code-studio-wrap');
    if (!wrap) return;
    const expanded = wrap.classList.toggle('expanded');
    if (e.currentTarget) e.currentTarget.textContent = expanded ? '🗗 还原高度' : '⛶ 放大编辑';
  });
  on('#file-editor', 'input', syncCodeEditorHighlight);
  on('#file-editor', 'scroll', () => {
    const ed = $('#file-editor');
    const hl = $('#code-highlight-layer');
    const gutter = $('#code-line-numbers');
    if (!ed || !hl || !gutter) return;
    hl.scrollTop = ed.scrollTop;
    hl.scrollLeft = ed.scrollLeft;
    gutter.scrollTop = ed.scrollTop;
  });
  on('#file-editor', 'keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const ed = e.currentTarget;
      const start = ed.selectionStart;
      const end = ed.selectionEnd;
      ed.value = ed.value.substring(0, start) + '  ' + ed.value.substring(end);
      ed.selectionStart = ed.selectionEnd = start + 2;
      syncCodeEditorHighlight();
    }
  });
  on('#btn-save-file', 'click', async (e) => {
    if (!state.editingFile) return;
    const btn = e.currentTarget;
    if (btn) { btn.classList.add('is-busy'); btn.textContent = '⏳ 保存中...'; }
    await apiPost('/api/file', { path: state.editingFile, content: $('#file-editor')?.value || '' });
    await analyzeCurrentProject(true);
    if (btn) {
      btn.classList.remove('is-busy');
      btn.classList.add('is-running-active');
      btn.textContent = '✅ 已保存';
      setTimeout(() => { btn.classList.remove('is-running-active'); btn.textContent = '💾 保存修改'; }, 1200);
    }
  });
  document.querySelectorAll('.ai-quick-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.aiMode || 'explain';
      const prompt = btn.dataset.aiPrompt || '';
      sendCodeAiChat(prompt, mode);
    });
  });
  on('#btn-code-ai-send', 'click', () => sendCodeAiChat());
  on('#code-ai-input', 'keydown', (e) => {
    if (e.key === 'Enter') sendCodeAiChat();
  });

  // Layered Timing Studio (live reactive refresh on any parameter change!)
  on('#btn-gen-timing', 'click', refreshTiming);
  on('#layer-mode', 'change', refreshTiming);
  on('#timing-freq-val', 'change', refreshTiming);
  on('#timing-freq-unit', 'change', refreshTiming);
  on('#cycles-input', 'change', refreshTiming);
  on('#vivado-log-mode', 'change', () => renderTranslatedVivadoLogs(lastRawVivadoLogs, lastTranslatedLogPairs));
  on('#btn-copy-json', 'click', async () => {
    if (state.lastTiming?.wavedrom) {
      try { await navigator.clipboard.writeText(JSON.stringify(state.lastTiming.wavedrom, null, 2)); } catch {}
    }
  });
  on('#btn-dl-svg', 'click', () => {
    const svg = $('#wave-container svg');
    if (!svg) return;
    const blob = new Blob([svg.outerHTML], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${state.selectedModule || 'timing'}.svg`;
    a.click();
  });

  // Interactive Sim
  on('#btn-sim-start', 'click', startInteractiveSim);
  on('#sim-top-select', 'change', startInteractiveSim);
  on('#sim-layer-mode', 'change', switchSimLayerMode);
  on('#btn-sim-autorun', 'click', toggleAutoRunSim);
  on('#btn-sim-custom', 'click', (e) => stepSim(Number($('#sim-custom-steps')?.value) || 500, '', e.currentTarget));
  on('#btn-sim-until', 'click', (e) => stepSim(5000, $('#sim-stop-expr')?.value || '', e.currentTarget));
  on('#btn-sim-uart', 'click', async (e) => {
    const btn = e.currentTarget;
    if (btn) { btn.classList.add('is-busy'); btn.textContent = '⏳ 正在注入串口...'; }
    if (!state.simRunning) await startInteractiveSim();
    const res = await apiPost('/api/sim/uart', {
      hex: $('#sim-uart-hex')?.value || '55',
      cyclesPerBit: Number($('#sim-uart-cpb')?.value) || 10,
      signal: 'uart_rxd',
    });
    if (res.ok) await stepSim(res.estimatedCycles + 10);
    if (btn) { btn.classList.remove('is-busy'); btn.classList.add('is-running-active'); btn.textContent = '✅ 已注入并跑完'; }
  });
  on('#btn-sim-vcd', 'click', () => { window.open('/api/sim/vcd', '_blank'); });
  on('#btn-zoom-in', 'click', () => {
    state.simStepW = Math.min(40, state.simStepW + 4);
    if (state.simWaveform) renderSimSvg(state.simWaveform);
  });
  on('#btn-zoom-out', 'click', () => {
    state.simStepW = Math.max(6, state.simStepW - 4);
    if (state.simWaveform) renderSimSvg(state.simWaveform);
  });
  on('#sim-radix', 'change', () => {
    if (state.simWaveform) renderSimSvg(state.simWaveform);
  });
  on('#sim-scroll', 'input', (e) => refreshSimWindow(Number(e.target.value)));

  // Vivado
  on('#btn-vivado-open', 'click', async (e) => {
    const btn = e.currentTarget;
    const vivadoPath = $('#vivado-select')?.value || '';
    const xprPath = state.analysis?.xprPath;
    if (!xprPath) return;
    if (btn) {
      activeVivadoCard = btn;
      btn.classList.remove('is-step-done');
      btn.classList.add('is-busy');
      const arrow = btn.querySelector('.row-card-arrow');
      if (arrow) arrow.textContent = '⏳ 启动加载中...';
    }
    if (!state.vivadoTimer) state.vivadoTimer = setInterval(pollVivado, 900);
    await apiPost('/api/vivado/open', { vivadoPath, xprPath });
    await pollVivado();
  });
  on('#vivado-quick-tcl', 'change', (e) => {
    if (e.target.value && $('#vivado-tcl-input')) $('#vivado-tcl-input').value = e.target.value;
  });
  on('#btn-vivado-tcl', 'click', () => execInteractiveTcl());
  on('#vivado-tcl-input', 'keydown', (e) => {
    if (e.key === 'Enter') execInteractiveTcl();
  });
  on('#btn-vivado-stop', 'click', async () => {
    await apiPost('/api/vivado/stop', {});
    await pollVivado();
  });

  // Real-time Bidirectional Sync between Workbench UI & Agent (MCP)
  let lastSyncVersion = 0;
  let lastVivadoLogCount = 0;
  async function pollWorkspaceSync() {
    try {
      const sync = await apiGet('/api/workspace/sync');
      if (!sync || sync.error) return;
      const badge = $('#agent-sync-badge');
      if (badge) {
        const projLabel = sync.projectName ? ` · ${sync.projectName}` : '';
        badge.textContent = `🟢 Agent 实时同步${projLabel}`;
        badge.title = `工作台与 Agent 实时同步中 (#${sync.version} · 最近操作: ${sync.lastActionSummary || '就绪'})`;
      }

      if (sync.vivadoState?.logCount !== undefined && sync.vivadoState.logCount !== lastVivadoLogCount) {
        lastVivadoLogCount = sync.vivadoState.logCount;
        await pollVivado();
      }

      if (sync.version && sync.version !== lastSyncVersion) {
        const isFirst = lastSyncVersion === 0;
        lastSyncVersion = sync.version;
        if (!isFirst && sync.lastActor === 'agent') {
          if (badge) {
            badge.classList.add('is-busy');
            badge.textContent = `⚡ Agent 已同步: ${sync.lastActionSummary || sync.projectName || ''}`;
            setTimeout(() => badge.classList.remove('is-busy'), 1800);
          }
          if (sync.projectDir && sync.projectDir !== state.currentProject) {
            if ($('#root-input')) $('#root-input').value = sync.projectDir;
            await scanProjects(sync.projectDir);
            if ($('#project-select')) $('#project-select').value = sync.projectDir;
            await analyzeCurrentProject(false);
          } else if (sync.simState?.running) {
            if (sync.simState.layerMode && $('#sim-layer-mode') && $('#sim-layer-mode').value !== sync.simState.layerMode) {
              $('#sim-layer-mode').value = sync.simState.layerMode;
            }
            const wf = await apiGet(`/api/sim/waveform?from=0&limit=160&layerMode=${encodeURIComponent(sync.simState.layerMode || 'children')}`);
            if (wf && !wf.error) {
              state.simRunning = true;
              state.watchedSignals = (wf.series || []).map((s) => s.path);
              updateSimWaveform(wf);
            }
          }
        }
      }
    } catch {
      // ignore transient poll error
    }
  }

  try {
    await Promise.all([scanProjects(''), loadSettingsAndToolchains(), pollVivado(), pollWorkspaceSync()]);
  } catch (err) {
    console.error('Initial data load warning:', err);
  }
  setInterval(pollWorkspaceSync, 1800);
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
