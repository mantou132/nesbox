use crate::{db::root::DB_POOL, schemas::lobby::leave_lobby};
use chrono::{DateTime, Utc};

use super::{
    friend::get_friend_ids, friend::ScFriend, game::ScGame, invite::ScInvite,
    lobby::ScLobbyMessage, message::ScMessage, record::pause_game, room::ScRoomBasic,
    user::get_user_basic, user::is_guest_user, user::ScUserBasic,
};
use juniper::{GraphQLInputObject, GraphQLObject};
use std::collections::HashMap;
use std::sync::RwLock;
use tokio::sync::{
    broadcast::{self, Receiver, Sender},
    oneshot,
};

#[derive(GraphQLObject, Debug, Clone, Default, Builder)]
#[builder(setter(strip_option), default)]
pub struct ScNotifyMessage {
    new_message: Option<ScMessage>,
    lobby_message: Option<ScLobbyMessage>,
    new_game: Option<ScGame>,
    update_room: Option<ScRoomBasic>,
    delete_room: Option<i32>,
    new_invite: Option<ScInvite>,
    delete_invite: Option<i32>,
    apply_friend: Option<ScFriend>,
    accept_friend: Option<ScFriend>,
    delete_friend: Option<i32>,
    favorite: Option<i32>,
    delete_favorite: Option<i32>,
    update_user: Option<ScUserBasic>,
    send_signal: Option<ScSignal>,
    login: Option<bool>,
    voice_signal: Option<ScVoiceSignal>,
}

#[derive(GraphQLObject, Debug, Clone)]
pub struct ScVoiceSignal {
    pub room_id: i32,
    pub json: String,
}

#[derive(GraphQLObject, Debug, Clone)]
pub struct ScSignal {
    pub user_id: i32,
    pub json: String,
}
#[derive(GraphQLInputObject)]
pub struct ScNewSignal {
    pub target_id: i32,
    pub json: String,
}

#[derive(Default)]
struct NotifyState {
    online: HashMap<i32, (Sender<ScNotifyMessage>, DateTime<Utc>, usize)>,
    pending_disconnects: HashMap<i32, (u64, oneshot::Sender<()>)>,
    next_generation: u64,
}

impl NotifyState {
    fn connect(&mut self, user_id: i32) -> Receiver<ScNotifyMessage> {
        // Dropping the pending sender cancels the previous cleanup.
        self.pending_disconnects.remove(&user_id);
        let online = self.online.entry(user_id).or_insert_with(|| {
            log::debug!("{} is online", user_id);
            // Trickle ICE can produce several candidates per network interface at once.
            (broadcast::channel(32).0, Utc::now(), 0)
        });
        online.2 += 1;
        online.0.subscribe()
    }

    fn disconnect(&mut self, user_id: i32) -> Option<(DateTime<Utc>, u64, oneshot::Receiver<()>)> {
        let online = self.online.get_mut(&user_id)?;
        online.2 -= 1;
        if online.2 > 0 {
            return None;
        }
        let time = online.1;
        self.online.remove(&user_id);
        let generation = self.next_generation;
        self.next_generation = self.next_generation.wrapping_add(1);
        let (cancel, cancelled) = oneshot::channel();
        self.pending_disconnects.insert(user_id, (generation, cancel));
        Some((time, generation, cancelled))
    }

    // A cleanup may claim its disconnect only if no later reconnect/disconnect occurred.
    fn finish_disconnect(&mut self, user_id: i32, generation: u64) -> bool {
        if self.pending_disconnects.get(&user_id).map(|pending| pending.0) != Some(generation) {
            return false;
        }
        self.pending_disconnects.remove(&user_id);
        true
    }
}

lazy_static! {
    static ref NOTIFY_MAP: RwLock<NotifyState> = RwLock::new(NotifyState::default());
}

pub fn notify(user_id: i32, msg: ScNotifyMessage) {
    let map = NOTIFY_MAP.read().unwrap();
    map.online.get(&user_id).and_then(|sender| sender.0.send(msg).ok());
}

pub fn notify_ids(ids: Vec<i32>, msg: ScNotifyMessage) {
    let map = NOTIFY_MAP.read().unwrap();
    for user_id in ids {
        map.online.get(&user_id)
            .and_then(|sender| sender.0.send(msg.clone()).ok());
    }
}

