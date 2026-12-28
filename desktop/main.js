/*
 * ChessCore for Mac and Windows: the web edition in its own window.
 * The page and the engine are inside the app, so playing the computer works without internet.
 */
const { app, BrowserWindow, Menu, net, protocol, session, shell } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const ROOT = path.join(__dirname, "web");
const HOME = "app://chesscore/";
// A real origin, so saved games, the engine's worker and its WebAssembly behave as on the website.
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

function open() {
  const win = new BrowserWindow({
    width: 1120, height: 820, minWidth: 420, minHeight: 600, title: "ChessCore", backgroundColor: "#0c0c0c",
    autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  // Links open in your own browser. The app itself never leaves its page.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(HOME)) e.preventDefault(); });
  win.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { const [w] = BrowserWindow.getAllWindows(); if (w) { w.restore(); w.focus(); } });
  app.whenReady().then(() => {
    protocol.handle("app", (req) => {
      const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url).pathname)));
      if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return new Response("Not found", { status: 404 });
      return net.fetch(pathToFileURL(file === ROOT || file.endsWith(path.sep) ? path.join(ROOT, "index.html") : file).href);
    });
    // The online server lets known websites and apps without an Origin in (as the terminal edition does).
    session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ["wss://chesscore-server.onrender.com/*"] }, ({ requestHeaders }, done) => {
      delete requestHeaders.Origin;
      done({ requestHeaders });
    });
    session.defaultSession.setPermissionRequestHandler((_wc, what, done) => done(what === "clipboard-sanitized-write"));
    if (process.platform !== "darwin") Menu.setApplicationMenu(null);
    open();
    app.on("activate", () => BrowserWindow.getAllWindows().length || open());
  });
  app.on("window-all-closed", () => process.platform === "darwin" || app.quit());
}
