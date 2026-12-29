import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/audio/ui_audio.dart';
import '../../core/constants/catalog.dart';
import '../../core/sensors/tilt_service.dart';
import '../../core/services/player_store.dart';
import '../../shared/models/run_result.dart';
import '../../shared/models/settings.dart';
import 'game_message.dart';
import 'game_transport.dart';

enum GamePhase { loading, menu, running, paused, down, over, failed }

@immutable
class ActivePower {
  const ActivePower(this.id, this.left, this.total);
  final String id;
  final double left;
  final double total;
}

/// Numbers on the HUD, refreshed ten times a second.
@immutable
class HudData {
  const HudData({this.distance = 0, this.speed = 0, this.coins = 0, this.gifts = 0, this.lives = 3, this.score = 0, this.multiplier = 1, this.combo = 1, this.slot, this.powers = const []});
  final int distance;
  final double speed;
  final int coins;
  final int gifts;
  final int lives;
  final int score;
  final double multiplier;
  final int combo;

  /// Power waiting for the Power button.
  final String? slot;
  final List<ActivePower> powers;

  double get kmh => speed * 3.6;
}

@immutable
class GameSession {
  const GameSession({this.phase = GamePhase.loading, this.progress = 0, this.result, this.summary, this.canRevive = false, this.error});
  final GamePhase phase;
  final double progress;
  final RunResult? result;
  final RunSummary? summary;
  final bool canRevive;
  final String? error;

  GameSession copyWith({GamePhase? phase, double? progress, RunResult? result, RunSummary? summary, bool? canRevive, String? error}) => GameSession(
    phase: phase ?? this.phase,
    progress: progress ?? this.progress,
    result: result ?? this.result,
    summary: summary ?? this.summary,
    canRevive: canRevive ?? this.canRevive,
    error: error ?? this.error,
  );
}

final transportProvider = Provider<GameTransport>((ref) {
  final t = GameTransport.create();
  ref.onDispose(t.dispose);
  return t;
});

final hudProvider = NotifierProvider<HudNotifier, HudData>(HudNotifier.new);

class HudNotifier extends Notifier<HudData> {
  @override
  HudData build() => const HudData();
  void set(HudData d) => state = d;
}

/// Short messages that pop up during play ("Near miss!", "Combo x3").
final toastProvider = NotifierProvider<ToastNotifier, (int, String)>(ToastNotifier.new);

class ToastNotifier extends Notifier<(int, String)> {
  @override
  (int, String) build() => (0, '');
  void show(String text) => state = (state.$1 + 1, text);
}

final gameProvider = NotifierProvider<GameController, GameSession>(GameController.new);

/// The only place that talks to the 3D game. Screens see [GameSession] and
/// [HudData]; the game sees typed messages.
class GameController extends Notifier<GameSession> {
  GameTransport get _transport => ref.read(transportProvider);
  final List<GameMessage> _waiting = [];
  bool _ready = false;
  int _seq = 0;
  int _combo = 1;
  DateTime _checkpoint = DateTime(0);
  Map<String, dynamic> _live = const {};
  double _lastTilt = 0;

  @override
  GameSession build() {
    final sub = _transport.messages.listen((raw) {
      final m = GameMessage.tryParse(raw);
      if (m != null) _onMessage(m);
    });
    ref.onDispose(sub.cancel);
    ref.listen(settingsProvider, (old, s) => _pushSettings(s, old));
    ref.read(tiltProvider).value.addListener(_onTilt);
    return const GameSession();
  }

  void _send(String type, [Map<String, dynamic> data = const {}]) {
    final m = GameMessage(type, data, ++_seq);
    if (_ready) {
      _transport.send(jsonEncode(m.toJson()));
    } else {
      _waiting.add(m);
    }
  }

