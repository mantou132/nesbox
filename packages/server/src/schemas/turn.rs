use crate::db::{root::DB_POOL, schema::playing};
use diesel::{dsl::exists, prelude::*, select};
use juniper::{FieldResult, GraphQLObject};
use reqwest::Client;
use serde::Deserialize;
use std::{env, time::Duration};

#[derive(Deserialize, GraphQLObject)]
pub struct ScTurnIceServer {
    urls: Vec<String>,
    #[serde(default)]
    username: String,
    #[serde(default)]
    credential: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Credentials {
    ice_servers: Vec<ScTurnIceServer>,
}

impl Credentials {
    fn turn_servers(mut self) -> Vec<ScTurnIceServer> {
        // Cloudflare also includes public STUN servers. The browser already has those.
        self.ice_servers.retain_mut(|server| {
            server
                .urls
                .retain(|url| url.starts_with("turn:") || url.starts_with("turns:"));
            !server.urls.is_empty() && !server.username.is_empty() && !server.credential.is_empty()
        });
        self.ice_servers
    }
}

struct CloudflareTurn {
    client: Client,
    url: String,
    token: String,
}

impl CloudflareTurn {
    fn from_env() -> Option<Self> {
        let id = env::var("TURN_KEY_ID").ok()?;
        let token = env::var("TURN_KEY_API_TOKEN").ok()?;
        if id.trim().is_empty() || token.trim().is_empty() {
            return None;
        }
        Some(Self {
            client: Client::new(),
            url: format!("https://rtc.live.cloudflare.com/v1/turn/keys/{id}/credentials/generate-ice-servers"),
            token,
        })
    }

    async fn credentials(&self) -> Result<Credentials, reqwest::Error> {
        self.client
            .post(&self.url)
            .bearer_auth(&self.token)
            .timeout(Duration::from_secs(3))
            .json(&serde_json::json!({ "ttl": 12 * 60 * 60 }))
            .send()
            .await?
            .error_for_status()?
            .json()
            .await
    }
}

lazy_static! {
    static ref TURN: Option<CloudflareTurn> = CloudflareTurn::from_env();
}

pub async fn get_turn_ice_servers(user_id: i32, room_id: i32) -> FieldResult<Vec<ScTurnIceServer>> {
    let Some(turn) = TURN.as_ref() else {
        return Ok(vec![]);
    };
    let membership = playing::table.find((user_id, room_id));
    if !select(exists(membership)).get_result::<bool>(&mut DB_POOL.get()?)? {
        return Ok(vec![]);
    }
    match turn.credentials().await {
        Ok(credentials) => Ok(credentials.turn_servers()),
        Err(err) => {
            log::warn!(
                "Cloudflare TURN credentials unavailable: {}",
                err.without_url()
            );
            Ok(vec![])
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{web, App, HttpRequest, HttpResponse, HttpServer};
    use serde_json::{json, Value};
    use std::net::TcpListener;

    #[actix_web::test]
    async fn requests_temporary_credentials_and_only_returns_relay_servers() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let turn = CloudflareTurn {
            client: Client::new(),
            url: format!("http://{}/credentials", listener.local_addr().unwrap()),
            token: "test-key".into(),
        };
        async fn credentials(req: HttpRequest, body: web::Json<Value>) -> HttpResponse {
            assert_eq!(
                req.headers().get("Authorization").unwrap(),
                "Bearer test-key"
            );
            assert_eq!(body["ttl"], 43200);
            HttpResponse::Created().json(json!({
                "iceServers": [
                    { "urls": ["stun:example.org:3478"] },
                    { "urls": ["turn:example.org:3478"] },
                    {
                        "urls": ["turn:example.org:3478?transport=udp", "turns:example.org:443?transport=tcp"],
                        "username": "test-user",
                        "credential": "temporary"
                    }
                ]
            }))
        }
        let server =
            HttpServer::new(|| App::new().route("/credentials", web::post().to(credentials)))
                .workers(1)
                .listen(listener)
                .unwrap()
                .run();
        let handle = server.handle();
        actix_web::rt::spawn(server);
        let servers = turn.credentials().await.unwrap().turn_servers();
        handle.stop(false).await;
        assert_eq!(servers.len(), 1);
        assert_eq!(servers[0].urls.len(), 2);
        assert_eq!(servers[0].username, "test-user");
        assert_eq!(servers[0].credential, "temporary");
    }
}
