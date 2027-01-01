use crate::auth::UserToken;
use crate::db::root::DB_POOL;
use crate::error::Error;

use super::comment::*;
use super::favorite::*;
use super::friend::*;
use super::game::*;
use super::invite::*;
use super::lobby::*;
use super::message::*;
use super::notify::*;
use super::playing::*;
use super::record::*;
use super::room::*;
use super::turn::*;
use super::user::*;
use crate::voice::*;
use chrono::Utc;
use futures::Stream;
use juniper::{graphql_subscription, EmptySubscription, FieldError, FieldResult, RootNode};
use std::{
    collections::HashMap,
    net::IpAddr,
    pin::Pin,
    sync::Mutex,
    time::{Duration, Instant},
};
use tokio::sync::broadcast::error::RecvError;

pub struct QueryRoot;

#[juniper::graphql_object(Context = Context)]
impl QueryRoot {
    #[deprecated]
    fn games(_context: &Context) -> FieldResult<Vec<ScGame>> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_games(&mut conn))
    }
    fn recent_games(context: &Context) -> FieldResult<Vec<i32>> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_recent_ids(&mut conn, context.user_id))
    }
    fn top_games(_context: &Context) -> FieldResult<Vec<i32>> {
        // TODO: 个性化推荐
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_top_ids(&mut conn))
    }
    fn favorites(context: &Context) -> FieldResult<Vec<i32>> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_favorites(&mut conn, context.user_id))
    }
    #[deprecated]
    fn comments(_context: &Context, input: ScCommentsReq) -> FieldResult<Vec<ScComment>> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_comments(&mut conn, input.game_id))
    }
    fn record(context: &Context, input: ScRecordReq) -> FieldResult<Option<ScRecord>> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_record(&mut conn, context.user_id, input.game_id))
    }
    fn account(context: &Context) -> FieldResult<ScUser> {
        let mut conn = DB_POOL.get().unwrap();
        get_account(&mut conn, context.user_id)
    }
    fn messages(context: &Context, input: ScMessagesReq) -> FieldResult<Vec<ScMessage>> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_messages(&mut conn, context.user_id, input.target_id))
    }
    fn friends(context: &Context) -> FieldResult<Vec<ScFriend>> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_friends(&mut conn, context.user_id))
    }
    #[deprecated]
    fn rooms(_context: &Context) -> FieldResult<Vec<ScRoom>> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_rooms(&mut conn))
    }
    fn invites(context: &Context) -> FieldResult<Vec<ScInvite>> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_invites(&mut conn, context.user_id))
    }
    async fn turn_ice_servers(
        context: &Context,
        room_id: i32,
    ) -> FieldResult<Vec<ScTurnIceServer>> {
        get_turn_ice_servers(context.user_id, room_id).await
    }
}

pub struct MutationRoot;