  // ---------- game -> app ----------
  void _onMessage(GameMessage m) {
    final d = m.data, feedback = ref.read(feedbackProvider);
    switch (m.type) {
      case 'loadProgress':
        if (state.phase == GamePhase.loading) state = state.copyWith(progress: (d['value'] as num).toDouble());
      case 'gameReady':
        _ready = true;
        _pushSettings(ref.read(settingsProvider), null);
        _pushOutfit();
        for (final w in _waiting) {
          _transport.send(jsonEncode(w.toJson()));
        }
        _waiting.clear();
        state = state.copyWith(phase: GamePhase.menu, progress: 1);
      case 'gameStarted':
        _combo = 1;
        _live = const {};
        ref.read(hudProvider.notifier).set(const HudData());
        state = const GameSession(phase: GamePhase.running, progress: 1);
        _syncTilt();
      case 'distanceUpdated':
        _onHud(d);
      case 'combo':
        _combo = (d['multiplier'] as num).round();
        if (_combo > 1) ref.read(toastProvider.notifier).show('Combo ×$_combo');
      case 'coinCollected':
        feedback.light();
      case 'giftCollected':
        feedback.medium();
        if (d['kind'] == 'glowing' || d['kind'] == 'golden') ref.read(toastProvider.notifier).show('+${d['value']} coins!');
      case 'nearMiss':
        ref.read(toastProvider.notifier).show('Close one!');
      case 'driftEnded':
        if (d['boost'] == true) ref.read(toastProvider.notifier).show('Drift boost!');
      case 'powerUpCollected':
        feedback.medium();
      case 'jump' when d['kind'] == 'ramp':
        ref.read(toastProvider.notifier).show('Big air!');
      case 'collisionDetected':
        feedback.heavy();
      case 'paused':
        if (state.phase == GamePhase.running) state = state.copyWith(phase: GamePhase.paused);
        ref.read(tiltProvider).stop();
      case 'resumed':
        state = state.copyWith(phase: GamePhase.running);
        _syncTilt();
      case 'revived':
        state = state.copyWith(phase: GamePhase.running, canRevive: false);
        _syncTilt();
      case 'gameOver':
        ref.read(tiltProvider).stop();
        final r = RunResult.fromJson(d), canRevive = d['canRevive'] == true;
        ref.read(playerProvider.notifier).checkpoint(r);
        state = state.copyWith(phase: canRevive ? GamePhase.down : GamePhase.over, result: r, canRevive: canRevive);
        if (!canRevive) _finish(r);
      case 'pauseRequested':
        pause();
      case 'error':
        if (d['code'] == 'load_failed' || d['code'] == 'webview') state = state.copyWith(phase: GamePhase.failed, error: '${d['message'] ?? d['code']}');
        debugPrint('Game error: $d');
    }
  }

  void _onHud(Map<String, dynamic> d) {
    _live = d;
    ref
        .read(hudProvider.notifier)
        .set(
          HudData(
            distance: (d['distance'] as num).round(),
            speed: (d['speed'] as num).toDouble(),
            coins: (d['coins'] as num).round(),
            gifts: (d['gifts'] as num).round(),
            lives: (d['lives'] as num).round(),
            score: (d['score'] as num).round(),
            multiplier: (d['multiplier'] as num).toDouble(),
            combo: _combo,
            slot: d['slot'] as String?,
            powers: [for (final p in d['powers'] as List) ActivePower(p['id'] as String, (p['left'] as num).toDouble(), (p['total'] as num).toDouble())],
          ),
        );
    final now = DateTime.now();
    if (state.phase == GamePhase.running && now.difference(_checkpoint).inSeconds >= 5) {
      _checkpoint = now;
      _saveLive();
    }
  }

  void _saveLive() {
    if (_live.isEmpty) return;
    ref.read(playerProvider.notifier).checkpoint(RunResult.fromJson({..._live, 'coinsEarned': _live['coins'], 'world': ref.read(playerProvider).using(ItemKind.world)}));
  }

  void _finish(RunResult r) => state = state.copyWith(phase: GamePhase.over, result: r, summary: ref.read(playerProvider.notifier).finishRun(r));

  // ---------- app -> game ----------
  void startRun() {
    final p = ref.read(playerProvider);
    _send(ToGame.start, {
      'world': p.using(ItemKind.world),
      'outfit': p.using(ItemKind.outfit),
      'board': p.using(ItemKind.board),
      'trail': p.using(ItemKind.trail),
      'levels': p.powerLevels,
    });
  }

  void pause() => _send(ToGame.pause);
  void resume() => _send(ToGame.resume);

  bool revive() {
    if (!ref.read(playerProvider.notifier).payRevive()) return false;
    _send(ToGame.revive);
    return true;
  }

