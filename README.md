# NetPulse (Static Demo Homepage)

NetPulse 是一个**原创静态测速主页 Demo**，用于展示高质感网络诊断界面（非复刻任何第三方站点）。

## Files

```text
.
├── index.html
├── style.css
├── app.js
├── nodes.json
└── README.md
```

## 功能（Demo 逻辑）

- 全屏暗色科幻风 UI
- 中央大圆形 GO 启动器
- 双层环形 + 脉冲动画
- Glass 风格浮层卡片
- 指标展示：Ping / Jitter / Download / Upload / Peak
- 节点选择器 + Auto Pick
- Testing / Done 状态切换
- 简易吞吐时间线图（柱形条）

> 当前 `app.js` 是演示数据，不进行真实下载测速。

## 本地运行

```bash
python3 -m http.server 4173
```

浏览器打开：`http://127.0.0.1:4173`

## 如何替换为真实测速逻辑（多节点文件下载）

可以把 `runDemoTest()` 替换成真实测速流程，步骤如下：

1. 在 `nodes.json` 中维护测速节点（每个节点提供大文件直链，例如 `1G.bin`）。
2. 读取当前节点 URL，使用 `fetch(url)` 获取 `ReadableStream`。
3. 通过 `reader.read()` 循环累积字节数，结合 `performance.now()` 计算实时 Mbps：
   - `mbps = (bytes * 8) / seconds / 1_000_000`
4. 每个时间片更新：
   - `metric-download`
   - timeline 柱图
   - peak 值
5. 上传速率可以：
   - 用 `POST` 上传固定大小 Blob 到支持上传测试的接口，或
   - 仅显示占位（如果暂不做上传测试）
6. latency / jitter：
   - 对节点做多次 `HEAD` 或小范围 `Range` 请求
   - 平均耗时作为 ping
   - 连续耗时差的统计作为 jitter
7. 测试结束后设置 `Done`，失败时设置 `Failed`。

## nodes.json 示例

```json
[
  { "name": "Tokyo Edge", "url": "https://tokyo.example.com/1G.bin" },
  { "name": "Singapore Core", "url": "https://sg.example.com/1G.bin" },
  { "name": "Frankfurt POP", "url": "https://fra.example.com/1G.bin" }
]
```

## 真实部署建议

- 静态页面可直接放在 Nginx/任何静态托管平台
- 节点文件服务器需允许 CORS
- 建议关闭测速文件缓存（`Cache-Control: no-store`）
- 大文件建议支持 `Range`