#[juniper::graphql_object(Context = Context)]
impl MutationRoot {
    fn enter_lobby(context: &Context, input: ScEnterLobbyReq) -> FieldResult<ScLobbyInfo> {
        Ok(enter_lobby(context.user_id, input))
    }
    fn leave_lobby(context: &Context) -> FieldResult<String> {
        leave_lobby(context.user_id);
        Ok("Ok".into())
    }
    fn lobby_msg(context: &Context, input: ScNewLobbyMessage) -> FieldResult<String> {
        context.registered()?;
        let mut conn = DB_POOL.get().unwrap();
        let user = get_user_basic(&mut conn, context.user_id)?;
        notify_ids(
            get_lobby_other_ids(context.user_id),
            ScNotifyMessageBuilder::default()
                .lobby_message(ScLobbyMessage {
                    created_at: Utc::now().timestamp_millis() as f64,
                    user_id: context.user_id,
                    nickname: user.nickname,
                    username: user.username,
                    text: input.text,
                })
                .build()
                .unwrap(),
        );
        Ok("Ok".into())
    }
    fn voice_msg(context: &Context, input: ScVoiceMsgReq) -> FieldResult<String> {
        let mut conn = DB_POOL.get().unwrap();
        let user_id = context.user_id;
        if let Some(room_id) = get_playing(&mut conn, user_id).map(|room| room.id) {
            handle_msg(user_id, room_id, input, move |json| {
                notify(
                    user_id,
                    ScNotifyMessageBuilder::default()
                        .voice_signal(ScVoiceSignal { json, room_id })
                        .build()
                        .unwrap(),
                );
            })?;
        }
        Ok("ok".into())
    }
    fn signaling(context: &Context, input: ScNewSignal) -> FieldResult<String> {
        let mut conn = DB_POOL.get().unwrap();
        let room = get_playing(&mut conn, context.user_id).ok_or(FieldError::new(
            "Not in a room",
            Error::username_not_playing(),
        ))?;
        if !get_room_user_ids(&mut conn, room.id).contains(&input.target_id) {
            return Err(FieldError::new(
                "Signal target is not in the same room",
                Error::forbidden(),
            ));
        }
        notify(
            input.target_id,
            ScNotifyMessageBuilder::default()
                .send_signal(ScSignal {
                    json: input.json,
                    user_id: context.user_id,
                })
                .build()
                .unwrap(),
        );
        Ok("Ok".into())
    }
    fn update_account(context: &Context, input: ScUpdateUser) -> FieldResult<ScUser> {
        let mut conn = DB_POOL.get().unwrap();
        update_user(&mut conn, context.user_id, &input)
    }
    fn renew_guest(context: &Context) -> FieldResult<String> {
        if !context.guest {
            return Err(FieldError::new("Not a guest", Error::bad_request()));
        }
        let mut conn = DB_POOL.get().unwrap();
        renew_guest(&mut conn, context.user_id, &context.secret)
    }
    fn upgrade_guest(context: &Context, input: ScRegisterReq) -> FieldResult<ScLoginResp> {
        if !context.guest {
            return Err(FieldError::new("Not a guest", Error::bad_request()));
        }
        let mut conn = DB_POOL.get().unwrap();
        upgrade_guest(&mut conn, context.user_id, input, &context.secret)
    }
    fn update_password(context: &Context, input: ScUpdatePassword) -> FieldResult<ScUser> {
        context.registered()?;
        let mut conn = DB_POOL.get().unwrap();
        update_password(&mut conn, context.user_id, &input)
    }
    fn create_comment(context: &Context, input: ScNewComment) -> FieldResult<ScComment> {
        context.registered()?;
        let mut conn = DB_POOL.get().unwrap();
        create_comment(&mut conn, context.user_id, &input)
    }
    fn create_message(context: &Context, input: ScNewMessage) -> FieldResult<ScMessage> {
        context.registered()?;
        let mut conn = DB_POOL.get().unwrap();
        if is_guest_user(&mut conn, input.target_id) {
            return Err(FieldError::new(
                "Guest users cannot receive private messages",
                Error::forbidden(),
            ));
        }
        let message = create_message(&mut conn, context.user_id, &input)?;
        notify(
            message.target_id,
            ScNotifyMessageBuilder::default()
                .new_message(message.clone())
                .build()
                .unwrap(),
        );
        Ok(message)
    }
    fn read_message(context: &Context, input: ScReadMessage) -> FieldResult<ScFriend> {
        context.registered()?;
        let mut conn = DB_POOL.get().unwrap();
        read_message(&mut conn, context.user_id, input.target_id)
    }
    fn favorite_game(context: &Context, input: ScNewFavorite) -> FieldResult<String> {
        let mut conn = DB_POOL.get().unwrap();
        if input.favorite {
            create_favorite(&mut conn, context.user_id, input.game_id).ok();
            notify(
                context.user_id,
                ScNotifyMessageBuilder::default()
                    .favorite(input.game_id)
                    .build()
                    .unwrap(),
            );
        } else {
            delete_favorite(&mut conn, context.user_id, input.game_id);
            notify(
                context.user_id,
                ScNotifyMessageBuilder::default()
                    .delete_favorite(input.game_id)
                    .build()
                    .unwrap(),
            );
        }
        Ok("Ok".into())
    }
    fn apply_friend(context: &Context, input: ScNewFriend) -> FieldResult<String> {
        context.registered()?;
        let mut conn = DB_POOL.get().unwrap();
        if let Ok(target_user) = get_user_by_username(&mut conn, &input.username) {
            if context.user_id != target_user.id {
                match apply_friend(&mut conn, context.user_id, target_user.id) {
                    Ok(friend) => {
                        notify(
                            target_user.id,
                            ScNotifyMessageBuilder::default()
                                .apply_friend(friend.clone())
                                .build()
                                .unwrap(),
                        );
                    }
                    Err(err) => log::debug!("{:?}", err),
                }
            }
        }
        Ok("Ok".into())
    }
    fn accept_friend(context: &Context, input: ScUpdateFriend) -> FieldResult<String> {
        context.registered()?;
        let mut conn = DB_POOL.get().unwrap();
        if input.accept {
            if let Ok(friend) = accept_friend(&mut conn, context.user_id, input.target_id) {
                notify(
                    input.target_id,
                    ScNotifyMessageBuilder::default()
                        .accept_friend(friend.clone())
                        .build()
                        .unwrap(),
                );
            }
        } else {
            delete_friend(&mut conn, context.user_id, input.target_id);
            notify(
                input.target_id,
                ScNotifyMessageBuilder::default()
                    .delete_friend(context.user_id)
                    .build()
                    .unwrap(),
            );
        }
        Ok("Ok".into())
    }
    fn create_invite(context: &Context, input: ScNewInvite) -> FieldResult<String> {
        context.registered()?;
        let mut conn = DB_POOL.get().unwrap();
        if is_guest_user(&mut conn, input.target_id) {
            return Err(FieldError::new(
                "Share the room link with guest players",
                Error::forbidden(),
            ));
        }
        let room_id = get_playing(&mut conn, input.target_id).map(|room| room.id);
        if Some(input.room_id) != room_id {
            match create_invite(&mut conn, context.user_id, &input) {
                Ok((deleted_invite, invite)) => {
                    if let Some(deleted_id) = deleted_invite {
                        notify(
                            input.target_id,
                            ScNotifyMessageBuilder::default()
                                .delete_invite(deleted_id)
                                .build()
                                .unwrap(),
                        );
                    }
                    notify(
                        invite.target_id,
                        ScNotifyMessageBuilder::default()
                            .new_invite(invite.clone())
                            .build()
                            .unwrap(),
                    );
                }
                Err(err) => log::debug!("{:?}", err),
            }
        }

        Ok("Ok".into())
    }
    fn accept_invite(context: &Context, input: ScUpdateInvite) -> FieldResult<String> {
        context.registered()?;
        let mut conn = DB_POOL.get().unwrap();
        let invite = get_invite(&mut conn, context.user_id, input.invite_id)?;

        if input.accept {
            let room_id = get_playing(&mut conn, context.user_id).map(|room| room.id);

            if room_id != Some(invite.room.id) {
                notify_closed_room(enter_room(&mut conn, context.user_id, invite.room.id)?);
                notify_ids(
                    get_friend_ids(&mut conn, context.user_id),
                    ScNotifyMessageBuilder::default()
                        .update_user(get_user_basic(&mut conn, context.user_id)?)
                        .build()
                        .unwrap(),
                );
            }
        } else {
            delete_invite_by_id(&mut conn, context.user_id, input.invite_id);
        }
        Ok("Ok".into())
    }
    fn create_room(context: &Context, input: ScNewRoom) -> FieldResult<ScRoomBasic> {
        if input.private {
            context.registered()?;
        }
        let mut conn = DB_POOL.get().unwrap();
        let (room, closed_room) = create_room(&mut conn, context.user_id, &input)?;
        notify_closed_room(closed_room);
        notify_ids(
            get_friend_ids(&mut conn, context.user_id),
            ScNotifyMessageBuilder::default()
                .update_user(get_user_basic(&mut conn, context.user_id)?)
                .build()
                .unwrap(),
        );
        Ok(room)
    }
    fn update_room(context: &Context, input: ScUpdateRoom) -> FieldResult<ScRoomBasic> {
        if input.private {
            context.registered()?;
        }
        let mut conn = DB_POOL.get().unwrap();
        if input.private && is_guest_user(&mut conn, input.host) {
            return Err(FieldError::new(
                "Private rooms require a registered host",
                Error::forbidden(),
            ));
        }
        let room = update_room(&mut conn, context.user_id, &input)?;
        notify_ids(
            get_friend_ids(&mut conn, context.user_id),
            ScNotifyMessageBuilder::default()
                .update_user(get_user_basic(&mut conn, context.user_id)?)
                .build()
                .unwrap(),
        );
        notify_ids(
            get_room_user_ids(&mut conn, input.id),
            ScNotifyMessageBuilder::default()
                .update_room(get_room(&mut conn, input.id)?)
                .build()
                .unwrap(),
        );

        Ok(room)
    }
    fn update_room_screenshot(
        context: &Context,
        input: ScUpdateRoomScreenshot,
    ) -> FieldResult<ScRoomBasic> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(update_room_screenshot(&mut conn, context.user_id, &input)?)
    }
    fn enter_pub_room(context: &Context, input: ScUpdatePlaying) -> FieldResult<ScRoomBasic> {
        let mut conn = DB_POOL.get().unwrap();
        let room = get_room(&mut conn, input.room_id)?;
        if room.private {
            return Err("private room".into());
        }
        notify_closed_room(enter_room(&mut conn, context.user_id, input.room_id)?);
        notify_ids(
            get_friend_ids(&mut conn, context.user_id),
            ScNotifyMessageBuilder::default()
                .update_user(get_user_basic(&mut conn, context.user_id)?)
                .build()
                .unwrap(),
        );
        Ok(room)
    }
    fn leave_room(context: &Context) -> FieldResult<String> {
        leave_room_and_notify(context.user_id)
    }
}

