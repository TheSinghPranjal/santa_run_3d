import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme.dart';
import '../../core/sensors/tilt_service.dart';
import '../../core/services/player_store.dart';
import '../../shared/models/settings.dart';
import '../../shared/widgets/cards.dart';
import '../../shared/widgets/festive_page.dart';
import '../../shared/widgets/game_button.dart';

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  late final TiltService _tilt = ref.read(tiltProvider);

  @override
  void initState() {
    super.initState();
    // Live reading for the tilt meter, and to find out if there is a sensor.
    _tilt.start();
  }

  @override
  void dispose() {
    _tilt.stop();
    super.dispose();
  }

  Future<void> _confirmReset() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (c) => Dialog(
        backgroundColor: Colors.transparent,
        child: Panel(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Start over?', style: Type.title(24)),
              const SizedBox(height: 6),
              Text('Coins, unlocks, missions and best runs will be erased. This cannot be undone.', textAlign: TextAlign.center, style: Type.text(15)),
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: GameButton(label: 'Keep', tone: ButtonTone.cream, expand: true, size: 18, onPressed: () => Navigator.pop(c, false)),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: GameButton(label: 'Erase', expand: true, size: 18, onPressed: () => Navigator.pop(c, true)),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
    if (yes ?? false) ref.read(playerProvider.notifier).resetProgress();
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(settingsProvider);
    void set(GameSettings v) => ref.read(playerProvider.notifier).updateSettings(v);
    return FestivePage(
      title: 'Settings',
      children: [
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Steering', style: Type.title(21)),
              const SizedBox(height: 10),
              ValueListenableBuilder(
                valueListenable: _tilt.status,
                builder: (_, status, _) {
                  final none = status == TiltStatus.unavailable;
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _Choice(
                        options: const ['Finger', 'Tilt'],
                        selected: s.controls.index,
                        enabled: [true, !none],
                        onPick: (i) => set(s.copyWith(controls: ControlMode.values[i])),
                      ),
                      if (none) Padding(padding: const EdgeInsets.only(top: 8), child: Text('This device has no tilt sensor, so steering uses your finger.', style: Type.text(14, color: Palette.inkSoft))),
                    ],
                  );
                },
              ),
              if (s.controls == ControlMode.finger)
                SettingsSlider(label: 'Finger sensitivity', value: s.fingerSensitivity, min: .5, max: 2, onChanged: (v) => set(s.copyWith(fingerSensitivity: v)))
              else ...[
                const SizedBox(height: 14),
                ValueListenableBuilder(valueListenable: _tilt.value, builder: (_, v, _) => _TiltMeter(v)),
                const SizedBox(height: 10),
                GameButton(
                  label: 'Set this as straight ahead',
                  tone: ButtonTone.gold,
                  size: 16,
                  expand: true,
                  onPressed: () {
                    _tilt.filter.calibrate();
                    set(s.copyWith(neutralTilt: _tilt.filter.neutral));
                  },
                ),
                SettingsSlider(label: 'Tilt sensitivity', value: s.tiltSensitivity, min: .5, max: 2, onChanged: (v) => set(s.copyWith(tiltSensitivity: v))),
                SettingsSlider(label: 'Dead zone', value: s.tiltDeadZone, min: 0, max: .25, onChanged: (v) => set(s.copyWith(tiltDeadZone: v))),
                SettingsToggle(label: 'Invert tilt', value: s.invertTilt, onChanged: (v) => set(s.copyWith(invertTilt: v))),
              ],
            ],
          ),
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Sound', style: Type.title(21)),
              SettingsToggle(label: 'Music', value: s.music, onChanged: (v) => set(s.copyWith(music: v))),
              if (s.music) SettingsSlider(label: 'Music volume', value: s.musicVolume, min: 0, max: 1, onChanged: (v) => set(s.copyWith(musicVolume: v))),
              SettingsToggle(label: 'Sound effects', value: s.sfx, onChanged: (v) => set(s.copyWith(sfx: v))),
              if (s.sfx) SettingsSlider(label: 'Effects volume', value: s.sfxVolume, min: 0, max: 1, onChanged: (v) => set(s.copyWith(sfxVolume: v))),
              SettingsToggle(label: 'Vibration', value: s.haptics, onChanged: (v) => set(s.copyWith(haptics: v))),
            ],
          ),
        ),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Picture', style: Type.title(21)),
              const SizedBox(height: 10),
              _Choice(options: const ['Auto', 'Low', 'Medium', 'High'], selected: s.quality.index, onPick: (i) => set(s.copyWith(quality: GraphicsQuality.values[i]))),
              const SizedBox(height: 6),
              Text('Auto lowers detail by itself when the phone gets busy.', style: Type.text(13, color: Palette.inkSoft)),
              SettingsSlider(label: 'Camera distance', value: s.cameraDistance, min: 5.5, max: 8.5, format: (v) => '${v.toStringAsFixed(1)} m', onChanged: (v) => set(s.copyWith(cameraDistance: v))),
            ],
          ),
        ),
        GameButton(label: 'Reset progress', tone: ButtonTone.cream, size: 17, expand: true, onPressed: _confirmReset),
      ],
    );
  }
}

class _Choice extends StatelessWidget {
  const _Choice({required this.options, required this.selected, required this.onPick, this.enabled});
  final List<String> options;
  final int selected;
  final ValueChanged<int> onPick;
  final List<bool>? enabled;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(4),
    decoration: BoxDecoration(color: const Color(0x2E8C4A20), borderRadius: BorderRadius.circular(16)),
    child: Row(
      children: [
        for (final (i, o) in options.indexed)
          Expanded(
            child: Semantics(
              button: true,
              selected: i == selected,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: enabled?[i] ?? true ? () => onPick(i) : null,
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 160),
                  height: 44,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(color: i == selected ? Palette.red : Colors.transparent, borderRadius: BorderRadius.circular(13)),
                  child: Text(o, style: Type.title(16, color: i == selected ? Palette.cream : (enabled?[i] ?? true ? Palette.ink : const Color(0x663B1A12)))),
                ),
              ),
            ),
          ),
      ],
    ),
  );
}

/// Shows what the filtered sensor is doing right now.
class _TiltMeter extends StatelessWidget {
  const _TiltMeter(this.value);
  final double value;

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Tilt',
    value: '${(value * 100).round()}%',
    child: SizedBox(
      height: 34,
      child: Stack(
        alignment: Alignment.center,
        children: [
          Container(height: 12, decoration: BoxDecoration(color: const Color(0x2E8C4A20), borderRadius: BorderRadius.circular(9))),
          Container(width: 3, height: 24, color: Palette.inkSoft),
          Align(
            alignment: Alignment(value, 0),
            child: Container(
              width: 30,
              height: 30,
              decoration: BoxDecoration(color: Palette.red, shape: BoxShape.circle, border: Border.all(color: Palette.cream, width: 3)),
            ),
          ),
        ],
      ),
    ),
  );
}