pub fn notify_all(msg: ScNotifyMessage) {
    let map = NOTIFY_MAP.read().unwrap();
    for (sender, _, _) in map.online.values() {
        sender.send(msg.clone()).ok();
    }
}

pub fn get_online_time(user_id: i32) -> Option<DateTime<Utc>> {
    let map = NOTIFY_MAP.read().unwrap();
    map.online.get(&user_id).map(|sender| sender.1)
}

pub fn get_online_count() -> i32 {
    NOTIFY_MAP.read().unwrap().online.len().try_into().unwrap()
}

pub fn has_user(user_id: i32) -> bool {
    let map = NOTIFY_MAP.read().unwrap();
    map.online.contains_key(&user_id)
}

pub struct NoyifyReceiver(pub Receiver<ScNotifyMessage>, pub i32);

pub fn get_receiver(user_id: i32) -> NoyifyReceiver {
    NoyifyReceiver(NOTIFY_MAP.write().unwrap().connect(user_id), user_id)
}

impl Drop for NoyifyReceiver {
    fn drop(&mut self) {
        let user_id = self.1;
        let disconnect = NOTIFY_MAP.write().unwrap().disconnect(user_id);
        let Some((time, generation, cancelled)) = disconnect else {
            return;
        };
        log::debug!("{} is offline", user_id);
        let deadline = tokio::time::Instant::now() + std::time::Duration::from_secs(120);

        leave_lobby(user_id);

        let mut conn = DB_POOL.get().unwrap();
        if let Ok(user) = get_user_basic(&mut conn, user_id) {
            notify_ids(
                get_friend_ids(&mut conn, user_id),
                ScNotifyMessageBuilder::default()
                    .update_user(user.clone())
                    .build()
                    .unwrap(),
            );

            if let Some(playing) = user.playing {
                pause_game(&mut conn, user_id, playing.game_id, time);
                // A reconnect cancels this exact disconnect. Later disconnects get a new grace period.
                if is_guest_user(&mut conn, user_id) {
                    tokio::spawn(async move {
                        tokio::select! {
                            _ = cancelled => return,
                            _ = tokio::time::sleep_until(deadline) => {}
                        }
                        let same_guest_room = DB_POOL.get().ok().is_some_and(|mut conn| {
                            is_guest_user(&mut conn, user_id)
                                && super::playing::get_playing(&mut conn, user_id)
                                    .is_some_and(|room| room.id == playing.id)
                        });
                        let latest_disconnect = NOTIFY_MAP
                            .write()
                            .unwrap()
                            .finish_disconnect(user_id, generation);
                        if latest_disconnect && same_guest_room {
                            let _ = super::root::leave_room_and_notify(user_id);
                        }
                    });
                    return;
                }
            }
        }

        NOTIFY_MAP
            .write()
            .unwrap()
            .finish_disconnect(user_id, generation);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reconnect_cancels_old_grace_period() {
        let mut state = NotifyState::default();
        let first_receiver = state.connect(1);
        let (_, first, mut cancelled) = state.disconnect(1).unwrap();
        drop(first_receiver);
        let second_receiver = state.connect(1);
        assert!(matches!(
            cancelled.try_recv(),
            Err(oneshot::error::TryRecvError::Closed)
        ));
        let (_, second, _cancelled) = state.disconnect(1).unwrap();
        drop(second_receiver);
        assert!(!state.finish_disconnect(1, first));
        assert!(state.finish_disconnect(1, second));
        assert!(!state.finish_disconnect(1, second));
    }

    #[test]
    fn only_last_subscriber_starts_grace_period() {
        let mut state = NotifyState::default();
        let first_receiver = state.connect(1);
        let second_receiver = state.connect(1);
        // Simulates overlapping drops before either broadcast receiver field has been dropped.
        assert!(state.disconnect(1).is_none());
        let (_, generation, _cancelled) = state.disconnect(1).unwrap();
        assert!(state.online.is_empty());
        assert!(state.finish_disconnect(1, generation));
        drop((first_receiver, second_receiver));
    }
}