fn notify_closed_room(closed_room: Option<i32>) {
    if let Some(room_id) = closed_room {
        notify_all(
            ScNotifyMessageBuilder::default()
                .delete_room(room_id)
                .build()
                .unwrap(),
        );
    }
}

pub fn leave_room_and_notify(user_id: i32) -> FieldResult<String> {
    let mut conn = DB_POOL.get().unwrap();
    let room = get_playing(&mut conn, user_id).ok_or(FieldError::new(
        format!("{} not playing", user_id),
        Error::username_not_playing(),
    ))?;
    let invites = get_invites_with(&mut conn, user_id);
    leave_room(&mut conn, user_id, room.id);
    if user_id == room.host {
        delete_room(&mut conn, room.id);
        notify_all(
            ScNotifyMessageBuilder::default()
                .delete_room(room.id)
                .build()
                .unwrap(),
        )
    }
    for invite in invites {
        notify(
            invite.target_id,
            ScNotifyMessageBuilder::default()
                .delete_invite(invite.id)
                .build()
                .unwrap(),
        );
    }
    notify_ids(
        get_friend_ids(&mut conn, user_id),
        ScNotifyMessageBuilder::default()
            .update_user(get_user_basic(&mut conn, user_id)?)
            .build()
            .unwrap(),
    );
    Ok("Ok".into())
}

