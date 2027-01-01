use actix_web::{error, web, Error, HttpRequest, HttpResponse, Responder};
use juniper::{
    http::{GraphQLRequest, GraphQLResponse},
    introspect, DefaultScalarValue, InputValue, IntrospectionFormat, Variables,
};
use juniper_actix::subscriptions::ws_handler;
use juniper_graphql_ws::ConnectionConfig;
use reqwest::Client;
use std::{env, time::Duration};

use crate::{
    auth::{extract_token_from_req, extract_token_from_str, UserToken},
    db::root::DB_POOL,
    github::{get_sc_game, validate, GithubPayload},
    schemas::root::{Context, GuestContext, GuestSchema, Schema},
    schemas::{
        game::{create_game, get_game_from_name, update_game, ScGame},
        notify::{notify_all, ScNotifyMessageBuilder},
    },
};

pub async fn subscriptions(
    req: HttpRequest,
    schema: web::Data<Schema>,
    secret: web::Data<String>,
    stream: web::Payload,
) -> Result<HttpResponse, Error> {
    let schema = schema.into_inner();
    ws_handler(req, stream, schema, |params: Variables| async move {
        let authorization = params
            .get("authorization")
            .unwrap_or(params.get("Authorization").unwrap_or(&InputValue::Null));
        let user = match authorization {
            InputValue::Scalar(DefaultScalarValue::String(auth_string)) => {
                UserToken::parse(&secret, extract_token_from_str(auth_string))
            }
            _ => None,
        };
        let token = match user {
            Some(token) => token,
            None => return Err(error::ErrorUnauthorized("Unauthorized")),
        };
        let ctx = Context::from_token(token, &secret);
        let config = ConnectionConfig::new(ctx).with_keep_alive_interval(Duration::from_secs(15));
        Ok(config) as Result<ConnectionConfig<Context>, Error>
    })
    .await
}

pub async fn graphql(
    req: HttpRequest,
    schema: web::Data<Schema>,
    secret: web::Data<String>,
    data: web::Json<GraphQLRequest>,
) -> impl Responder {
    let token = match UserToken::parse(&secret, &extract_token_from_req(&req)) {
        Some(token) => token,
        None => return HttpResponse::Unauthorized().finish(),
    };
    let ctx = Context::from_token(token, &secret);
    let res = data.execute(&schema, &ctx).await;
    if res.is_ok() {
        HttpResponse::Ok()
            .insert_header(("Cache-Control", "no-store"))
            .json(res)
    } else {
        HttpResponse::BadRequest().json(res)
    }
}

pub async fn graphqlschema(schema: web::Data<Schema>) -> impl Responder {
    let ctx = Context {
        user_id: 0,
        guest: false,
        secret: String::new(),
    };
    let result = introspect(&schema, &ctx, IntrospectionFormat::default());
    HttpResponse::Ok().json(GraphQLResponse::from_result(result))
}

pub async fn guestgraphql(
    req: HttpRequest,
    schema: web::Data<GuestSchema>,
    secret: web::Data<String>,
    data: web::Json<GraphQLRequest>,
) -> impl Responder {
    let ctx = GuestContext {
        secret: secret.to_string(),
        peer: req.peer_addr().map(|address| address.ip()),
    };
    let res = data.execute(&schema, &ctx).await;
    if res.is_ok() {
        HttpResponse::Ok()
            .insert_header(("Cache-Control", "no-store"))
            .json(res)
    } else {
        HttpResponse::BadRequest().json(res)
    }
}

pub async fn guestgraphqlschema(schema: web::Data<GuestSchema>) -> impl Responder {
    let ctx = GuestContext {
        secret: String::new(),
        peer: None,
    };
    let result = introspect(&schema, &ctx, IntrospectionFormat::default());
    HttpResponse::Ok().json(GraphQLResponse::from_result(result))
}

const AI_SEARCH_UPDATE_URL: &str = "https://nesbox.709922234.workers.dev/update";

/// 通知 AI 搜索 Worker 更新该游戏的向量和 BM25 索引
///
/// Worker 要抓取参考页面并生成向量，耗时可能超过 GitHub webhook 的超时时间，所以放到后台执行
fn update_ai_search(game: ScGame) {
    // 和 Worker 的 `AI_SEARCH_TOKEN` secret 相同
    let Ok(token) = env::var("AI_SEARCH_TOKEN") else {
        log::warn!(
            "AI_SEARCH_TOKEN not set, skip AI search update: {}",
            game.id
        );
        return;
    };
    tokio::spawn(async move {
        let req = Client::new()
            .post(AI_SEARCH_UPDATE_URL)
            .bearer_auth(token)
            .json(&game);
        match req.send().await {
            Ok(res) if res.status().is_success() => {
                log::info!("AI search updated: {}", game.id);
            }
            Ok(res) => {
                log::error!("AI search update failed: {} {}", game.id, res.status());
            }
            Err(err) => {
                log::error!("AI search update failed: {} {}", game.id, err);
            }
        }
    });
}

pub async fn webhook(
    req: HttpRequest,
    body: web::Bytes,
    secret: web::Data<String>,
) -> impl Responder {
    let payload: GithubPayload = serde_json::from_slice(&body).unwrap();

    log::debug!("Webhook payload: {:?}", payload);

    if !validate(&req, &secret, &body) || !payload.is_owner() {
        return HttpResponse::Unauthorized().finish();
    }

    let mut conn = DB_POOL.get().unwrap();

    let action = payload.action.as_str();
    let state = payload.issue.state.as_str();
    let closed = action == "closed";
    let edited = action == "edited" && state == "closed";
    let labeled = action == "labeled" && state == "closed";
    let validate = !payload
        .issue
        .labels
        .iter()
        .any(|label| label.name == "duplicate");
    if validate && (closed || edited || labeled) {
        let (old_name, sc_game) = get_sc_game(&payload);
        if sc_game.rom.is_empty() {
            log::debug!("Not rom");
        } else {
            match get_game_from_name(&mut conn, &old_name) {
                Some(game) => {
                    if let Ok(game) = update_game(&mut conn, game.id, &sc_game) {
                        update_ai_search(game);
                    }
                }
                None => {
                    if closed {
                        if let Ok(game) = create_game(&mut conn, &sc_game) {
                            update_ai_search(game.clone());
                            notify_all(
                                ScNotifyMessageBuilder::default()
                                    .new_game(game)
                                    .build()
                                    .unwrap(),
                            );
                        }
                    }
                }
            };
        }
    }
    HttpResponse::Ok().json(payload)
}
