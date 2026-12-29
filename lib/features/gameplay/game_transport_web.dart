import 'dart:async';
import 'dart:js_interop';
import 'dart:ui_web' as ui_web;

import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;

import 'game_transport.dart';

GameTransport createTransport() => IframeTransport();

/// Used by `flutter run -d chrome`, which is handy while working on the UI.
class IframeTransport implements GameTransport {
  IframeTransport() {
    const quality = String.fromEnvironment('GAME_QUALITY');
    _frame = web.HTMLIFrameElement()
      ..src = 'assets/assets/game/index.html?embed=1${quality.isEmpty ? '' : '&q=$quality'}'
      ..allow = 'autoplay';
    _frame.style
      ..border = '0'
      ..width = '100%'
      ..height = '100%'
      // Flutter handles every touch, here as on the phones.
      ..setProperty('pointer-events', 'none');
    ui_web.platformViewRegistry.registerViewFactory('santa-game', (int _) => _frame);
    _listener = ((web.MessageEvent e) {
      final data = e.data;
      if (data.isA<JSString>()) _out.add((data as JSString).toDart);
    }).toJS;
    web.window.addEventListener('message', _listener);
  }

  late final web.HTMLIFrameElement _frame;
  late final JSFunction _listener;
  final _out = StreamController<String>.broadcast();

  @override
  Stream<String> get messages => _out.stream;

  @override
  void send(String json) => _frame.contentWindow?.postMessage(json.toJS, '*'.toJS);

  @override
  Widget view() => const HtmlElementView(viewType: 'santa-game');

  @override
  void dispose() {
    web.window.removeEventListener('message', _listener);
    _out.close();
  }
}
