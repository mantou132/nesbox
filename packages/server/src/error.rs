use juniper::{graphql_value, Value};

pub struct Error;

impl Error {
    pub fn bad_request() -> Value {
        graphql_value!({"code": 400000})
    }
    pub fn server_error() -> Value {
        graphql_value!({"code": 500000})
    }
    pub fn forbidden() -> Value {
        graphql_value!({"code": 403000})
    }
    pub fn registered_required() -> Value {
        graphql_value!({"code": 403001})
    }
    pub fn guest_rate_limit() -> Value {
        graphql_value!({"code": 429001})
    }
    pub fn register_username_exist() -> Value {
        graphql_value!({"code": 404001})
    }
    pub fn username_or_password_error() -> Value {
        graphql_value!({"code": 404002})
    }
    pub fn room_full() -> Value {
        graphql_value!({"code": 409001})
    }
    pub fn username_not_playing() -> Value {
        graphql_value!({"code": 404101})
    }
}
