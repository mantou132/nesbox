//! NESBox ABI v1. Each WebAssembly instance owns one Bevy app.
use crate::prelude::*;
use std::cell::RefCell;

struct Game {
    app: App,
    previous: Vec<u8>,
    qoi: Vec<u8>,
    scratch: Vec<u8>,
}

thread_local! {
    static GAME: RefCell<Option<Game>> = const { RefCell::new(None) };
}

pub fn init(app: App) {
    GAME.set(Some(Game {
        app,
        previous: vec![],
        qoi: vec![],
        scratch: vec![],
    }));
}

fn game<T>(f: impl FnOnce(&mut Game) -> T) -> T {
    GAME.with_borrow_mut(|slot| f(slot.as_mut().expect("call nesbox_init first")))
}

#[export_name = "nesbox_abi_version"]
pub extern "C" fn abi_version() -> u32 {
    1
}

#[export_name = "nesbox_width"]
pub extern "C" fn width() -> u32 {
    game(|g| g.app.world.resource::<PixelsResource>().width)
}

#[export_name = "nesbox_height"]
pub extern "C" fn height() -> u32 {
    game(|g| g.app.world.resource::<PixelsResource>().height)
}

#[export_name = "nesbox_tick"]
pub extern "C" fn clock_frame() -> u32 {
    game(|g| {
        g.app.update();
        g.app.world.resource_mut::<ButtonInput>().clear();
        g.app.world.resource::<FrameCount>().0
    })
}

#[export_name = "nesbox_frame"]
pub extern "C" fn frame(qoi: u32, whole: u32) -> *const u8 {
    game(|g| {
        let pixels = g.app.world.resource::<PixelsResource>();
        let frame = pixels.frame();
        if qoi != 0 {
            g.qoi = encode_qoi_frame(
                &g.previous,
                frame,
                pixels.width,
                whole != 0 || g.previous.is_empty(),
            );
            g.previous.clear();
            g.previous.extend_from_slice(frame);
        } else {
            g.previous.clear();
            g.qoi.clear();
        }
        frame.as_ptr()
    })
}

#[export_name = "nesbox_qoi"]
pub extern "C" fn qoi_frame() -> *const u8 {
    game(|g| g.qoi.as_ptr())
}

#[export_name = "nesbox_qoi_len"]
pub extern "C" fn qoi_frame_len() -> usize {
    game(|g| g.qoi.len())
}

#[export_name = "nesbox_buffer"]
pub extern "C" fn buffer(len: usize) -> *mut u8 {
    game(|g| {
        g.scratch.resize(len, 0);
        g.scratch.as_mut_ptr()
    })
}

#[export_name = "nesbox_decode_qoi"]
pub extern "C" fn decode_qoi() -> *const u8 {
    game(|g| {
        g.scratch = decode_qoi_frame(&g.scratch);
        g.scratch.as_ptr()
    })
}

#[export_name = "nesbox_buffer_len"]
pub extern "C" fn decode_qoi_len() -> usize {
    game(|g| g.scratch.len())
}

#[export_name = "nesbox_audio"]
pub extern "C" fn audio() -> *const f32 {
    game(|g| g.app.world.resource::<AudioResource>().frame().as_ptr())
}

#[export_name = "nesbox_sound"]
pub extern "C" fn sound() -> bool {
    game(|g| g.app.world.resource::<AudioResource>().sound())
}

#[export_name = "nesbox_set_sound"]
pub extern "C" fn set_sound(on: u32) {
    game(|g| {
        g.app
            .world
            .resource_mut::<AudioResource>()
            .set_sound(on != 0)
    })
}

const PLAYERS: [Player; 4] = [Player::One, Player::Two, Player::Three, Player::Four];
const BUTTONS: [Button; 16] = [
    Button::Poweroff,
    Button::Reset,
    Button::Select,
    Button::Start,
    Button::JoypadA,
    Button::JoypadB,
    Button::JoypadTurboA,
    Button::JoypadTurboB,
    Button::JoypadUp,
    Button::JoypadDown,
    Button::JoypadLeft,
    Button::JoypadRight,
    Button::PointerPrimary,
    Button::PointerSecondary,
    Button::JoypadC,
    Button::JoypadTurboC,
];

#[export_name = "nesbox_button"]
pub extern "C" fn handle_button_event(player: usize, button: usize, pressed: u32) {
    if let (Some(&player), Some(&button)) = (PLAYERS.get(player), BUTTONS.get(button)) {
        game(|g| {
            let mut inputs = g.app.world.resource_mut::<ButtonInput>();
            let input = inputs.get_input_mut(player);
            if pressed != 0 {
                input.press(button);
            } else {
                input.release(button);
            }
        });
    }
}

#[export_name = "nesbox_motion"]
pub extern "C" fn handle_motion_event(player: usize, x: f32, y: f32, dx: f32, dy: f32) {
    if let Some(&player) = PLAYERS.get(player) {
        game(|g| {
            g.app.world.send_event(MouseEvent {
                player,
                position: Vec2::new(x, y),
                delta: Vec2::new(dx, dy),
            });
        });
    }
}