pub struct Subscription;

type FriendSysStream = Pin<Box<dyn Stream<Item = Result<ScNotifyMessage, FieldError>> + Send>>;

#[graphql_subscription(context = Context)]
impl Subscription {
    async fn event(context: &Context) -> FriendSysStream {
        let mut rx = get_receiver(context.user_id);
        let guest = context.guest;
        let user_id = context.user_id;
        let stream = async_stream::stream! {
            let mut check = tokio::time::interval(Duration::from_secs(30));
            loop {
                tokio::select! {
                    result = rx.0.recv() => match result {
                        Ok(message) => {
                            // A guest token cannot see account notifications after promotion.
                            if guest && !active_guest(user_id) { break; }
                            yield Ok(message);
                        },
                        Err(RecvError::Lagged(count)) => log::warn!("subscription missed {count} messages"),
                        Err(RecvError::Closed) => break,
                    },
                    _ = check.tick(), if guest => if !active_guest(user_id) { break; },
                }
            }
        };

        let mut conn = DB_POOL.get().unwrap();
        if let Ok(user) = get_user_basic(&mut conn, context.user_id) {
            notify_ids(
                get_friend_ids(&mut conn, context.user_id),
                ScNotifyMessageBuilder::default()
                    .update_user(user)
                    .build()
                    .unwrap(),
            );
        }

        Box::pin(stream)
    }
}

pub struct Context {
    pub user_id: i32,
    pub guest: bool,
    pub secret: String,
}

impl Context {
    pub fn from_token(token: UserToken, secret: &str) -> Self {
        Self {
            user_id: token.user_id,
            guest: token.guest,
            secret: secret.to_owned(),
        }
    }
    fn registered(&self) -> FieldResult<()> {
        if self.guest {
            return Err(FieldError::new(
                "Create an account to use this feature",
                Error::registered_required(),
            ));
        }
        Ok(())
    }
}

impl juniper::Context for Context {}

pub type Schema = RootNode<'static, QueryRoot, MutationRoot, Subscription>;

pub fn create_schema() -> Schema {
    Schema::new(QueryRoot {}, MutationRoot {}, Subscription {})
}

