---
name: fpga-vivado
description: FPGA 与 Zynq/MPSoC 全流程开发技能（支持自动识别本机 Vivado/Vitis/Quartus、参考库/BSP 驱动的新建工程向导、按不同模块层生成时序图、免编译无限续跑仿真、以及常驻 Vivado Tcl 全功能交互）。Universal FPGA & Zynq workflow skill with toolchain auto-detection, reference-driven project wizard, layered timing diagrams, and persistent Vivado Tcl bridge.
---

# FPGA Vivado Studio (FPGA 全流程开发工作台)

本插件同时提供 **侧边栏可视化工作台 (Side Pane UI)** 与 **原生 MCP 工具集 (`fpga-vivado-studio-mcp`) + 命令行接口 (`cli.mjs`)**，让用户既可以在侧边栏按步骤点击操作，也可以在聊天框直接用一句话调用插件完成从新建工程、编写代码、分层时序图、交互仿真到 Vivado 综合烧录的全流程。

## 打开侧边栏工作台

当用户希望打开 FPGA 面板、查看时序图或交互式配置工程时，提供以下一键打开胶囊链接：

```markdown
[打开 FPGA Vivado Studio 工作台](sidecar://fpga-vivado-studio/fpga_studio/)
```

## 常用聊天框调用示例（中文提示词指南）

用户可以直接在聊天框输入 `/fpga-vivado` 或用自然语言提出需求，例如：
1. **查看与核对本机软件环境**：“帮我检查电脑上识别到的 Vivado、Vitis 和 Quartus 路径对不对”
2. **参考已有资料库从零新建工程**：“参考 `XCZU4EV_FPGA` 里的引脚约束和芯片配置，帮我新建一个串口控制呼吸灯的工程”
3. **生成不同层级的时序图**：“分析 `23_top_uart_packet` 工程，生成顶层和 `u_packet_decode` 子模块在 100MHz 下的 50 周期时序图”
4. **常驻 Vivado 自由交互**：“在常驻 Vivado 会话中自动适配并打开 `23_top_uart_packet.xpr`，跑一下综合并查看时序裕量报告”

## MCP 工具列表（Agent 直连 EDA 通道）

1. **`eda_detect_toolchains`（识别本机工具链）**：自动扫描全盘识别 Vivado、Vitis/XSCT、SDK、Quartus、ModelSim 的版本与路径。
2. **`vivado_open_project`（打开与自动适配工程）**：在常驻 `vivado -mode tcl` 会话中打开 `.xpr`，自动处理中文/括号路径映射及高版本 `.xpr`（如 2020.2 -> 2019.2）降级重建。
3. **`vivado_exec_tcl`（执行任意 Vivado Tcl 命令）**：向常驻 Vivado 会话发送任意 Tcl 脚本（支持 100% Vivado 功能：综合、实现、比特流、IP 核、Block Design、时序/资源报告、JTAG 烧录）。
4. **`vivado_xsim_control`（控制真实 Vivado XSim 仿真）**：启动 XSim、免重编译增量续跑任意时长（如 `run 100 us`）、强制信号激励、读取内部信号值。
5. **`quartus_exec_tcl`（执行 Quartus Tcl）**：调用本机 Quartus `quartus_sh.exe` 执行 Tcl 脚本。
6. **`zynq_xsct_exec`（执行 Zynq Vitis/SDK XSCT）**：调用 `xsct.bat` 处理 Zynq/MPSoC PS 端配置与调试。
7. **`fpga_analyze_project`（快速解析工程结构）**：静态提取模块层级树、端口、状态机、`.xdc` 引脚约束表与 `.xpr` 元数据。
