// 生产模式启动：由这个进程同时托管构建好的页面（apps/web/dist）和接口。
// 开发时用 pnpm dev，页面由 Vite 提供，不走这里。
export {}; // 标明这是模块，下面才能用顶层 await

process.env.SERVE_WEB ??= "true";
await import("./main.ts");
