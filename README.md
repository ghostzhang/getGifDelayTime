# getGifDelayTime

读取 GIF 的每帧延迟，生成竖向 / 横向雪碧图的 `@keyframes` 动画 CSS。

Tauri 2 + 原生 JavaScript 实现的跨平台桌面小工具（macOS / Windows / Linux），核心解析是纯 JS 模块，可在浏览器或 Node 中复用。

## 功能

- 点击按钮或拖入窗口打开 `.gif` 文件
- 显示 GIF 宽、高、总时长
- 生成竖向雪碧图 / 横向雪碧图两组 `@keyframes` CSS
- 「单位」可改（默认 `rpx`），「类名」可改（默认 `classname`），修改后 CSS 实时重算
- 竖向、横向各一个只读文本框，一键复制
- 右上角「关于」弹层显示版本与版权信息

## 计算规则

- 宽高取自 GIF 的 Logical Screen Descriptor
- 每帧延迟取自 Graphic Control Extension 的 DelayTime（单位 1/100 秒）
- DelayTime 为 0 时按 4（即 0.04 秒）处理
- 每帧百分比 = 累计延迟 / 总延迟 × 100，保留两位小数

## 开发

环境要求：Node.js（建议 20+）、Rust 1.94+ 以及 Tauri 2 的对应平台依赖：

- macOS：Xcode Command Line Tools
- Windows：Visual Studio 的「使用 C++ 的桌面开发」组件 + WebView2
- Linux：`libwebkit2gtk-4.1-dev`、`libappindicator3-dev`、`librsvg2-dev`、`patchelf` 等

```bash
npm install
npm run dev      # 开发模式运行
npm test         # 运行核心测试
npm run build    # 打包当前平台的安装包
```

构建产物位于 `src-tauri/target/release/bundle/`。

## 测试

`npm test` 用 `test/fixtures/` 里的 6 个 GIF 样本对照 `test/fixtures/expected.json`（由 Pillow 生成样本时记录的宽高与帧时长），并逐字检查两种参数下的 CSS 输出。样本可用 `python3 test/make_fixtures.py` 重新生成（需要 Pillow）。

## 自动构建

仓库提供两个工作流：

- `.github/workflows/build.yml`：在 GitHub 的 Actions 页面手动运行 Build，构建以下安装包并上传为该次运行的 Artifacts。
- `.github/workflows/release.yml`：推送 `v*` 标签时自动构建，并创建对应的 GitHub Release，把各平台安装包作为 Release 附件上传。

发布新版本时，先同步修改 `package.json` 和 `src-tauri/tauri.conf.json` 中的 `version`，提交推送后再推送同名标签（例如版本 `0.1.0` 对应标签 `v0.1.0`）：

```bash
git tag v0.1.0
git push origin v0.1.0
```

构建平台：

- macOS（通用包，支持 Apple Silicon / Intel）
- Linux x64
- Windows x64

未配置代码签名，macOS / Windows 首次打开可能需要手动放行。

## 目录结构

```text
src/
  core.js       GIF 解析与 CSS 生成（纯 JS）
  index.html    界面
  app.js        界面逻辑与 Tauri API 调用
  style.css     样式
src-tauri/      Tauri 2 (Rust) 桌面壳
test/           测试样本、基准数据与验证脚本
```

## License

[MIT](./LICENSE) © ghostzhang
