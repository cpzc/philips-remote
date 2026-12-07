// JointSpace `POST /6/input/key` names, from the original app's key table (RE report §6).
// The TV answers 200 to any name, even unknown ones, so a key only counts as working once it is
// seen doing something on screen. Find and Subtitle (standard JointSpace names the original app
// doesn't use) work on the 40PFS6000; Netflix and Online (Apps) do nothing there. Streaming apps
// open through DIAL instead (dial.ts).
export type TvKey =
  | 'Standby' | 'Home' | 'Back' | 'Confirm' | 'Options' | 'Info'
  | 'CursorUp' | 'CursorDown' | 'CursorLeft' | 'CursorRight'
  | 'VolumeUp' | 'VolumeDown' | 'Mute'
  | 'ChannelStepUp' | 'ChannelStepDown' | 'Source' | 'WatchTV' | 'TvGuide' | 'QuickMenu'
  | 'RedColour' | 'GreenColour' | 'YellowColour' | 'BlueColour' | 'Teletext'
  | 'Find' | 'Subtitle'
  | 'Play' | 'Pause' | 'PlayPause' | 'Stop' | 'Rewind' | 'FastForward' | 'Record' | 'Next'
  | `Digit${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;