pub struct GuestContext {
    pub secret: String,
    pub peer: Option<IpAddr>,
}

// Bounded, per-process fixed window. Use the socket peer, never untrusted
// forwarded IP headers. Reverse proxies share the peer's allowance.
struct GuestRate {
    start: Instant,
    peers: HashMap<IpAddr, u16>,
    total: u16,
}
lazy_static! {
    static ref GUEST_RATE: Mutex<GuestRate> = Mutex::new(GuestRate {
        start: Instant::now(),
        peers: HashMap::new(),
        total: 0,
    });
}
fn allow_guest(peer: Option<IpAddr>) -> FieldResult<()> {
    let mut rate = GUEST_RATE.lock().unwrap();
    if rate.start.elapsed() >= Duration::from_secs(60) {
        rate.start = Instant::now();
        rate.peers.clear();
        rate.total = 0;
    }
    if rate.total >= 300 || peer.is_some_and(|ip| rate.peers.get(&ip).copied().unwrap_or(0) >= 60) {
        return Err(FieldError::new(
            "Too many guest sessions; try again in a minute",
            Error::guest_rate_limit(),
        ));
    }
    rate.total += 1;
    if let Some(ip) = peer {
        *rate.peers.entry(ip).or_default() += 1;
    }
    Ok(())
}

pub struct GuestQueryRoot;

#[juniper::graphql_object(Context = GuestContext)]
impl GuestQueryRoot {
    fn hello() -> FieldResult<String> {
        Ok("guest".to_owned())
    }

    fn games(_context: &GuestContext) -> FieldResult<Vec<ScGame>> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_games(&mut conn))
    }

    fn top_games(_context: &GuestContext) -> FieldResult<Vec<i32>> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_top_ids(&mut conn))
    }

    fn comments(_context: &GuestContext, input: ScCommentsReq) -> FieldResult<Vec<ScComment>> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_comments(&mut conn, input.game_id))
    }

    fn rooms(_context: &GuestContext) -> FieldResult<Vec<ScRoom>> {
        let mut conn = DB_POOL.get().unwrap();
        Ok(get_rooms(&mut conn))
    }
}

pub struct GuestMutationRoot;

impl juniper::Context for GuestContext {}

#[juniper::graphql_object(Context = GuestContext)]
impl GuestMutationRoot {
    fn guest_login(context: &GuestContext) -> FieldResult<ScLoginResp> {
        allow_guest(context.peer)?;
        let mut conn = DB_POOL.get().unwrap();
        guest_login(&mut conn, &context.secret)
    }
    fn register(context: &GuestContext, input: ScRegisterReq) -> FieldResult<ScLoginResp> {
        let mut conn = DB_POOL.get().unwrap();
        register(&mut conn, input, &context.secret)
    }

    fn login(context: &GuestContext, input: ScLoginReq) -> FieldResult<ScLoginResp> {
        let mut conn = DB_POOL.get().unwrap();
        let disable_sso = input.disable_sso.unwrap_or_default();
        let resp = login(&mut conn, input, &context.secret)?;
        if !disable_sso {
            notify(
                resp.user.id,
                ScNotifyMessageBuilder::default()
                    .login(true)
                    .build()
                    .unwrap(),
            );
        }
        Ok(resp)
    }
}

pub type GuestSchema =
    RootNode<'static, GuestQueryRoot, GuestMutationRoot, EmptySubscription<GuestContext>>;

pub fn create_guest_schema() -> GuestSchema {
    GuestSchema::new(
        GuestQueryRoot {},
        GuestMutationRoot {},
        EmptySubscription::new(),
    )
}

#[test]
fn game_creation_is_not_a_graphql_mutation() {
    let schema = create_schema();
    let (data, errors) = juniper::execute_sync(
        "{ __schema { mutationType { fields(includeDeprecated: true) { name } } } }",
        None,
        &schema,
        &juniper::Variables::new(),
        &Context {
            user_id: 1,
            guest: false,
            secret: String::new(),
        },
    )
    .unwrap();
    assert!(errors.is_empty());
    let data = serde_json::to_value(data).unwrap();
    let fields = data["__schema"]["mutationType"]["fields"]
        .as_array()
        .unwrap();
    assert!(fields.iter().any(|field| field["name"] == "createComment"));
    assert!(!fields.iter().any(|field| field["name"] == "createGame"));
}
