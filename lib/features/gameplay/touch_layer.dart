import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'game_controller.dart';

/// Steering surface behind the HUD buttons.
///
/// The first finger steers, whatever the other fingers do, so steering works
/// while jumping or drifting. Moves are merged to one message per frame.
class TouchLayer extends ConsumerStatefulWidget {
  const TouchLayer({super.key});

  @override
  ConsumerState<TouchLayer> createState() => _TouchLayerState();
}

class _TouchLayerState extends ConsumerState<TouchLayer> {
  int? _steering;
  Offset _start = Offset.zero;
  Duration _startTime = Duration.zero;
  bool _dragged = false;
  double? _pending;

  GameController get _game => ref.read(gameProvider.notifier);

  void _flushSoon(double x) {
    final waiting = _pending != null;
    _pending = x;
    if (waiting) return;
    SchedulerBinding.instance.scheduleFrameCallback((_) {
      final v = _pending;
      _pending = null;
      if (v != null && mounted && _steering != null) _game.touchMove(v);
    });
  }

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    return Listener(
      behavior: HitTestBehavior.opaque,
      onPointerDown: (e) {
        if (_steering != null) {
          _game.jump(); // a tap with another finger
          return;
        }
        _steering = e.pointer;
        _start = e.localPosition;
        _startTime = e.timeStamp;
        _dragged = false;
        _game.touchDown(e.localPosition.dx / width);
      },
      onPointerMove: (e) {
        if (e.pointer != _steering) return;
        if ((e.localPosition.dx - _start.dx).abs() > 10) _dragged = true;
        _flushSoon(e.localPosition.dx / width);
      },
      onPointerUp: (e) {
        if (e.pointer != _steering) return;
        final held = e.timeStamp - _startTime, up = _start.dy - e.localPosition.dy;
        final tap = !_dragged && held < const Duration(milliseconds: 260), swipe = up > 60 && held < const Duration(milliseconds: 380);
        _release();
        if (tap || swipe) _game.jump();
      },
      onPointerCancel: (e) {
        if (e.pointer == _steering) _release();
      },
    );
  }

  void _release() {
    _steering = null;
    _pending = null;
    _game.touchUp();
  }
}
