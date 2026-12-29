import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:hive_ce/hive.dart';
import 'package:path_provider/path_provider.dart';

import '../../shared/models/player_data.dart';

/// Offline save file in Hive.
///
/// Two slots are written in turn, each with a checksum. If the phone dies in
/// the middle of a write, the other slot still holds the previous good save.
class GameStorage {
  GameStorage._(this._box);
  final Box<String> _box;
  int _revision = 0;

  static Future<GameStorage> open({String? path}) async {
    if (!kIsWeb) {
      Hive.init(path ?? (await getApplicationSupportDirectory()).path);
    }
    final storage = GameStorage._(await Hive.openBox<String>('santa_skate'));
    return storage;
  }

  static int checksum(String s) {
    var h = 0x811c9dc5;
    for (final c in s.codeUnits) {
      h = ((h ^ c) * 0x01000193) & 0xffffffff;
    }
    return h;
  }

  static String encode(PlayerData data, int revision) {
    final body = jsonEncode(data.toJson());
    return jsonEncode({'rev': revision, 'sum': checksum(body), 'body': body});
  }

  /// Returns null when the slot is empty or damaged.
  static (int, PlayerData)? decode(String? raw) {
    if (raw == null) return null;
    try {
      final m = jsonDecode(raw) as Map<String, dynamic>;
      final body = m['body'] as String;
      if (checksum(body) != m['sum']) return null;
      return (m['rev'] as int, PlayerData.fromJson(jsonDecode(body) as Map<String, dynamic>));
    } catch (_) {
      return null;
    }
  }

  PlayerData load() {
    final slots = [decode(_box.get('a')), decode(_box.get('b'))].nonNulls.toList()..sort((x, y) => y.$1.compareTo(x.$1));
    if (slots.isEmpty) return const PlayerData();
    _revision = slots.first.$1;
    return slots.first.$2;
  }

  Future<void> save(PlayerData data) async {
    _revision++;
    await _box.put(_revision.isEven ? 'a' : 'b', encode(data, _revision));
    await _box.flush();
  }
}
