/// Do not contain sensitive information, do not use `salt` encryption password
use chrono::{Duration, NaiveDateTime, Utc};
use data_encoding::{HEXLOWER, HEXUPPER};
use diesel::pg::PgConnection;
use diesel::prelude::*;
use juniper::{FieldError, FieldResult, GraphQLEnum, GraphQLInputObject, GraphQLObject};
use ring::{
    digest, pbkdf2,
    rand::{SecureRandom, SystemRandom},
};
use std::num::NonZeroU32;

use super::notify::*;
use super::playing::*;
use super::room::*;
use crate::auth::UserToken;
use crate::db::models::{NewUser, User};
use crate::db::schema::users;
use crate::error::Error;

#[derive(GraphQLEnum, Debug, Clone)]
pub enum ScUserStatus {
    Online,
    Offline,
}

#[derive(GraphQLObject)]
pub struct ScUser {
    pub id: i32,
    pub username: String,
    pub nickname: String,
    pub guest: bool,
    pub playing: Option<ScRoomBasic>,
    settings: Option<String>,
    created_at: f64,
    updated_at: f64,
}

#[derive(GraphQLInputObject)]
pub struct ScUpdateUser {
    nickname: String,
    settings: Option<String>,
}

#[derive(GraphQLObject, Debug, Clone)]
pub struct ScUserBasic {
    pub id: i32,
    pub username: String,
    pub nickname: String,
    pub status: ScUserStatus,
    pub playing: Option<ScRoomBasic>,
}

#[derive(GraphQLInputObject)]
pub struct ScRegisterReq {
    username: String,
    password: String,
}

#[derive(GraphQLInputObject)]
pub struct ScLoginReq {
    username: String,
    password: String,
    pub disable_sso: Option<bool>,
}

#[derive(GraphQLInputObject)]
pub struct ScUpdatePassword {
    oldpassword: String,
    password: String,
}

#[derive(GraphQLObject)]
pub struct ScLoginResp {
    pub user: ScUser,
    token: String,
}

pub fn get_user_status(uid: i32) -> ScUserStatus {
    if has_user(uid) {
        ScUserStatus::Online
    } else {
        ScUserStatus::Offline
    }
}

fn hash_password(password: &str) -> String {
    let mut pbkdf2_hash = [0u8; digest::SHA512_OUTPUT_LEN];
    pbkdf2::derive(
        pbkdf2::PBKDF2_HMAC_SHA512,
        NonZeroU32::new(1).unwrap(),
        &[],
        password.as_bytes(),
        &mut pbkdf2_hash,
    );
    HEXUPPER.encode(&pbkdf2_hash)
}

fn convert_to_sc_user(conn: &mut PgConnection, user: &User) -> ScUser {
    ScUser {
        id: user.id,
        username: user.username.clone(),
        nickname: user.nickname.clone(),
        guest: user.guest_until.is_some(),
        settings: user.settings.clone().map(|v| v.to_string()),
        created_at: user.created_at.and_utc().timestamp_millis() as f64,
        updated_at: user.updated_at.and_utc().timestamp_millis() as f64,
        playing: get_playing(conn, user.id),
    }
}

pub fn get_account(conn: &mut PgConnection, uid: i32) -> FieldResult<ScUser> {
    use self::users::dsl::*;

    let user = users
        .filter(deleted_at.is_null())
        .filter(id.eq(uid))
        .get_result::<User>(conn)?;

    Ok(convert_to_sc_user(conn, &user))
}

pub fn update_user(conn: &mut PgConnection, uid: i32, req: &ScUpdateUser) -> FieldResult<ScUser> {
    use self::users::dsl::*;

    let user = diesel::update(users.filter(deleted_at.is_null()).filter(id.eq(uid)))
        .set((
            nickname.eq(req.nickname.clone()),
            settings.eq(req
                .settings
                .as_ref()
                .map(|s| serde_json::from_str::<serde_json::Value>(s).unwrap_or_default())),
            updated_at.eq(Utc::now().naive_utc()),
        ))
        .get_result::<User>(conn)?;

    Ok(convert_to_sc_user(conn, &user))
}

pub fn update_password(
    conn: &mut PgConnection,
    uid: i32,
    req: &ScUpdatePassword,
) -> FieldResult<ScUser> {
    use self::users::dsl::*;

    let user = diesel::update(
        users
            .filter(deleted_at.is_null())
            .filter(id.eq(uid))
            .filter(password.eq(hash_password(&req.oldpassword))),
    )
    .set((
        password.eq(hash_password(&req.password)),
        updated_at.eq(Utc::now().naive_utc()),
    ))
    .get_result::<User>(conn)?;

    Ok(convert_to_sc_user(conn, &user))
}

