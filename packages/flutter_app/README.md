# NESBox for Android TV

This directory contains the Flutter TV client for NESBox.

[Design prototype](https://www.figma.com/file/XSQ8Pc5s1SBpbyqDUFzdZe/NESBox-Flutter?node-id=0%3A1)

## Development

[Set up Flutter](https://docs.flutter.dev/get-started) and create an Android TV virtual device. List your devices and replace `your-tv-avd` with the TV device name.

```bash
$ANDROID_SDK/emulator/emulator -list-avds
$ANDROID_SDK/emulator/emulator @your-tv-avd
```

In another terminal, run the client from this directory.

```bash
flutter run
```
