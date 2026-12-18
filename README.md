# FPGA Vivado Studio

在 Antigravity 侧边栏里新建 FPGA 工程、查看 Verilog 模块层级和引脚约束，或通过聊天调用本机 Vivado、Quartus 和 XSCT。本文用一个 **LED 闪烁工程** 演示如何从开发板资料走到可核对的设计需求。

[安装与启动](#安装与启动) · [新建工程图解](#新建工程图解) · [分析已有工程](#分析已有工程) · [MCP 工具清单](skills/fpga-vivado/SKILL.md)

## 新建工程图解

打开 **FPGA 工作台 → 新建全新工程（4 步向导）**。下图截自插件前端预览，展示向导前三步。预览未连接工程后端，顶部同步标识不能用来判断 Vivado 或开发板的连接状态。

### 1. 选择开发板参考资料

![向导第一步，选择参考文件夹、扫描参考库或跳过](docs/images/01-reference.png)

有厂商例程时，点 **选择参考文件夹**，选中包含示例工程和 XDC 约束的目录，再点 **扫描识别参考库**。核对识别出的器件型号和引脚数量。没有资料库时，点 **跳过此步**，在下一页手动选芯片。后续仍需按原理图确认时钟和 LED 引脚。

### 2. 确认芯片和工程目录

![向导第二步，指定芯片型号、参考示例、工程名和存放目录](docs/images/02-device.png)

核对完整器件型号，包括封装和速度等级。如果参考库包含多个板卡版本，优先选择当前板卡对应的例程。将工程命名为 `led_blink`，点 **选择目录** 指定新工程的父目录，保留原厂例程供后续比对。

### 3. 写出可验证的功能描述

![向导第三步，查看已选工程与芯片信息并填写功能描述](docs/images/03-requirements.png)

先检查上方的工程名和芯片信息。假设板上时钟为 100 MHz、LED 高电平点亮，可以在输入框中填写下面这段需求。

> 输入时钟 clk 为 100 MHz，复位 rst_n 低有效。复位时 LED 熄灭。复位释放后，每 50,000,000 个时钟周期翻转一次 LED，让它亮 0.5 秒、灭 0.5 秒。把翻转间隔做成参数，测试时设为 5，检查复位和连续两次翻转。

### 4. 核对需求并生成工程

点 **确认描述**，逐项检查生成的需求选项，尤其是时钟频率、复位极性和 LED 点亮电平。确认后点 **一键生成完整工程并进入工作台**。示例中的 100 MHz 和高电平点亮需要按实际板卡调整。烧录前对照原理图检查 XDC 中的管脚和 I/O 电压标准。

## 安装与启动

Windows 用户需要支持侧边栏插件和 MCP 的 Antigravity、Git 和可从终端调用的 Node.js。运行 XSim、综合或实现需要本机 Vivado。Quartus 和 Zynq 调试功能分别依赖 Quartus 与 Vitis/SDK 中的 XSCT。

在 PowerShell 中运行以下命令。若目标目录已有插件，请先备份本地修改，避免覆盖现有安装。

```powershell
node --version
$plugin = Join-Path $HOME '.gemini\config\plugins\fpga-vivado-studio'
git clone https://github.com/fangyubao/fpga-vivado-studio.git $plugin
Set-Location $plugin
node .\sidecars\fpga_studio\cli.mjs toolchains
```

重新启动 Antigravity，在插件管理器中确认 **FPGA Vivado Studio** 已启用。在聊天框输入“打开 FPGA Vivado Studio 工作台”，或用 `/fpga-vivado` 调用技能。

- **找不到 MCP 服务** — 检查 Antigravity 能否找到 `node`。默认 [MCP 配置](mcp_config.json) 从当前用户的 `.gemini/config/plugins/fpga-vivado-studio` 加载服务。自定义安装位置时需同步调整启动路径。
- **面板一直加载** — 从 Antigravity 打开侧边栏。直接打开 HTML 文件时，目录扫描、工程同步等操作缺少本地后端。

## 分析已有工程

在首页选择打开工程，点 **打开系统文件夹**，选择工程目录，扫描后点 **打开选中工程并进入工作台**。先确认顶层模块，再展开子模块并对照 XDC 检查端口。

也可以在仓库根目录运行以下命令。将路径与 `led_blink` 替换为自己的工程目录和顶层模块名。

```powershell
$project = 'D:\FPGA\led_blink'
$cli = '.\sidecars\fpga_studio\cli.mjs'
node $cli analyze $project
node $cli timing $project led_blink children 32
node $cli sim $project 50
```

`analyze` 输出模块层级和约束数量，`timing` 生成 32 个周期的时序图数据，`sim` 使用内置模型运行 50 个周期。内置结果适合快速检查，功能验证可使用 Vivado XSim 和测试平台，时序收敛需查看实现后的时序报告。

### 在聊天中调用工具

| 任务 | 可以这样问 |
| --- | --- |
| 工具链检查 | 列出本机 Vivado、Vitis 和 Quartus 的版本与安装路径。 |
| 工程分析 | 只读分析当前工程，列出顶层端口和缺少 XDC 管脚约束的信号。 |
| 增量仿真 | 在已启动的 XSim 会话中再运行 100 μs，读取 LED 和计数器的值。 |
| 查看报告 | 读取当前已实现设计的时序摘要，列出裕量最小的三条路径。 |

[命令行入口](sidecars/fpga_studio/cli.mjs) · [MCP 服务](sidecars/fpga_studio/mcp_server.mjs) · [侧边栏后端](sidecars/fpga_studio/main.mjs)
