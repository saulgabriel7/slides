import { WS_MAX_PAYLOAD_BYTES } from '@slidehub/protocol';
import WebSocket from 'ws';
import type { ClientConnection, ConnectionFactory } from '../ports';

/** Conexão WebSocket do Receptor com o Servidor (fecha uma única vez, mesmo com error+close). */
export const createWsConnection: ConnectionFactory = (url): ClientConnection => {
  const ws = new WebSocket(url, { handshakeTimeout: 4000, perMessageDeflate: false, maxPayload: WS_MAX_PAYLOAD_BYTES });
  let closeCb: () => void = () => undefined;
  let closedOnce = false;
  const fireClose = () => {
    if (closedOnce) return;
    closedOnce = true;
    closeCb();
  };
  ws.on('error', () => fireClose());
  ws.on('close', () => fireClose());
  return {
    send: (data) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(data);
    },
    close: () => {
      try {
        ws.terminate();
      } catch {
        // já encerrado
      }
    },
    onOpen: (cb) => ws.on('open', cb),
    onMessage: (cb) => ws.on('message', (data) => cb(data.toString())),
    onClose: (cb) => {
      closeCb = cb;
    }
  };
};
