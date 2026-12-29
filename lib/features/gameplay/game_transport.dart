import 'package:flutter/widgets.dart';

import 'game_transport_io.dart' if (dart.library.js_interop) 'game_transport_web.dart' as impl;

/// Carries JSON text to and from the page that runs the 3D game.
abstract class GameTransport {
  /// WebView on Android and iOS, an iframe when the app is built for the web.
  static GameTransport create() => impl.createTransport();

  Stream<String> get messages;
  void send(String json);

  /// The live 3D view. It stays mounted for the life of the app.
  Widget view();
  void dispose();
}
