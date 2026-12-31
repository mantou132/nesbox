use juniper::{FieldResult, GraphQLEnum, GraphQLInputObject};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::{mpsc, oneshot, Notify};
use tokio::time::timeout;

use webrtc::api::interceptor_registry::register_default_interceptors;
use webrtc::api::media_engine::MediaEngine;
use webrtc::api::APIBuilder;
use webrtc::ice_transport::ice_candidate::RTCIceCandidateInit;
use webrtc::ice_transport::ice_server::RTCIceServer;
use webrtc::interceptor::registry::Registry;
use webrtc::peer_connection::configuration::RTCConfiguration;
use webrtc::peer_connection::peer_connection_state::RTCPeerConnectionState;
use webrtc::peer_connection::sdp::sdp_type::RTCSdpType;
use webrtc::peer_connection::sdp::session_description::RTCSessionDescription;
use webrtc::peer_connection::signaling_state::RTCSignalingState;
use webrtc::peer_connection::RTCPeerConnection;
use webrtc::rtp_transceiver::rtp_codec::RTPCodecType;
use webrtc::rtp_transceiver::rtp_transceiver_direction::RTCRtpTransceiverDirection::{
    Inactive, Sendonly,
};
use webrtc::rtp_transceiver::RTCRtpTransceiverInit;
use webrtc::track::track_local::track_local_static_rtp::TrackLocalStaticRTP;
use webrtc::track::track_local::{TrackLocal, TrackLocalWriter};
use webrtc::Error;

#[derive(GraphQLEnum)]
pub enum ScVoiceMsgKind {
    Offer,
    Answer,
    Ice,
}

#[derive(GraphQLInputObject)]
pub struct ScVoiceMsgReq {
    pub json: String,
    pub kind: ScVoiceMsgKind,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SdpExt {
    #[serde(flatten)]
    description: RTCSessionDescription,
    sender_track_ids: Vec<String>,
}

enum Signal {
    Answer(Box<RTCSessionDescription>),
    Ice(RTCIceCandidateInit),
}

type Track = Arc<dyn TrackLocal + Send + Sync>;
type Room = HashMap<i32, Member>;

struct Member {
    session: Arc<Session>,
    offer: Option<oneshot::Sender<RTCSessionDescription>>,
    signals: mpsc::Sender<Signal>,
    track: Option<Track>,
}

struct Session {
    room_id: i32,
    user_id: i32,
    tracks_changed: Notify,
    callback: Box<dyn Fn(String) + Send + Sync>,
}

lazy_static! {
    static ref ROOMS: Mutex<HashMap<i32, Room>> = Mutex::new(HashMap::new());
}

fn notify_tracks(room: &Room, user_id: i32) {
    for (&id, member) in room {
        if id != user_id {
            member.session.tracks_changed.notify_one();
        }
    }
}

// Dropping the last signal sender wakes the connection task, which owns close().
pub fn close_voice_room(room_id: i32) {
    ROOMS.lock().unwrap().remove(&room_id);
}

pub fn leave_voice(room_id: i32, user_id: i32) {
    remove_member(room_id, user_id, None);
}

fn remove_member(room_id: i32, user_id: i32, expected: Option<&Arc<Session>>) {
    let mut rooms = ROOMS.lock().unwrap();
    let Some(room) = rooms.get_mut(&room_id) else {
        return;
    };
    let Some(member) = room.get(&user_id) else {
        return;
    };
    // A late callback must never remove a replacement connection.
    if expected.is_some_and(|session| !Arc::ptr_eq(&member.session, session)) {
        return;
    }
    room.remove(&user_id);
    if room.is_empty() {
        rooms.remove(&room_id);
    } else {
        notify_tracks(room, user_id);
    }
}

impl Member {
    fn new(room_id: i32, user_id: i32, callback: impl Fn(String) + Send + Sync + 'static) -> Self {
        let session = Arc::new(Session {
            room_id,
            user_id,
            tracks_changed: Notify::new(),
            callback: Box::new(callback),
        });
        let (tx, rx) = mpsc::channel(64);
        let (offer_tx, offer_rx) = oneshot::channel();
        let peer = session.clone();
        tokio::spawn(async move {
            if let Err(err) = peer.run(offer_rx, rx).await {
                log::warn!("voice room {room_id} user {user_id}: {err}");
            }
            peer.leave();
        });
        Self {
            session,
            offer: Some(offer_tx),
            signals: tx,
            track: None,
        }
    }
}

impl Session {
    fn send(self: &Arc<Self>, message: &impl Serialize) {
        // ICE gathering may still finish after a reconnect.
        let current = ROOMS
            .lock()
            .unwrap()
            .get(&self.room_id)
            .and_then(|room| room.get(&self.user_id))
            .is_some_and(|member| Arc::ptr_eq(&member.session, self));
        if current {
            match serde_json::to_string(message) {
                Ok(json) => (self.callback)(json),
                Err(err) => log::warn!("voice signal: {err}"),
            }
        }
    }

