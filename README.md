# EZLight

EZLight 1.0 是一款在 Windows 本地运行的中文照明光学仿真软件。通过三维非序列蒙特卡洛光线追迹，可以设计 LED 准直、复眼阵列匀光和导光系统，查看接收面的照度分布，并扫描元件参数。

**[下载 Windows x64 便携包](https://github.com/OpticsPan/EZlight/raw/refs/heads/main/outputs/EZLight-1.0-win-x64.zip)** · [SHA-256 校验值](outputs/EZLight-1.0-win-x64.zip.sha256) · [快速上手](快速上手.txt) · [示例结果与验证](outputs/README.md)

## 第一次运行

1. 在装有 .NET Framework 4.8 和 Microsoft Edge WebView2 运行时的 64 位 Windows 上，将 ZIP 完整解压到有写入权限的文件夹。
2. 打开 `EZLight` 文件夹，双击 `EZLight.exe`。保留同目录的配置文件、`app` 和 `lib`。软件可离线运行，无需 LightTools、MATLAB 或 Node.js。
3. 默认示例会追迹 20 万条光线。选中双凸准直透镜，修改 Z 坐标并按 Enter，观察右侧的光斑变化。
4. 打开「示例库 → 复眼阵列匀光」，在照度图上拖出矩形，查看选区的平均照度、均匀度和变异系数（CV）。清除选区可恢复全图统计。

![两片微透镜阵列与聚光透镜的三维光路，右侧显示匀光面及框选区域](outputs/mla-region.png)

图中整个接收面收到 31.4993 lm，占发射通量的 78.748%。虚线框内的 CV 为 7.117%，该值仅适用于图中选区。

## 建模与分析

- **光源和元件**　点光源、圆形及矩形面光源，朗伯、均匀立体角和平行出射。支持球面透镜、方形微透镜阵列、导光棒、平面及抛物面反射镜、光阑、遮光板和扩散片。
- **追迹和分析**　折射、菲涅耳反射、全反射和吸收。提供光通量收支、照度图、中心截线、包围能量、接收光线的角度分布和单参数扫描。
- **工程和导出**　以 JSON 格式保存 `.ezl` 工程，支持撤销、重做、CSV 和 PNG 导出。示例工程位于 [examples](examples/)。

当前模型假设环境为空气、介质折射率为实常数。请将光源放在空气中，避免实体嵌套、重叠和共面接触。1.0 版不支持读取 `.lts`、任意 CAD、衍射、偏振或色散。验证采用解析解和数值回归，尚未完成与 LightTools 的同模型对标。

## 源码与测试

[app](app/) 包含追迹引擎、数据模型、分析和界面，[src](src/) 包含 C# 桌面宿主与构建脚本。[lib](lib/) 随附 Microsoft WebView2 SDK 1.0.2903.40 所需的 x64 加载器和 .NET 程序集，详见其[许可](lib/LICENSE.txt)和[声明](lib/NOTICE.txt)。

在项目根目录打开 Windows PowerShell，按需执行以下命令。重新编译会更新当前目录的 `EZLight.exe`。

```powershell
# 使用 .NET Framework 4.x 的 C# 编译器构建桌面程序
.\src\build.ps1

# 检查窗口启动、修改光通量、保存和重新打开、CSV 与 PNG 导出
Start-Process -FilePath .\EZLight.exe -ArgumentList '--selftest' -Wait -PassThru
Get-Content .\work\test\native.log -Encoding UTF8

# 数值回归需要 Node.js 18 或更新版本
node tests/validate.cjs

# 界面回归还需要 playwright-core 与 Chrome
node tests/interface.cjs
```

界面测试可用环境变量 `PLAYWRIGHT_CORE` 和 `CHROME_EXE` 指定依赖路径。测试输出位于 `work/test`，本地工程和导出文件分别默认保存在 `projects` 和 `exports`。
