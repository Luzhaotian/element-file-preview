#!/usr/bin/env node
/**
 * 开发服务器端口预检。
 *
 * webpack-dev-server 4 没有 `strictPort`，端口被占用时会静默顺延到下一个端口，
 * 导致联调地址漂移。这里在 `vue-cli-service serve` 之前先探测一次：
 *   - 端口空闲 → 正常退出，继续启动
 *   - 端口被占用 → 打印占用进程并退出 1，避免“起了但地址变了”
 *
 * 端口来源（优先级从高到低）：
 *   1. `PORT` 环境变量
 *   2. `vue.config.js` 的 `devServer.port`
 *   3. 默认 5174
 *
 * 用法：`PORT=5175 npm run serve` 可临时改端口。
 */
const net = require("net");
const path = require("path");
const { execSync } = require("child_process");

function resolvePort() {
  const fromEnv = Number(process.env.PORT);
  if (Number.isInteger(fromEnv) && fromEnv > 0) return fromEnv;

  try {
    // 复用 vue.config.js，避免端口配置两处维护
    const config = require(path.resolve(__dirname, "../vue.config.js"));
    const port = Number(config && config.devServer && config.devServer.port);
    if (Number.isInteger(port) && port > 0) return port;
  } catch {
    /* 配置读取失败时走默认值 */
  }
  return 5174;
}

function describeOccupant(port) {
  // lsof 只在类 Unix 上存在，失败时静默忽略
  try {
    const out = execSync(
      `lsof -nP -iTCP:${port} -sTCP:LISTEN -F pc 2>/dev/null`,
      { encoding: "utf8" }
    );
    const pid = (out.match(/^p(\d+)$/m) || [])[1];
    const name = (out.match(/^c(.+)$/m) || [])[1];
    if (pid) return `PID ${pid}${name ? ` (${name})` : ""}`;
  } catch {
    /* 忽略 */
  }
  return "";
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once("error", (err) => {
      resolve(err.code === "EADDRINUSE" ? false : false);
    });
    server.listen({ port, exclusive: true }, () => {
      server.close(() => resolve(true));
    });
  });
}

(async () => {
  const port = resolvePort();
  const free = await isPortFree(port);
  if (free) {
    console.log(`[check-port] ${port} 可用`);
    return;
  }

  const occupant = describeOccupant(port);
  console.error(
    [
      `[check-port] 端口 ${port} 已被占用${occupant ? `：${occupant}` : ""}`,
      "请先释放该端口，或换个端口启动：",
      `  PORT=5175 npm run serve`,
    ].join("\n")
  );
  process.exit(1);
})();
