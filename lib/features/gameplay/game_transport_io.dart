import 'dart:async';

import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';
import 'package:webview_flutter_wkwebview/webview_flutter_wkwebview.dart';

import 'game_transport.dart';

GameTransport createTransport() => WebViewTransport();

class WebViewTransport implements GameTransport {
  WebViewTransport() {
    var params = const PlatformWebViewControllerCreationParams();
    if (WebViewPlatform.instance is WebKitWebViewPlatform) {
      // Lets the game's sound start without a tap inside the page itself.
      params = WebKitWebViewControllerCreationParams(allowsInlineMediaPlayback: true, mediaTypesRequiringUserAction: const <PlaybackMediaTypes>{});
    }
    _web = WebViewController.fromPlatformCreationParams(params)
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFF14365E))
      ..setNavigationDelegate(
        NavigationDelegate(
          // The game is fully local: never leave it.
          onNavigationRequest: (r) => r.url.startsWith('file:') || r.url.startsWith('about:') ? NavigationDecision.navigate : NavigationDecision.prevent,
          onWebResourceError: (e) {
            if (e.isForMainFrame ?? true) _out.add('{"v":1,"type":"error","data":{"code":"webview","message":"${e.errorCode}"}}');
          },
        ),
      )
      ..addJavaScriptChannel('SantaChannel', onMessageReceived: (m) => _out.add(m.message));
    final platform = _web.platform;
    if (platform is AndroidWebViewController) {
      platform.setMediaPlaybackRequiresUserGesture(false);
      AndroidWebViewController.enableDebugging(false);
    }
    _web.loadFlutterAsset('assets/game/index.html');
  }

  late final WebViewController _web;
  final _out = StreamController<String>.broadcast();

  @override
  Stream<String> get messages => _out.stream;

  @override
  void send(String json) => unawaited(_web.runJavaScript('window.santaReceive&&santaReceive($json)').catchError((_) {}));

  @override
  Widget view() => WebViewWidget(controller: _web);

  @override
  void dispose() => _out.close();
}
