use std::collections::HashMap;

use actix_web::web::Query;
use actix_web::HttpRequest;
use chrono::{NaiveDateTime, Utc};
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, Validation};
use jsonwebtoken::{EncodingKey, Header};
use serde::{Deserialize, Serialize};

use crate::schemas::user::ScUser;

#[derive(Serialize, Deserialize)]
pub struct UserToken {
    // issued at
    pub iat: i64,
    // expiration
    pub exp: i64,
    // data
    pub user_id: i32,
    pub preferred_username: String,
    pub nickname: String,
    #[serde(default)]
    pub guest: bool,
}

impl UserToken {
    pub fn generate_token(
        secret: &str,
        user: &ScUser,
        guest_until: Option<NaiveDateTime>,
    ) -> String {
        let now = Utc::now().timestamp();
        let payload = UserToken {
            iat: now,
            exp: guest_until
                .map(|until| until.and_utc().timestamp())
                .unwrap_or(now + 60 * 60 * 24 * 7),
            user_id: user.id,
            preferred_username: user.username.to_owned(),
            nickname: user.nickname.to_owned(),
            guest: guest_until.is_some(),
        };

        encode(
            &Header::default(),
            &payload,
            &EncodingKey::from_secret(secret.as_bytes()),
        )
        .unwrap_or_default()
    }
    pub fn parse(secret: &str, token: &str) -> Option<Self> {
        decode::<UserToken>(
            token,
            &DecodingKey::from_secret(secret.as_bytes()),
            &Validation::new(Algorithm::HS256),
        )
        .map(|token_data| token_data.claims)
        .ok()
        .filter(|claims| !claims.guest || crate::schemas::user::active_guest(claims.user_id))
    }
}

pub fn extract_token_from_str(authen_str: &str) -> &str {
    if authen_str.to_lowercase().starts_with("bearer") {
        return authen_str[6..authen_str.len()].trim();
    }
    ""
}

pub fn extract_token_from_req(req: &HttpRequest) -> String {
    let query = Query::<HashMap<String, String>>::from_query(req.query_string()).unwrap();

    if let Some(token) = query.get("token") {
        token.into()
    } else {
        req.headers()
            .get("authorization")
            .map(|authn| extract_token_from_str(authn.to_str().unwrap_or_default()).into())
            .unwrap_or("".into())
    }
}
