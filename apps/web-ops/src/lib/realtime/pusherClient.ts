// Minimal Pusher-protocol (v7) client for Laravel Reverb, on the browser WebSocket (S6-D23). Private channels
// only: each subscription is signed by the API (`authorize`, through @istigaba/api-client). Reconnects with
// backoff and re-authorizes every channel with the new socket id. Receives server events only (Reverb refuses
// client events). No data is stored: handlers get the parsed event and decide what to refetch.

export type RealtimeStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline';

export type ChannelHandler = (event: string, data: unknown) => void;

export interface PusherClientOptions {
  /** e.g. `ws://127.0.0.1:8080/app/<key>?protocol=7&client=istigaba-web&version=1.0` */
  url: string;
  /** Signs `private-<name>` for this socket; rejects when refused. */
  authorize: (socketId: string, channelName: string) => Promise<string>;
  onStatus: (status: RealtimeStatus) => void;
  /** Any server event delivered to a channel (used for "last updated"). */
  onEvent?: () => void;
  /** Injection points for tests. */
  createSocket?: (url: string) => WebSocket;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

interface Frame {
  event?: string;
  channel?: string;
  data?: unknown;
}

const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 15000];
const OFFLINE_RETRY_MS = 30000;
const PONG_TIMEOUT_MS = 30000;

/** Laravel broadcasts the payload as a JSON string inside `data`. */
function parse(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

export class PusherClient {
  private socket: WebSocket | null = null;
  private socketId: string | null = null;
  private readonly channels = new Map<string, Set<ChannelHandler>>();
  private attempts = 0;
  private stopped = true;
  private reconnectTimer: unknown = null;
  private activityTimer: unknown = null;
  private pongTimer: unknown = null;
  private activityTimeoutMs = 120000;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (id: unknown) => void;

  constructor(private readonly options: PusherClientOptions) {
    this.setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer =
      options.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  }

  connect(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.open('connecting');
  }

  disconnect(): void {
    this.stopped = true;
    this.clearAllTimers();
    const socket = this.socket;
    this.socket = null;
    this.socketId = null;
    socket?.close();
    this.options.onStatus('idle');
  }

  /** Subscribes to `private-<name>`; returns the unsubscribe function. */
  subscribe(name: string, handler: ChannelHandler): () => void {
    const channel = `private-${name}`;
    let handlers = this.channels.get(channel);
    if (!handlers) {
      handlers = new Set();
      this.channels.set(channel, handlers);
      if (this.socketId) void this.sendSubscribe(channel, this.socketId);
    }
    handlers.add(handler);
    return () => {
      const set = this.channels.get(channel);
      if (!set) return;
      set.delete(handler);
      if (set.size === 0) {
        this.channels.delete(channel);
        this.send({ event: 'pusher:unsubscribe', data: { channel } });
      }
    };
  }

  private open(status: RealtimeStatus): void {
    this.options.onStatus(status);
    const create = this.options.createSocket ?? ((url: string) => new WebSocket(url));
    const socket = create(this.options.url);
    this.socket = socket;
    socket.onmessage = (message: MessageEvent) => {
      if (this.socket === socket) this.receive(message.data);
    };
    socket.onclose = () => {
      if (this.socket === socket) this.lost();
    };
    socket.onerror = () => {
      // A close event always follows; reconnection is handled there.
    };
  }

  private receive(raw: unknown): void {
    let frame: Frame;
    try {
      frame = JSON.parse(String(raw)) as Frame;
    } catch {
      return;
    }
    this.resetActivity();
    const data = parse(frame.data);
    switch (frame.event) {
      case 'pusher:connection_established': {
        const established = data as { socket_id?: string; activity_timeout?: number };
        this.socketId = established.socket_id ?? null;
        if (established.activity_timeout)
          this.activityTimeoutMs = established.activity_timeout * 1000;
        this.attempts = 0;
        this.options.onStatus('connected');
        if (this.socketId) {
          for (const channel of this.channels.keys())
            void this.sendSubscribe(channel, this.socketId);
        }
        return;
      }
      case 'pusher:ping':
        this.send({ event: 'pusher:pong', data: {} });
        return;
      case 'pusher:pong':
        if (this.pongTimer !== null) this.clearTimer(this.pongTimer);
        this.pongTimer = null;
        return;
      case 'pusher:error':
      case 'pusher_internal:subscription_succeeded':
      case 'pusher:subscription_error':
      case undefined:
        return;
      default: {
        const handlers = frame.channel ? this.channels.get(frame.channel) : undefined;
        if (!handlers) return;
        this.options.onEvent?.();
        for (const handler of handlers) handler(frame.event, data);
      }
    }
  }

  private async sendSubscribe(channel: string, socketId: string): Promise<void> {
    try {
      const auth = await this.options.authorize(socketId, channel);
      if (this.socketId !== socketId || !this.channels.has(channel)) return;
      this.send({ event: 'pusher:subscribe', data: { channel, auth } });
    } catch {
      // Refused (403) or session ended: this channel stays silent; REST remains the source of truth.
    }
  }

  private send(frame: Frame): void {
    if (this.socket && this.socket.readyState === 1) this.socket.send(JSON.stringify(frame));
  }

  private resetActivity(): void {
    if (this.activityTimer !== null) this.clearTimer(this.activityTimer);
    this.activityTimer = this.setTimer(() => {
      this.send({ event: 'pusher:ping', data: {} });
      this.pongTimer = this.setTimer(() => this.socket?.close(), PONG_TIMEOUT_MS);
    }, this.activityTimeoutMs);
  }

  private lost(): void {
    this.socket = null;
    this.socketId = null;
    this.clearAllTimers();
    if (this.stopped) return;
    const delay = RECONNECT_DELAYS_MS[this.attempts];
    this.attempts += 1;
    this.options.onStatus(delay === undefined ? 'offline' : 'reconnecting');
    this.reconnectTimer = this.setTimer(() => {
      this.reconnectTimer = null;
      if (!this.stopped) this.open(delay === undefined ? 'offline' : 'reconnecting');
    }, delay ?? OFFLINE_RETRY_MS);
  }

  /** Retries at once (e.g. the browser came back online). */
  retryNow(): void {
    if (this.stopped || this.socket) return;
    if (this.reconnectTimer !== null) this.clearTimer(this.reconnectTimer);
    this.reconnectTimer = null;
    this.open('reconnecting');
  }

  private clearAllTimers(): void {
    for (const timer of [this.reconnectTimer, this.activityTimer, this.pongTimer]) {
      if (timer !== null) this.clearTimer(timer);
    }
    this.reconnectTimer = null;
    this.activityTimer = null;
    this.pongTimer = null;
  }
}

/** The Reverb URL from Vite env, or null when realtime is not configured (e.g. the Prism mock). */
export function reverbUrl(env: {
  VITE_REVERB_APP_KEY?: string;
  VITE_REVERB_HOST?: string;
  VITE_REVERB_PORT?: string;
  VITE_REVERB_SCHEME?: string;
}): string | null {
  const key = env.VITE_REVERB_APP_KEY?.trim();
  const host = env.VITE_REVERB_HOST?.trim();
  if (!key || !host) return null;
  const secure = (env.VITE_REVERB_SCHEME ?? 'https') === 'https';
  const port = env.VITE_REVERB_PORT?.trim() || (secure ? '443' : '80');
  return `${secure ? 'wss' : 'ws'}://${host}:${port}/app/${encodeURIComponent(key)}?protocol=7&client=istigaba-web&version=1.0&flash=false`;
}
