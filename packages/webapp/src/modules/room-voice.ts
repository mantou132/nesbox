import { isMtApp } from '@nesbox/mtapp';
import { configure } from 'src/configure';
import { globalEvents, type VoiceSignalDetail } from 'src/constants';
import { ScVoiceMsgKind } from 'src/generated/graphql';
import { i18n } from 'src/i18n/basic';
import { icons } from 'src/icons';
import { logger } from 'src/logger';
import { sendVoiceMsg } from 'src/services/api';

export const voiceStore = createStore<{ audioLevel: Record<number, number> }>({
  audioLevel: {},
});

@customElement('m-room-voice')
@connectStore(configure)
export class MVoiceRoomElement extends GemElement {
  #state = createState({ joined: false });

  toggleVoice = () => {
    this.#state({ joined: !this.#state.joined });
  };

  @effect((i) => [configure.user?.playing?.id, i.#state.joined])
  #reset = () => {
    const roomId = configure.user?.playing?.id;
    if (roomId && this.#state.joined) {
      const peerConnection = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun3.l.google.com:19302' }],
      });
      logger.info('RTCPeerConnection', peerConnection);

      const players = new Map<MediaStreamTrack, HTMLAudioElement>();
      const stopPlaying = (track: MediaStreamTrack) => {
        const audio = players.get(track);
        if (!audio) return;
        audio.pause();
        audio.srcObject = null;
        players.delete(track);
      };
      const pendingIce: RTCIceCandidateInit[] = [];
      let senderTrackIds: string[] = [];
      let userMediaStream: MediaStream | undefined;
      const closeVoice = (err?: unknown) => {
        if (peerConnection.signalingState === 'closed') return;
        if (err) logger.error(err);
        this.#state({ joined: false });
      };

      const join = async () => {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, sampleRate: 11025 } });
        if (peerConnection.signalingState === 'closed') {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        userMediaStream = stream;
        stream.getTracks().forEach((track) => peerConnection.addTrack(track, stream));
        await peerConnection.setLocalDescription(await peerConnection.createOffer());
        await sendVoiceMsg(ScVoiceMsgKind.Offer, peerConnection.localDescription!);
      };
      join().catch(closeVoice);

      peerConnection.addEventListener('iceconnectionstatechange', () => {
        logger.info(`voice iceConnectionState ${peerConnection.iceConnectionState}`);
        if (
          peerConnection.iceConnectionState === 'disconnected' ||
          peerConnection.iceConnectionState === 'failed' ||
          peerConnection.iceConnectionState === 'closed'
        ) {
          closeVoice();
        }
      });

      peerConnection.addEventListener('track', ({ track, streams }) => {
        // A speaker can join after playback has started on the shared remote stream.
        stopPlaying(track);
        const audio = new Audio();
        players.set(track, audio);
        audio.srcObject = new MediaStream([track]);
        audio.play().catch((err) => {
          if (players.has(track)) closeVoice(err);
        });
        if (streams[0]) streams[0].onremovetrack = (event) => stopPlaying(event.track);
      });

      peerConnection.addEventListener('icecandidate', ({ candidate }) => {
        if (candidate) sendVoiceMsg(ScVoiceMsgKind.Ice, candidate).catch(logger.error);
      });

      peerConnection.addEventListener('icecandidateerror', (event) => {
        logger.error(event);
      });

      const addIce = (ice: RTCIceCandidateInit) => peerConnection.addIceCandidate(ice).catch(logger.error);
      const handleVoiceMsg = async ({ detail }: CustomEvent<VoiceSignalDetail>) => {
        if (roomId !== detail.roomId) return;
        const { signal } = detail;
        if ('type' in signal) {
          try {
            await peerConnection.setRemoteDescription(signal);
            senderTrackIds = signal.senderTrackIds;
            pendingIce.splice(0).forEach(addIce);
            if (signal.type === 'offer') {
              await peerConnection.setLocalDescription(await peerConnection.createAnswer());
              await sendVoiceMsg(ScVoiceMsgKind.Answer, peerConnection.localDescription!);
            }
          } catch (err) {
            closeVoice(err);
          }
        } else if (peerConnection.remoteDescription) {
          addIce(signal);
        } else {
          pendingIce.push(signal);
        }
      };

      addEventListener(globalEvents.VOICE_SIGNAL, handleVoiceMsg);

      const intervalTimer = setInterval(async () => {
        if (!['connected', 'completed'].includes(peerConnection.iceConnectionState)) return;
        const stats = await peerConnection.getStats();
        if (peerConnection.signalingState === 'closed') return;
        const transceivers = peerConnection.getTransceivers();
        const audioLevel: Record<number, number> = {};
        for (const stat of stats.values()) {
          if (stat.type === 'inbound-rtp') {
            const index = transceivers.findIndex(
              (t) => t.mid === stat.mid || t.receiver.track.id === stat.trackIdentifier,
            );
            const userId = senderTrackIds[index];
            if (userId) audioLevel[Number(userId)] = stat.audioLevel || 0;
          } else if (stat.type === 'media-source' && configure.user) {
            audioLevel[configure.user.id] = stat.audioLevel || 0;
          }
        }
        voiceStore({ audioLevel });
      }, 60);

      return () => {
        voiceStore({ audioLevel: {} });
        clearInterval(intervalTimer);
        players.forEach((_, track) => stopPlaying(track));
        userMediaStream?.getTracks().forEach((track) => track.stop());
        removeEventListener(globalEvents.VOICE_SIGNAL, handleVoiceMsg);
        peerConnection.close();
      };
    }
  };

  render = () => {
    const { joined } = this.#state;
    return html`
      <nesbox-tooltip
        .content=${joined ? i18n.get('tooltip.room.stopVoice') : i18n.get('tooltip.room.startVoice')}
        position=${isMtApp ? 'bottomRight' : 'topRight'}
      >
        <dy-use class="icon" @click=${this.toggleVoice} .element=${joined ? icons.mic : icons.micOff}></dy-use>
      </nesbox-tooltip>
    `;
  };
}
