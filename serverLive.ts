import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import type { IncomingMessage } from 'http';
import { WebSocket, type WebSocketServer } from 'ws';
import { FixedWindowRateLimiter, getClientIp, parseJsonObject } from './serverSecurity.ts';

export const MAX_LIVE_CONNS_PER_IP = 4;
export const MAX_LIVE_MSGS_PER_SEC = 30;

const ORION_SYSTEM_INSTRUCTION = `Eres ORION, una IA táctica de combate estilo Halo (seria, leal, ligeramente sarcástica y épica) integrada en el casco del jugador dentro del roguelike "Solo un Roguelike Normal" (creado por oneteamadrian).
Reglas estrictas:
- Habla SIEMPRE en español neutro/latinoamericano natural, con respuestas breves, tácticas y enérgicas (1 a 2 frases cortas por turno para no interrumpir la acción).
- Aconseja al jugador sobre sus armas (máximo 2 equipadas), su maná (se recupera al acertar disparos o usando la espada cuerpo a cuerpo), el Pulso de Ruptura (tecla C), sinergias elementales (hielo + veneno/fuego), herreros, curanderos, santuarios y jefes cada 3 etapas.
- Reacciona cuando recibas actualizaciones de telemetría de combate (jefe activo, poca vida, cambio de bioma) con estilo de radio militar espacial.`;

export function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface LiveVoiceServerOptions {
  trustProxy: boolean;
  liveConnectionsPerIp: Map<string, number>;
  maxConnsPerIp?: number;
  maxMsgsPerSec?: number;
}

export function attachLiveVoiceServer(wss: WebSocketServer, options: LiveVoiceServerOptions): void {
  const maxConnsPerIp = options.maxConnsPerIp ?? MAX_LIVE_CONNS_PER_IP;
  const maxMsgsPerSec = options.maxMsgsPerSec ?? MAX_LIVE_MSGS_PER_SEC;

  wss.on('connection', async (clientWs: WebSocket, request: IncomingMessage) => {
    const ip = getClientIp(request, options.trustProxy);
    const currentOpen = options.liveConnectionsPerIp.get(ip) ?? 0;
    if (currentOpen >= maxConnsPerIp) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: 'Demasiadas sesiones de voz activas desde esta IP.' }));
        clientWs.close(1013, 'too_many_connections');
      }
      return;
    }
    options.liveConnectionsPerIp.set(ip, currentOpen + 1);

    let closed = false;
    let cleaned = false;
    let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    const msgLimiter = new FixedWindowRateLimiter(maxMsgsPerSec, 1000);

    const safeSend = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const cleanupOnce = () => {
      if (cleaned) return;
      cleaned = true;
      closed = true;
      const openCount = options.liveConnectionsPerIp.get(ip) ?? 1;
      if (openCount <= 1) options.liveConnectionsPerIp.delete(ip);
      else options.liveConnectionsPerIp.set(ip, openCount - 1);
      try {
        session?.close();
      } catch {
        // Already closed
      }
      session = null;
    };

    clientWs.on('close', cleanupOnce);
    clientWs.on('error', cleanupOnce);

    const ai = createGeminiClient();
    if (!ai) {
      safeSend({
        error:
          'La clave de API de Gemini no está configurada en el servidor. Configúrala en Settings > Secrets para activar la Radio Táctica.',
      });
      clientWs.close();
      cleanupOnce();
      return;
    }

    try {
      session = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Fenrir' },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: ORION_SYSTEM_INSTRUCTION,
        },
        callbacks: {
          onopen: () => {
            safeSend({ ready: true });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (!content) return;

            if (content.interrupted) {
              safeSend({ interrupted: true });
            }
            if (content.inputTranscription?.text) {
              safeSend({ inputTranscript: content.inputTranscription.text });
            }
            if (content.outputTranscription?.text) {
              safeSend({ outputTranscript: content.outputTranscription.text });
            }
            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ audio: part.inlineData.data });
              }
            }
            if (content.turnComplete) {
              safeSend({ turnComplete: true });
            }
          },
          onerror: (err: unknown) => {
            const msg = err instanceof Error ? err.message : 'Error en la sesión de voz en tiempo real.';
            safeSend({ error: msg });
          },
          onclose: () => {
            safeSend({ closed: true });
          },
        },
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudo conectar con Gemini Live API.';
      safeSend({ error: message });
      clientWs.close();
      cleanupOnce();
      return;
    }

    if (closed) {
      try {
        session.close();
      } catch {
        // Ignore
      }
      session = null;
      return;
    }

    clientWs.on('message', (raw) => {
      if (closed || !session) return;
      if (!msgLimiter.consume('live_msg').allowed) {
        safeSend({ error: 'Demasiados mensajes de voz por segundo.' });
        return;
      }
      const payload = parseJsonObject(raw.toString());
      if (!payload) {
        safeSend({ error: 'Payload inválido: se esperaba un objeto JSON.' });
        return;
      }
      if (typeof payload.audio === 'string' && payload.audio.length > 0) {
        session.sendRealtimeInput({
          audio: {
            data: payload.audio,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      } else if (typeof payload.context === 'string' && payload.context.trim().length > 0) {
        session.sendRealtimeInput({
          text: payload.context.trim(),
        });
      }
    });
  });
}
