import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:santa_run_3d/core/sensors/tilt_filter.dart';
import 'package:santa_run_3d/features/gameplay/game_message.dart';

/// Feeds a phone held at [roll] radians, with optional hand shake.
double hold(TiltFilter f, double roll, {int samples = 60, double shake = 0, Random? r}) {
  for (var i = 0; i < samples; i++) {
    final n = shake == 0 ? 0 : (r!.nextDouble() * 2 - 1) * shake;
    f.add(-9.81 * sin(roll) + n, 9.81 * cos(roll) * .8, 9.81 * cos(roll) * .6, .02);
  }
  return f.value;
}

void main() {
  test('tilt goes the right way and is limited to one', () {
    expect(hold(TiltFilter(), .2) > .3, true);
    expect(hold(TiltFilter(), -.2) < -.3, true);
    expect(hold(TiltFilter(), 1.2), 1.0);
    expect(hold(TiltFilter(invert: true), .2) < 0, true);
  });

  test('dead zone hides small movement without a jump at its edge', () {
    expect(hold(TiltFilter(), .02), 0.0);
    var last = 0.0;
    for (var a = 0.0; a < .42; a += .004) {
      final v = hold(TiltFilter(), a);
      expect(v - last < .03, true, reason: 'step at $a');
      last = v;
    }
  });

  test('sensor noise does not steer', () {
    final f = TiltFilter(), r = Random(3);
    hold(f, 0, shake: 1.2, r: r);
    var worst = 0.0;
    for (var i = 0; i < 400; i++) {
      worst = max(worst, hold(f, 0, samples: 1, shake: 1.2, r: r).abs());
    }
    expect(worst < .12, true, reason: 'worst was $worst');
  });

  test('calibration makes the current pose neutral, and jolts are ignored', () {
    final f = TiltFilter();
    hold(f, .18);
    f.calibrate();
    expect(hold(f, .18), 0.0);
    f.add(40, 30, 20, .02);
    expect(f.value, 0.0);
  });

  test('bridge messages are versioned', () {
    final m = GameMessage.tryParse('{"v":1,"type":"coinCollected","seq":4,"data":{"count":3}}')!;
    expect(m.type, 'coinCollected');
    expect(m.data['count'], 3);
    expect(GameMessage.tryParse('{"v":2,"type":"x","data":{}}'), null);
    expect(GameMessage.tryParse('nonsense'), null);
    expect(const GameMessage('jump', {}, 9).toJson(), {'v': 1, 'type': 'jump', 'seq': 9, 'data': <String, dynamic>{}});
  });
}
