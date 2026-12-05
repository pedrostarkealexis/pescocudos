const ROOM_ID = "stage-room";
const ALLOWED_COMMANDS = new Set(["trigger", "stop"]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/ws") {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return new Response("WebSocket upgrade required", { status: 426 });
      }
      const room = env.STAGE_ROOM.get(env.STAGE_ROOM.idFromName(ROOM_ID));
      return room.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
};

export class StageRoom {
  constructor(ctx) {
    this.ctx = ctx;
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  broadcastStatus(closedSocket = null) {
    const receivers = this.ctx.getWebSockets("screen").filter((socket) => socket !== closedSocket).length;
    const payload = JSON.stringify({ type: "status", receivers });
    for (const socket of this.ctx.getWebSockets("control")) {
      if (socket === closedSocket) continue;
      try { socket.send(payload); } catch { socket.close(); }
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("WebSocket upgrade required", { status: 426 });
    }
    const pair = new WebSocketPair();
    const role = url.searchParams.get("role") === "control" ? "control" : "screen";
    this.ctx.acceptWebSocket(pair[1], [role]);
    this.broadcastStatus();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  webSocketMessage(ws, message) {
    if (!this.ctx.getTags(ws).includes("control")) return;
    let command;
    try {
      command = JSON.parse(message);
    } catch {
      return;
    }
    if (!command || !ALLOWED_COMMANDS.has(command.type)) return;
    const payload = JSON.stringify({ type: command.type });
    for (const socket of this.ctx.getWebSockets("screen")) {
      try { socket.send(payload); } catch { socket.close(); }
    }
  }

  webSocketClose(ws) {
    this.broadcastStatus(ws);
  }

  webSocketError(ws) {
    this.broadcastStatus(ws);
  }
}
