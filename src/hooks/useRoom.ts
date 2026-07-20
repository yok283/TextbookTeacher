import { useCallback, useEffect, useRef, useState } from "react";
import type { ServerMessage } from "../types";
import type { Connection, Role } from "../lib/session";

export function useRoom(role: Role, roomId: string, onMessage: (message: ServerMessage) => void) {
  const socketRef = useRef<WebSocket | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");
  const [peerPresent, setPeerPresent] = useState(false);
  useEffect(() => {
    let disposed = false;
    let timer: number | undefined;
    const connect = () => {
      if (disposed) return;
      setConnection("connecting");
      const protocol = window.location.protocol === "https:" ? "wss" : "ws";
      const socket = new WebSocket(`${protocol}://${window.location.host}/ws`);
      socketRef.current = socket;
      socket.onopen = () => socket.send(JSON.stringify({ type: "join", roomId, role }));
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as ServerMessage;
          if (message.type === "joined") { setConnection("connected"); setPeerPresent(message.peerPresent); }
          if (message.type === "peer") setPeerPresent(message.connected && message.role !== role);
          onMessage(message);
        } catch {
          setConnection("offline");
        }
      };
      socket.onerror = () => setConnection("offline");
      socket.onclose = () => {
        if (disposed) return;
        setConnection("offline");
        timer = window.setTimeout(connect, 1800);
      };
    };
    connect();
    return () => {
      disposed = true;
      if (timer) window.clearTimeout(timer);
      socketRef.current?.close();
    };
  }, [role, roomId, onMessage]);
  const send = useCallback((payload: object) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) return false;
    socketRef.current.send(JSON.stringify(payload));
    return true;
  }, []);
  return { connection, peerPresent, send };
}
