use proc_macro::TokenStream;
use quote::quote;
use syn::{parse_macro_input, ItemFn};

#[proc_macro_attribute]
pub fn nesbox_bevy(_: TokenStream, item: TokenStream) -> TokenStream {
    let input = parse_macro_input!(item as ItemFn);
    let create_app = &input.sig.ident;
    quote! {
        #input

        #[cfg(not(target_arch = "wasm32"))]
        const _: fn() -> ::nesbox_utils::bevy::prelude::App = #create_app;

        #[cfg(all(target_arch = "wasm32", not(target_os = "wasi")))]
        compile_error!("Build NESBox games with --target wasm32-wasip1");

        #[cfg(target_os = "wasi")]
        #[unsafe(no_mangle)]
        pub extern "C" fn nesbox_init() {
            ::nesbox_utils::abi::init(#create_app());
        }
    }
    .into()
}
