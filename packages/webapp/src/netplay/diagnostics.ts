// Only export selected metrics. Raw ICE reports contain network addresses.
function selectedPath(stats: RTCStatsReport) {
  let pair: RTCIceCandidatePairStats | undefined;
  for (const stat of stats.values()) {
    if (stat.type === 'transport' && stat.selectedCandidatePairId) {
      pair = stats.get(stat.selectedCandidatePairId);
      break;
    }
    // Older browsers expose the selection on the pair itself.
    if (stat.type === 'candidate-pair' && stat.selected) pair = stat;
  }
  if (!pair) return {};

  const local = stats.get(pair.localCandidateId);
  const remote = stats.get(pair.remoteCandidateId);
  return {
    path: [local?.candidateType, remote?.candidateType].includes('relay')
      ? 'relay'
      : local?.candidateType && remote?.candidateType
        ? 'direct'
        : undefined,
    clientCandidate: local?.candidateType,
    hostCandidate: remote?.candidateType,
    protocol: local?.protocol,
    clientRelayProtocol: local?.relayProtocol,
    hostRelayProtocol: remote?.relayProtocol,
    iceRttMs: pair.currentRoundTripTime == null ? undefined : Math.round(pair.currentRoundTripTime * 1000),
    clientAvailableOutgoingBps: pair.availableOutgoingBitrate,
  };
}

type Sample = ReturnType<typeof selectedPath> & {
  time: string;
  connection: number;
  iceState: RTCIceConnectionState;
  intervalMs: number;
  frames: number;
  frameBytes: number;
  qoiBytes: number;
  maxFrameGapMs?: number;
  clientQueueBytes: number;
  pingMs?: number;
  hostQueueBytes?: number;
};

export class NetplayDiagnostics {
  #samples: Sample[] = [];
  #connection = 0;
  #start = 0;
  #frames = 0;
  #bytes = 0;
  #qoiBytes = 0;
  #lastFrame = 0;
  #maxGap = 0;
  #reply?: Pick<Sample, 'pingMs' | 'hostQueueBytes'>;

  connected() {
    this.#connection++;
    this.#start = performance.now();
    this.#frames = this.#bytes = this.#qoiBytes = this.#lastFrame = this.#maxGap = 0;
    this.#reply = undefined;
  }

  frame(bytes: number, qoiBytes: number) {
    const now = performance.now();
    if (this.#lastFrame) this.#maxGap = Math.max(this.#maxGap, now - this.#lastFrame);
    this.#lastFrame = now;
    this.#frames++;
    this.#bytes += bytes;
    this.#qoiBytes += qoiBytes;
  }

  reply(pingMs: number, hostQueueBytes?: number) {
    this.#reply = { pingMs, hostQueueBytes };
  }

  sample(conn: RTCPeerConnection, channel: RTCDataChannel) {
    const now = performance.now();
    const sample: Sample = {
      time: new Date().toISOString(),
      connection: this.#connection,
      iceState: conn.iceConnectionState,
      intervalMs: Math.round(now - this.#start),
      frames: this.#frames,
      frameBytes: this.#bytes,
      qoiBytes: this.#qoiBytes,
      maxFrameGapMs: Math.round(this.#maxGap) || undefined,
      clientQueueBytes: channel.bufferedAmount,
      ...this.#reply,
    };
    this.#start = now;
    this.#frames = this.#bytes = this.#qoiBytes = this.#maxGap = 0;
    this.#reply = undefined;
    this.#samples.push(sample);
    if (this.#samples.length > 60) this.#samples.shift();

    conn
      .getStats?.()
      .then((stats) => Object.assign(sample, selectedPath(stats)))
      .catch(() => {
        // Keep application metrics if stats are unavailable during shutdown.
      });
  }

  report() {
    return JSON.stringify({ version: 1, samples: this.#samples });
  }
}
