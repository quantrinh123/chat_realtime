import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;
let lastToken: string | null = null;

export function getSocket(): Socket {
  const token =
    typeof window !== "undefined"
      ? window.localStorage.getItem("accessToken")
      : null;

  // Nếu đổi user (token thay đổi) thì phải recreate socket,
  // nếu không sẽ gửi message dưới identity cũ.
  if (socket && token !== lastToken) {
    try {
      socket.disconnect();
    } catch {
      // ignore
    }
    socket = null;
  }

  if (socket) return socket;

  socket = io("http://localhost:3000/chat", {
    transports: ["websocket"],
    auth: token ? { token } : {},
  });
  lastToken = token;

  return socket;
}