  /// Player turned the revive down: bank the run.
  void endRun() {
    final r = state.result;
    if (r != null) _finish(r);
  }

  /// Leave a paused run. What was earned so far is kept.
  void quitRun() {
    _saveLive();
    ref.read(playerProvider.notifier).recoverUnfinished();
    ref.read(tiltProvider).stop();
    showMenu();
  }

  void showMenu([String view = 'home']) {
    _send(ToGame.showcase, {'view': view, 'world': ref.read(playerProvider).using(ItemKind.world)});
    _pushOutfit();
    if (_ready) state = const GameSession(phase: GamePhase.menu, progress: 1);
  }

  /// Show an item on the live model, owned or not.
  void preview({String? outfit, String? board, String? trail, String? view}) {
    if (view != null) _send(ToGame.showcase, {'view': view});
    _send(ToGame.equip, {'outfit': ?outfit, 'board': ?board, 'trail': ?trail});
  }

  void turntable(double dx) => _send(ToGame.turntable, {'dx': dx});

  void _pushOutfit() {
    final p = ref.read(playerProvider);
    preview(outfit: p.using(ItemKind.outfit), board: p.using(ItemKind.board), trail: p.using(ItemKind.trail));
  }

  int _covers = 0;

  /// Full-screen pages call these, so the 3D scene rests while it is hidden.
  void cover() {
    if (_covers++ == 0) _send(ToGame.background, {'background': true, 'music': true});
  }

  void uncover() {
    if (--_covers == 0) _send(ToGame.background, {'background': false});
  }

  /// Stops all rendering while the app is hidden or a full screen covers it.
  void setBackground(bool hidden) {
    if (hidden && state.phase == GamePhase.running) _saveLive();
    if (hidden || _covers == 0) _send(ToGame.background, {'background': hidden});
  }

  void _pushSettings(GameSettings s, GameSettings? old) {
    if (!_ready) return;
    _send(ToGame.audio, {'music': s.music, 'sfx': s.sfx, 'musicVolume': s.musicVolume, 'sfxVolume': s.sfxVolume});
    if (old == null || old.quality != s.quality) _send(ToGame.quality, {'quality': s.quality.name});
    if (old == null || old.cameraDistance != s.cameraDistance) _send(ToGame.camera, {'distance': s.cameraDistance});
    _syncTilt();
  }

  /// Tilt steering falls back to fingers when the phone has no sensor.
  void _syncTilt() {
    final s = ref.read(settingsProvider), tilt = ref.read(tiltProvider), use = s.controls == ControlMode.tilt && tilt.status.value != TiltStatus.unavailable;
    _send(ToGame.controlMode, {'mode': use ? 'gyro' : 'finger'});
    _send(ToGame.sensitivity, {'value': use ? s.tiltSensitivity : s.fingerSensitivity});
    if (!use || state.phase != GamePhase.running) return;
    tilt.start();
    void check() {
      if (tilt.status.value == TiltStatus.unavailable) {
        tilt.status.removeListener(check);
        _send(ToGame.controlMode, {'mode': 'finger'});
        _send(ToGame.sensitivity, {'value': s.fingerSensitivity});
        ref.read(toastProvider.notifier).show('No tilt sensor: drag to steer');
      }
    }

    tilt.status
      ..removeListener(check)
      ..addListener(check);
  }

  void _onTilt() {
    final v = ref.read(tiltProvider).value.value;
    // Skip changes too small to feel, so the bridge stays quiet.
    if ((v - _lastTilt).abs() < .008 || state.phase != GamePhase.running) return;
    _lastTilt = v;
    _send(ToGame.gyro, {'x': double.parse(v.toStringAsFixed(3))});
  }

  // Finger input, in screen widths. Moves are sent at most once per frame.
  void touchDown(double x) => _send(ToGame.touch, {'phase': 'down', 'x': x});
  void touchMove(double x) => _send(ToGame.touch, {'phase': 'move', 'x': double.parse(x.toStringAsFixed(4))});
  void touchUp() => _send(ToGame.touch, {'phase': 'up'});
  void jump() => _send(ToGame.jump);
  void drift(bool on) => _send(ToGame.drift, {'on': on});
  void usePower() => _send(ToGame.power);
}