pub fn get_user_basic(conn: &mut PgConnection, uid: i32) -> FieldResult<ScUserBasic> {
    use self::users::dsl::*;

    let user = users
        .filter(deleted_at.is_null())
        .filter(id.eq(uid))
        .get_result::<User>(conn)?;

    Ok(ScUserBasic {
        id: user.id,
        username: user.username.clone(),
        nickname: user.nickname.clone(),
        status: get_user_status(uid),
        playing: get_playing(conn, user.id),
    })
}

pub fn get_user_by_username(conn: &mut PgConnection, u: &str) -> FieldResult<ScUser> {
    use self::users::dsl::*;

    let user = users
        .filter(username.eq(u))
        .filter(deleted_at.is_null())
        .filter(guest_until.is_null())
        .get_result(conn)?;

    Ok(convert_to_sc_user(conn, &user))
}

pub fn login(conn: &mut PgConnection, req: ScLoginReq, secret: &str) -> FieldResult<ScLoginResp> {
    use self::users::dsl::*;

    let user = users
        .filter(deleted_at.is_null())
        .filter(username.eq(&req.username))
        .filter(guest_until.is_null())
        .filter(password.eq(&hash_password(&req.password)))
        .get_result::<User>(conn)
        .map_err(|error| FieldError::new(error, Error::username_or_password_error()))?;

    let user = convert_to_sc_user(conn, &user);

    let token = UserToken::generate_token(secret, &user, None);

    Ok(ScLoginResp { user, token })
}

pub fn register(
    conn: &mut PgConnection,
    req: ScRegisterReq,
    secret: &str,
) -> FieldResult<ScLoginResp> {
    let new_user = NewUser {
        username: &req.username,
        password: &hash_password(&req.password),
        nickname: req
            .username
            .trim_start_matches('@')
            .split('@')
            .next()
            .unwrap_or_default(),
        settings: None,
        deleted_at: None,
        created_at: Utc::now().naive_utc(),
        updated_at: Utc::now().naive_utc(),
        guest_until: None,
    };

    let user = diesel::insert_into(users::table)
        .values(&new_user)
        .get_result::<User>(conn)
        .map_err(|error| FieldError::new(error, Error::register_username_exist()))?;

    let user = convert_to_sc_user(conn, &user);

    let token = UserToken::generate_token(secret, &user, None);

    Ok(ScLoginResp { user, token })
}

const GUEST_DAYS: i64 = 30;

pub fn guest_login(conn: &mut PgConnection, secret: &str) -> FieldResult<ScLoginResp> {
    let mut random = [0u8; 7];
    SystemRandom::new()
        .fill(&mut random)
        .map_err(|_| FieldError::new("Could not create guest", Error::server_error()))?;
    let suffix = HEXLOWER.encode(&random);
    let username = format!("guest_{}", suffix);
    let nickname = format!("Guest-{}", &suffix[..6]);
    let now = Utc::now().naive_utc();
    let until = now + Duration::days(GUEST_DAYS);
    let new_user = NewUser {
        username: &username,
        password: "", // Guest identities cannot authenticate using a password.
        nickname: &nickname,
        settings: None,
        deleted_at: None,
        created_at: now,
        updated_at: now,
        guest_until: Some(until),
    };
    let user = diesel::insert_into(users::table)
        .values(&new_user)
        .get_result::<User>(conn)?;
    let user = convert_to_sc_user(conn, &user);
    let token = UserToken::generate_token(secret, &user, Some(until));
    Ok(ScLoginResp { user, token })
}

// A renewal changes only the expiration; it cannot resurrect an expired or upgraded guest.
pub fn renew_guest(conn: &mut PgConnection, uid: i32, secret: &str) -> FieldResult<String> {
    use self::users::dsl::*;
    let now = Utc::now().naive_utc();
    let until = now + Duration::days(GUEST_DAYS);
    let user = diesel::update(
        users
            .filter(id.eq(uid))
            .filter(deleted_at.is_null())
            .filter(guest_until.gt(now)),
    )
    .set(guest_until.eq(Some(until)))
    .get_result::<User>(conn)?;
    let user = convert_to_sc_user(conn, &user);
    Ok(UserToken::generate_token(secret, &user, Some(until)))
}

