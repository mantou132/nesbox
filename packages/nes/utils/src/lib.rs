pub mod prelude {
    pub use crate::assets::*;
    pub use crate::audio::*;
    pub use crate::codes::*;
    pub use crate::create_bevy_app;
    pub use crate::input::*;
    pub use crate::log;
    pub use crate::pixels::*;
    pub use crate::render::*;
    pub use bevy::core::*;
    pub use bevy::ecs::system::*;
    pub use bevy::prelude::*;
    pub use nesbox_utils_macro::nesbox_bevy;
    pub use rand::prelude::random;
    #[cfg(feature = "wasm-bindgen")]
    pub use wasm_bindgen::{self, prelude::*};
}

use assets::AssetsPlugin;
use audio::AudioPlugin;
use bevy::{prelude::*, time::TimePlugin};
use input::{ButtonInput, MouseEvent};
use pixels::Color;
use render::RenderPlugin;

pub use bevy;
#[cfg(target_os = "wasi")]
pub mod abi;
pub mod assets;
pub mod audio;
pub mod codes;
pub mod input;
pub mod pixels;
pub mod render;

pub use std::println as log;

// Moving or renaming this import changes the symbol expected by legacy WASM games.
#[cfg(feature = "wasm-bindgen")]
#[wasm_bindgen::prelude::wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = console, js_name = log)]
    pub fn _log(s: &str);
}

pub fn create_bevy_app(width: u32, height: u32, clear_color: Color) -> App {
    if height > 0xff {
        panic!("height too much big");
    }
    let mut app = App::new();

    #[cfg(all(debug_assertions, not(target_os = "wasi")))]
    app.add_plugin(bevy::log::LogPlugin::default());

    app.add_plugin(RenderPlugin {
        width,
        height,
        clear_color,
    })
    .add_plugin(AudioPlugin::default())
    .add_plugin(AssetsPlugin)
    .add_plugin(TaskPoolPlugin::default())
    .add_plugin(TypeRegistrationPlugin)
    .add_plugin(FrameCountPlugin)
    .add_plugin(TimePlugin)
    .add_plugin(TransformPlugin)
    .add_plugin(HierarchyPlugin)
    .add_event::<MouseEvent>()
    .init_resource::<ButtonInput>();

    app
}
