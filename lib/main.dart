import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app/app.dart';
import 'core/services/player_store.dart';
import 'core/storage/game_storage.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  GameStorage? storage;
  try {
    storage = await GameStorage.open();
  } catch (e) {
    // Still playable: progress just lasts for this session.
    debugPrint('Save file unavailable: $e');
  }
  runApp(ProviderScope(overrides: [storageProvider.overrideWithValue(storage)], child: const SantaSkateApp()));
}