pub fn upgrade_guest(
    conn: &mut PgConnection,
    uid: i32,
    req: ScRegisterReq,
    secret: &str,
) -> FieldResult<ScLoginResp> {
    use self::users::dsl::*;
    let name = req.username.trim();
    if name.is_empty()
        || name.chars().count() > 20
        || req.password.is_empty()
        || req.password.len() > 256
    {
        return Err(FieldError::new(
            "Invalid username or password",
            Error::bad_request(),
        ));
    }
    // Claim the existing guest exactly once, while retaining the user ID and all game data.
    let user = conn.transaction::<User, FieldError, _>(|conn| {
        let old = users
            .filter(id.eq(uid))
            .filter(deleted_at.is_null())
            .filter(guest_until.gt(Utc::now().naive_utc()))
            .for_update()
            .first::<User>(conn)?;
        let is_default_name = old
            .username
            .strip_prefix("guest_")
            .and_then(|s| s.get(..6))
            .is_some_and(|suffix| old.nickname == format!("Guest-{}", suffix));
        diesel::update(users.filter(id.eq(uid)))
            .set((
                username.eq(name),
                nickname.eq(if is_default_name { name } else { &old.nickname }),
                password.eq(hash_password(&req.password)),
                guest_until.eq(None::<NaiveDateTime>),
                updated_at.eq(Utc::now().naive_utc()),
            ))
            .get_result::<User>(conn)
            .map_err(|error| match error {
                diesel::result::Error::DatabaseError(
                    diesel::result::DatabaseErrorKind::UniqueViolation,
                    _,
                ) => FieldError::new("Username already exists", Error::register_username_exist()),
                error => error.into(),
            })
    })?;
    let user = convert_to_sc_user(conn, &user);
    let token = UserToken::generate_token(secret, &user, None);
    Ok(ScLoginResp { user, token })
}

pub fn is_guest_user(conn: &mut PgConnection, uid: i32) -> bool {
    use self::users::dsl::*;
    users
        .filter(id.eq(uid))
        .filter(guest_until.is_not_null())
        .select(id)
        .first::<i32>(conn)
        .is_ok()
}

pub fn active_guest(uid: i32) -> bool {
    use self::users::dsl::*;
    let Ok(mut conn) = crate::db::root::DB_POOL.get() else {
        return false;
    };
    users
        .filter(id.eq(uid))
        .filter(deleted_at.is_null())
        .filter(guest_until.gt(Utc::now().naive_utc()))
        .select(id)
        .first::<i32>(&mut conn)
        .is_ok()
}

pub fn expired_guest_ids(conn: &mut PgConnection) -> Vec<i32> {
    use self::users::dsl::*;
    users
        .filter(guest_until.le(Utc::now().naive_utc()))
        .select(id)
        .order(guest_until.asc())
        .limit(100)
        .load(conn)
        .unwrap_or_default()
}

pub fn delete_expired_guest(conn: &mut PgConnection, uid: i32) -> QueryResult<()> {
    use crate::db::schema::{
        comments, favorites, friends, invites, messages, playing, records, rooms,
    };
    conn.transaction(|conn| {
        // A valid guest can upgrade; an expired guest cannot. Recheck under the row lock.
        let exists = users::table
            .filter(users::id.eq(uid))
            .filter(users::guest_until.le(Utc::now().naive_utc()))
            .select(users::id)
            .for_update()
            .first::<i32>(conn)
            .optional()?;
        if exists.is_none() {
            return Ok(());
        }
        if playing::table
            .filter(playing::user_id.eq(uid))
            .count()
            .get_result::<i64>(conn)?
            > 0
            || rooms::table
                .filter(rooms::host.eq(uid))
                .count()
                .get_result::<i64>(conn)?
                > 0
        {
            return Ok(());
        }
        diesel::delete(comments::table.filter(comments::user_id.eq(uid))).execute(conn)?;
        diesel::delete(favorites::table.filter(favorites::user_id.eq(uid))).execute(conn)?;
        diesel::delete(records::table.filter(records::user_id.eq(uid))).execute(conn)?;
        diesel::delete(
            friends::table.filter(friends::user_id.eq(uid).or(friends::target_id.eq(uid))),
        )
        .execute(conn)?;
        diesel::delete(
            invites::table.filter(invites::user_id.eq(uid).or(invites::target_id.eq(uid))),
        )
        .execute(conn)?;
        diesel::delete(
            messages::table.filter(messages::user_id.eq(uid).or(messages::target_id.eq(uid))),
        )
        .execute(conn)?;
        diesel::delete(users::table.filter(users::id.eq(uid))).execute(conn)?;
        Ok(())
    })
}