    fn publish(self: &Arc<Self>, track: Track) {
        let mut rooms = ROOMS.lock().unwrap();
        let Some(room) = rooms.get_mut(&self.room_id) else {
            return;
        };
        if let Some(member) = room
            .get_mut(&self.user_id)
            .filter(|m| Arc::ptr_eq(&m.session, self))
        {
            member.track = Some(track);
            notify_tracks(room, self.user_id);
        }
    }

    fn leave(self: &Arc<Self>) {
        remove_member(self.room_id, self.user_id, Some(self));
    }

    fn tracks(&self) -> Vec<Track> {
        let rooms = ROOMS.lock().unwrap();
        rooms
            .get(&self.room_id)
            .into_iter()
            .flatten()
            .filter(|(&id, _)| id != self.user_id)
            .filter_map(|(_, m)| m.track.clone())
            .collect()
    }

    async fn run(
        self: &Arc<Self>,
        offer: oneshot::Receiver<RTCSessionDescription>,
        signals: mpsc::Receiver<Signal>,
    ) -> Result<(), Error> {
        // ICE and SDP arrive over separate HTTP requests. Don't allocate a peer
        // connection until we have an offer, and expire orphaned ICE queues.
        let Ok(Ok(offer)) = timeout(Duration::from_secs(10), offer).await else {
            return Ok(());
        };

        if signals.is_closed() {
            return Ok(());
        }

        let mut media = MediaEngine::default();
        media.register_default_codecs()?;
        let registry = register_default_interceptors(Registry::new(), &mut media)?;
        let api = APIBuilder::new()
            .with_media_engine(media)
            .with_interceptor_registry(registry)
            .build();
        let conn = api
            .new_peer_connection(RTCConfiguration {
                ice_servers: vec![RTCIceServer {
                    urls: vec!["stun:stun.l.google.com:19302".to_owned()],
                    ..Default::default()
                }],
                ..Default::default()
            })
            .await?;

        let result = self.negotiate(&conn, offer, signals).await;
        conn.close().await?;
        result
    }

    async fn send_description(
        self: &Arc<Self>,
        conn: &RTCPeerConnection,
        description: RTCSessionDescription,
    ) -> Result<(), Error> {
        conn.set_local_description(description).await?;
        if let Some(description) = conn.local_description().await {
            let mut sender_track_ids = Vec::new();
            for transceiver in conn.get_transceivers().await {
                // Keep the transceiver index even for a receive-only or inactive track.
                let track = transceiver.sender().await.track().await;
                let id = track
                    .filter(|_| transceiver.direction().has_send())
                    .map(|t| t.id().to_owned())
                    .unwrap_or_default();
                sender_track_ids.push(id);
            }
            self.send(&SdpExt {
                description,
                sender_track_ids,
            });
        }
        Ok(())
    }

    async fn negotiate(
        self: &Arc<Self>,
        conn: &RTCPeerConnection,
        offer: RTCSessionDescription,
        mut signals: mpsc::Receiver<Signal>,
    ) -> Result<(), Error> {
        let session = self.clone();
        conn.on_peer_connection_state_change(Box::new(move |state| {
            match state {
                RTCPeerConnectionState::Connected => session.tracks_changed.notify_one(),
                RTCPeerConnectionState::Failed
                | RTCPeerConnectionState::Disconnected
                | RTCPeerConnectionState::Closed => session.leave(),
                _ => (),
            }
            Box::pin(async {})
        }));

        let session = self.clone();
        conn.on_track(Box::new(move |remote, _, _| {
            if remote.kind() == RTPCodecType::Audio {
                let local = Arc::new(TrackLocalStaticRTP::new(
                    remote.codec().capability,
                    session.user_id.to_string(),
                    "webrtc-rs".to_owned(),
                ));
                session.publish(local.clone());
                tokio::spawn(async move {
                    while let Ok((packet, _)) = remote.read_rtp().await {
                        if let Err(err) = local.write_rtp(&packet).await {
                            // One listener can disconnect while the others are still playing.
                            log::debug!("voice RTP write: {err}");
                        }
                    }
                });
            }
            Box::pin(async {})
        }));

        let session = self.clone();
        conn.on_ice_candidate(Box::new(move |candidate| {
            if let Some(candidate) = candidate {
                match candidate.to_json() {
                    Ok(mut ice) => {
                        // webrtc-rs supplies an empty mid. Use the first media line instead.
                        ice.sdp_mid = None;
                        session.send(&ice);
                    }
                    Err(err) => log::warn!("voice ICE: {err}"),
                }
            }
            Box::pin(async {})
        }));

        conn.set_remote_description(offer).await?;
        let answer = conn.create_answer(None).await?;
        self.send_description(conn, answer).await?;

        // Only this task changes SDP. Coalesce membership changes while an offer
        // is outstanding, then reconcile with the latest room snapshot.
        while !signals.is_closed() {
            tokio::select! {
                signal = signals.recv() => match signal {
                    None => break,
                    Some(Signal::Ice(candidate)) => {
                        if let Err(err) = conn.add_ice_candidate(candidate).await {
                            log::debug!("voice ICE candidate: {err}");
                        }
                    }
                    Some(Signal::Answer(answer)) => {
                        if conn.signaling_state() == RTCSignalingState::HaveLocalOffer {
                            conn.set_remote_description(*answer).await?;
                        }
                    }
                },
                _ = self.tracks_changed.notified(), if conn.signaling_state() == RTCSignalingState::Stable => {
                    if conn.connection_state() == RTCPeerConnectionState::Connected
                        && sync_tracks(conn, self.tracks()).await? {
                        let offer = conn.create_offer(None).await?;
                        self.send_description(conn, offer).await?;
                    }
                }
            }
        }
        Ok(())
    }
}

async fn sync_tracks(conn: &RTCPeerConnection, mut tracks: Vec<Track>) -> Result<bool, Error> {
    let mut changed = false;
    // A stopped sender cannot be restarted, and a second transceiver with the
    // same msid is invalid SDP. Keep one slot per speaker for the connection.
    for transceiver in conn.get_transceivers().await {
        let sender = transceiver.sender().await;
        let Some(track) = sender.track().await else {
            continue;
        };
        let direction = if let Some(index) = tracks.iter().position(|t| t.id() == track.id()) {
            let current = tracks.swap_remove(index);
            if !Arc::ptr_eq(&current, &track) {
                sender.replace_track(Some(current)).await?;
            }
            Sendonly
        } else {
            Inactive
        };
        if transceiver.direction() != direction {
            transceiver.set_direction(direction).await;
            changed = true;
        }
    }
    for track in tracks {
        let transceiver = conn
            .add_transceiver_from_track(
                track,
                Some(RTCRtpTransceiverInit {
                    direction: Sendonly,
                    send_encodings: vec![],
                }),
            )
            .await?;
        // Keep outgoing RTP sequence numbers continuous across replace_track.
        transceiver.sender().await.enable_seq_transformer()?;
        changed = true;
    }
    Ok(changed)
}

pub fn handle_msg(
    user_id: i32,
    room_id: i32,
    input: ScVoiceMsgReq,
    callback: impl Fn(String) + Send + Sync + 'static,
) -> FieldResult<()> {
    let new_member = || Member::new(room_id, user_id, callback);
    let signal = match input.kind {
        ScVoiceMsgKind::Offer => {
            let offer: RTCSessionDescription = serde_json::from_str(&input.json)?;
            if offer.sdp_type != RTCSdpType::Offer {
                return Err("Expected a voice offer".into());
            }
            let mut rooms = ROOMS.lock().unwrap();
            let room = rooms.entry(room_id).or_default();
            if room.get(&user_id).is_some_and(|m| m.offer.is_none()) {
                room.remove(&user_id);
                notify_tracks(room, user_id);
            }
            let member = room.entry(user_id).or_insert_with(new_member);
            if let Some(tx) = member.offer.take() {
                tx.send(offer).map_err(|_| "Voice offer expired")?;
            }
            return Ok(());
        }
        ScVoiceMsgKind::Answer => {
            let answer: Box<RTCSessionDescription> = serde_json::from_str(&input.json)?;
            if answer.sdp_type != RTCSdpType::Answer {
                return Err("Expected a voice answer".into());
            }
            Signal::Answer(answer)
        }
        ScVoiceMsgKind::Ice => Signal::Ice(serde_json::from_str(&input.json)?),
    };

    let mut rooms = ROOMS.lock().unwrap();
    let member = match signal {
        Signal::Ice(_) => rooms
            .entry(room_id)
            .or_default()
            .entry(user_id)
            .or_insert_with(new_member),
        Signal::Answer(_) => {
            let Some(member) = rooms.get(&room_id).and_then(|room| room.get(&user_id)) else {
                return Ok(());
            };
            member
        }
    };
    member
        .signals
        .try_send(signal)
        .map_err(|err| err.to_string().into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn late_callbacks_cannot_signal_or_remove_a_replacement() {
        let (tx, mut rx) = mpsc::unbounded_channel();
        let join = || {
            let tx = tx.clone();
            // Queue a candidate before the offer so this test requires no sockets.
            let input = ScVoiceMsgReq {
                kind: ScVoiceMsgKind::Ice,
                json: r#"{"candidate":"candidate:1 1 udp 1 127.0.0.1 1234 typ host"}"#.into(),
            };
            handle_msg(1, 2, input, move |json| tx.send(json).unwrap()).unwrap();
            ROOMS.lock().unwrap()[&2][&1].session.clone()
        };
        let old = join();
        leave_voice(2, 1);
        let current = join();
        old.send(&"stale");
        old.leave();
        current.send(&"current");
        assert_eq!(rx.try_recv().unwrap(), r#""current""#);

        close_voice_room(2);
        current.send(&"closed");
        assert!(rx.try_recv().is_err());
        assert!(!ROOMS.lock().unwrap().contains_key(&2));
    }
}
